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

  static async register(req: Request, res: Response, next: NextFunction) {
    try {
      const { organizationName, adminFirstName, adminLastName, adminEmail, password } = req.body;
      const normalizedEmail = String(adminEmail).trim().toLowerCase();
      const trimmedOrgName = String(organizationName).trim();

      const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });

      if (existingUser) {
        throw new AppError('An account with this email already exists', 409, 'EMAIL_ALREADY_EXISTS');
      }

      const baseSlug = trimmedOrgName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'workspace';
      const uniqueSuffix = Math.random().toString(36).slice(2, 7);
      const slug = `${baseSlug}-${uniqueSuffix}`;

      const passwordHash = await hashPassword(password);

      const defaultStages = [
        { name: 'New', displayOrder: 1, defaultProbability: 10, isWon: false, isLost: false },
        { name: 'Contacted', displayOrder: 2, defaultProbability: 25, isWon: false, isLost: false },
        { name: 'Qualified', displayOrder: 3, defaultProbability: 50, isWon: false, isLost: false },
        { name: 'Proposal', displayOrder: 4, defaultProbability: 70, isWon: false, isLost: false },
        { name: 'Negotiation', displayOrder: 5, defaultProbability: 85, isWon: false, isLost: false },
        { name: 'Won', displayOrder: 6, defaultProbability: 100, isWon: true, isLost: false },
        { name: 'Lost', displayOrder: 7, defaultProbability: 0, isWon: false, isLost: true },
      ];

      const { organization, user } = await prisma.$transaction(async (tx) => {
        const createdOrg = await tx.organization.create({
          data: {
            name: trimmedOrgName,
            slug,
            billingTier: 'FREE',
            currency: 'USD',
            isActive: true,
          },
        });

        for (const stage of defaultStages) {
          await tx.dealStage.create({
            data: {
              organizationId: createdOrg.id,
              ...stage,
            },
          });
        }

        const createdUser = await tx.user.create({
          data: {
            organizationId: createdOrg.id,
            email: normalizedEmail,
            passwordHash,
            firstName: String(adminFirstName).trim(),
            lastName: String(adminLastName).trim(),
            role: 'COMPANY_ADMIN',
            isActive: true,
            lastLoginAt: new Date(),
          },
        });

        return { organization: createdOrg, user: createdUser };
      });

      const accessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
        teamId: user.teamId,
      });

      const refreshToken = generateRefreshToken({ userId: user.id });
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

      res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS);

      await prisma.auditLog.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          action: 'REGISTER_WORKSPACE',
          entityType: 'ORGANIZATION',
          entityId: organization.id,
          newValues: JSON.stringify({ organizationName: organization.name, adminEmail: user.email }),
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || 'unknown',
        },
      });

      void sendTransactionalEmail({
        toEmail: user.email,
        toName: `${user.firstName} ${user.lastName}`,
        subject: `Welcome to SalesFlow CRM – ${organization.name}`,
        htmlContent: `<p>Hello ${user.firstName},</p><p>Your workspace <strong>${organization.name}</strong> is ready on SalesFlow CRM.</p>`,
        textContent: `Hello ${user.firstName}, your workspace ${organization.name} is ready on SalesFlow CRM.`,
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: {
          accessToken,
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
            organizationId: user.organizationId,
            organizationName: organization.name,
            teamId: user.teamId,
          },
        },
        message: 'Workspace registered successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  static async getInvitation(req: Request, res: Response, next: NextFunction) {
    try {
      const rawToken = String(req.params.token || '').trim();
      if (rawToken.length < 16) {
        throw new AppError('Invalid invitation token', 400, 'INVALID_INVITATION');
      }

      const tokenHash = hashToken(rawToken);
      const invitation = await prisma.userInvitation.findUnique({
        where: { tokenHash },
        select: {
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          expiresAt: true,
          acceptedAt: true,
          organization: { select: { name: true, isActive: true } },
        },
      });

      if (!invitation || invitation.acceptedAt || invitation.expiresAt <= new Date()) {
        throw new AppError('This invitation is invalid or has expired.', 404, 'INVITATION_EXPIRED');
      }

      if (!invitation.organization.isActive) {
        throw new AppError('Organization workspace is inactive', 403, 'ORGANIZATION_INACTIVE');
      }

      return sendSuccess({
        res,
        data: {
          email: invitation.email,
          firstName: invitation.firstName,
          lastName: invitation.lastName,
          role: invitation.role,
          organizationName: invitation.organization.name,
          expiresAt: invitation.expiresAt,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async acceptInvitation(req: Request, res: Response, next: NextFunction) {
    try {
      const { token, password } = req.body;
      const tokenHash = hashToken(String(token).trim());

      const invitation = await prisma.userInvitation.findUnique({
        where: { tokenHash },
        include: {
          organization: { select: { id: true, name: true, isActive: true } },
        },
      });

      if (!invitation || invitation.acceptedAt || invitation.expiresAt <= new Date()) {
        throw new AppError('This invitation is invalid or has expired.', 400, 'INVITATION_EXPIRED');
      }

      if (!invitation.organization.isActive) {
        throw new AppError('Organization workspace is inactive', 403, 'ORGANIZATION_INACTIVE');
      }

      const existingUser = await prisma.user.findUnique({ where: { email: invitation.email } });
      if (existingUser) {
        throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
      }

      const passwordHash = await hashPassword(password);

      const user = await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            organizationId: invitation.organizationId,
            teamId: invitation.teamId,
            email: invitation.email,
            passwordHash,
            firstName: invitation.firstName,
            lastName: invitation.lastName,
            role: invitation.role,
            isActive: true,
            lastLoginAt: new Date(),
          },
        });

        await tx.userInvitation.update({
          where: { id: invitation.id },
          data: { acceptedAt: new Date() },
        });

        return created;
      });

      const accessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
        teamId: user.teamId,
      });

      const refreshToken = generateRefreshToken({ userId: user.id });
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

      res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS);

      await prisma.auditLog.create({
        data: {
          organizationId: user.organizationId,
          userId: user.id,
          action: 'ACCEPT_INVITATION',
          entityType: 'USER',
          entityId: user.id,
          newValues: JSON.stringify({ email: user.email, role: user.role }),
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || 'unknown',
        },
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: {
          accessToken,
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
            organizationId: user.organizationId,
            organizationName: invitation.organization.name,
            teamId: user.teamId,
          },
        },
        message: 'Invitation accepted',
      });
    } catch (error) {
      next(error);
    }
  }
}
