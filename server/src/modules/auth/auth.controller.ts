import { Request, Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { hashPassword, comparePassword, hashToken } from '../../utils/password';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../../utils/jwt';
import { sendSuccess, sendError } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { createAuditLog } from '../../utils/auditLogger';
import { sendTransactionalEmail } from '../../utils/email';

const isProduction = process.env.NODE_ENV === 'production';
const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: isProduction,
  sameSite: (isProduction ? 'none' : 'lax') as 'none' | 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

export class AuthController {
  static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;

      const user = await prisma.user.findUnique({
        where: { email },
        include: { organization: true },
      });

      if (!user) {
        throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }

      if (!user.isActive) {
        throw new AppError('Your account has been deactivated. Please contact your administrator.', 403, 'ACCOUNT_INACTIVE');
      }

      const isPasswordValid = await comparePassword(password, user.passwordHash);
      if (!isPasswordValid) {
        throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }

      const accessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
        teamId: user.teamId,
      });

      const refreshToken = generateRefreshToken({ userId: user.id });

      // Store hashed refresh token in database (using SHA-256 for deterministic, collision-free lookup)
      const refreshTokenHash = hashToken(refreshToken);
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);

      await prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: refreshTokenHash,
          expiresAt,
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || 'unknown',
        },
      });

      // Update last login
      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      // Set refresh token as HTTP-Only Cookie
      res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS);

      await createAuditLog({
        req,
        action: 'LOGIN',
        entityType: 'USER',
        entityId: user.id,
        newValues: { email: user.email, role: user.role },
      });

      return sendSuccess({
        res,
        data: {
          accessToken,
          refreshToken,
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
            organizationId: user.organizationId,
            organizationName: user.organization.name,
            teamId: user.teamId,
          },
        },
        message: 'Logged in successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  static async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const token = req.body?.refreshToken || req.cookies?.refreshToken;

      if (!token) {
        throw new AppError('Refresh token required', 401, 'REFRESH_TOKEN_REQUIRED');
      }

      let payload: { userId: string };
      try {
        payload = verifyRefreshToken(token);
      } catch (err) {
        throw new AppError('Invalid or expired refresh token', 401, 'INVALID_REFRESH_TOKEN');
      }

      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        include: { organization: true },
      });

      if (!user || !user.isActive) {
        throw new AppError('User not found or inactive', 401, 'USER_INACTIVE');
      }

      // Look up token in database deterministically by hash
      const incomingTokenHash = hashToken(token);
      let matchedTokenRecord = await prisma.refreshToken.findUnique({
        where: { tokenHash: incomingTokenHash },
      });

      // If token record doesn't exist, reject
      if (!matchedTokenRecord || matchedTokenRecord.userId !== user.id) {
        throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
      }

      // Token reuse detection: if the token is already revoked, revoke all tokens for this user as a security measure
      if (matchedTokenRecord.isRevoked) {
        await prisma.refreshToken.updateMany({
          where: { userId: user.id },
          data: { isRevoked: true },
        });
        res.clearCookie('refreshToken', {
          httpOnly: true,
          secure: isProduction,
          sameSite: isProduction ? 'none' : 'lax',
        });
        throw new AppError('Revoked refresh token reuse detected. All sessions terminated.', 401, 'TOKEN_REUSE_DETECTED');
      }

      // Check if expired
      if (new Date() > matchedTokenRecord.expiresAt) {
        await prisma.refreshToken.update({
          where: { id: matchedTokenRecord.id },
          data: { isRevoked: true },
        });
        throw new AppError('Refresh token expired', 401, 'TOKEN_EXPIRED');
      }

      // Revoke the old refresh token (Token Rotation)
      await prisma.refreshToken.update({
        where: { id: matchedTokenRecord.id },
        data: { isRevoked: true },
      });

      const newAccessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
        teamId: user.teamId,
      });

      const newRefreshToken = generateRefreshToken({ userId: user.id });
      const newRefreshTokenHash = hashToken(newRefreshToken);

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);

      await prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: newRefreshTokenHash,
          expiresAt,
          ipAddress: req.ip || 'unknown',
          userAgent: (req.headers['user-agent'] as string) || 'unknown',
        },
      });

      res.cookie('refreshToken', newRefreshToken, REFRESH_COOKIE_OPTIONS);

      return sendSuccess({
        res,
        data: {
          accessToken: newAccessToken,
          refreshToken: newRefreshToken,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const token = req.body?.refreshToken || req.cookies?.refreshToken;

      if (token) {
        try {
          const incomingTokenHash = hashToken(token);
          await prisma.refreshToken.updateMany({
            where: { tokenHash: incomingTokenHash },
            data: { isRevoked: true },
          });
        } catch {
          // Token lookup or update error shouldn't prevent clearing cookie
        }
      }

      res.clearCookie('refreshToken', {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? 'none' : 'lax',
      });
      return sendSuccess({
        res,
        message: 'Logged out successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  static async me(req: any, res: Response, next: NextFunction) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.user.userId },
        include: {
          organization: true,
          team: true,
        },
      });

      if (!user) {
        throw new AppError('User not found', 404, 'NOT_FOUND');
      }

      return sendSuccess({
        res,
        data: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          phone: user.phone,
          organizationId: user.organizationId,
          organizationName: user.organization.name,
          teamId: user.teamId,
          teamName: user.team?.name || null,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { email } = req.body;
      const user = await prisma.user.findUnique({ where: { email } });
      if (user && user.isActive) {
        void sendTransactionalEmail({
          toEmail: user.email,
          toName: `${user.firstName} ${user.lastName}`,
          subject: 'SalesFlow CRM – Password Reset Request',
          htmlContent: `<p>Hello ${user.firstName},</p><p>We received a password reset request for your SalesFlow CRM account. If you did not request this, you can safely ignore this email.</p>`,
          textContent: `Hello ${user.firstName}, we received a password reset request for your SalesFlow CRM account.`,
        });
      }
      // Always return success to prevent email enumeration
      return sendSuccess({
        res,
        message: 'If the email exists in our records, a password reset link has been dispatched.',
      });
    } catch (error) {
      next(error);
    }
  }
}
