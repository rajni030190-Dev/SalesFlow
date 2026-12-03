import crypto from 'crypto';
import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { env } from '../../config/env';
import { getPlanEntitlements } from '../../config/plans';
import { hashPassword } from '../../utils/password';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { createAuditLog } from '../../utils/auditLogger';
import { sendTransactionalEmail } from '../../utils/email';

function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export class UsersController {
  static async listUsers(req: any, res: Response, next: NextFunction) {
    try {
      const { role, teamId, search } = req.query;

      const where: any = {
        organizationId: req.organizationId,
      };

      if (role) where.role = String(role);
      if (teamId) where.teamId = String(teamId);
      if (search) {
        where.OR = [
          { firstName: { contains: String(search) } },
          { lastName: { contains: String(search) } },
          { email: { contains: String(search) } },
        ];
      }

      const users = await prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          role: true,
          isActive: true,
          teamId: true,
          team: { select: { id: true, name: true } },
          lastLoginAt: true,
          createdAt: true,
          _count: {
            select: { assignedLeads: true, ownedDeals: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return sendSuccess({ res, data: users });
    } catch (error) {
      next(error);
    }
  }

  static async createUser(req: any, res: Response, next: NextFunction) {
    try {
      const { email, password, firstName, lastName, phone, role, teamId } = req.body;
      const caller = req.user;

      if (role === 'SUPER_ADMIN' && caller.role !== 'SUPER_ADMIN') {
        throw new AppError('Only a Super Admin can create a Super Admin account', 403, 'FORBIDDEN');
      }

      if (!password) {
        throw new AppError('Password is required when creating a user directly', 400, 'PASSWORD_REQUIRED');
      }

      const normalizedEmail = String(email).trim().toLowerCase();
      const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (existing) {
        throw new AppError('A user with this email address already exists', 409, 'EMAIL_EXISTS');
      }

      const org = await prisma.organization.findUnique({
        where: { id: req.organizationId },
        select: { billingTier: true, _count: { select: { users: true } } },
      });
      const entitlements = getPlanEntitlements(org?.billingTier);
      if ((org?._count?.users ?? 0) >= entitlements.maxUsers) {
        throw new AppError(
          `Workspace user limit (${entitlements.maxUsers} seats on ${entitlements.displayName}) reached.`,
          403,
          'PLAN_USER_LIMIT_REACHED'
        );
      }

      if (teamId) {
        const team = await prisma.team.findFirst({
          where: { id: teamId, organizationId: req.organizationId },
          select: { id: true },
        });
        if (!team) {
          throw new AppError('Selected team does not belong to this workspace', 400, 'INVALID_TEAM');
        }
      }

      const passwordHash = await hashPassword(password);

      const user = await prisma.user.create({
        data: {
          organizationId: req.organizationId,
          email: normalizedEmail,
          passwordHash,
          firstName,
          lastName,
          phone,
          role: role || 'SALES_EXECUTIVE',
          teamId: teamId || null,
        },
      });

      await createAuditLog({
        req,
        action: 'CREATE',
        entityType: 'USER',
        entityId: user.id,
        newValues: { email, role, firstName, lastName },
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
        },
        message: 'Employee created successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateUser(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { firstName, lastName, phone, role, teamId, isActive } = req.body;
      const caller = req.user;

      // 1. Verify user exists in the caller's organization (unless SUPER_ADMIN)
      const user = await prisma.user.findFirst({
        where: {
          id,
          ...(caller.role !== 'SUPER_ADMIN' ? { organizationId: req.organizationId } : {}),
        },
      });

      if (!user) {
        throw new AppError('User not found in organization', 404, 'NOT_FOUND');
      }

      // 2. Prevent self-escalation or altering own role/status
      if (caller.userId === id) {
        if (role !== undefined && role !== user.role) {
          throw new AppError('Users cannot modify their own role or privileges', 403, 'FORBIDDEN');
        }
        if (isActive === false) {
          throw new AppError('Users cannot deactivate their own account', 403, 'FORBIDDEN');
        }
      }

      // 3. Prevent Sales Managers from modifying roles or administrative accounts
      if (caller.role === 'SALES_MANAGER') {
        if (role !== undefined && role !== user.role) {
          throw new AppError('Only administrators can change user roles', 403, 'FORBIDDEN');
        }
        if (user.role === 'COMPANY_ADMIN' || user.role === 'SUPER_ADMIN') {
          throw new AppError('Sales Managers cannot modify administrative accounts', 403, 'FORBIDDEN');
        }
      }

      // 4. Protect SUPER_ADMIN privileges: Only SUPER_ADMIN can assign or modify a SUPER_ADMIN
      if (role === 'SUPER_ADMIN' && caller.role !== 'SUPER_ADMIN') {
        throw new AppError('Only a Super Admin can grant Super Admin privileges', 403, 'FORBIDDEN');
      }
      if (user.role === 'SUPER_ADMIN' && caller.role !== 'SUPER_ADMIN') {
        throw new AppError('Only a Super Admin can modify a Super Admin account', 403, 'FORBIDDEN');
      }

      // 5. Construct sanitized update payload (prevent mass assignment of organizationId)
      const dataToUpdate: any = {};
      if (firstName !== undefined) dataToUpdate.firstName = firstName;
      if (lastName !== undefined) dataToUpdate.lastName = lastName;
      if (phone !== undefined) dataToUpdate.phone = phone;
      if (role !== undefined) dataToUpdate.role = role;
      if (teamId !== undefined) dataToUpdate.teamId = teamId;
      if (isActive !== undefined) dataToUpdate.isActive = isActive;

      const updated = await prisma.user.update({
        where: { id },
        data: dataToUpdate,
      });

      await createAuditLog({
        req,
        action: 'UPDATE',
        entityType: 'USER',
        entityId: id,
        oldValues: { role: user.role, isActive: user.isActive },
        newValues: { role: updated.role, isActive: updated.isActive },
      });

      return sendSuccess({ res, data: updated, message: 'User updated' });
    } catch (error) {
      next(error);
    }
  }

  static async listTeams(req: any, res: Response, next: NextFunction) {
    try {
      const teams = await prisma.team.findMany({
        where: { organizationId: req.organizationId },
        include: {
          manager: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          members: {
            select: { id: true, firstName: true, lastName: true, email: true, role: true },
          },
          _count: {
            select: { members: true },
          },
        },
      });

      return sendSuccess({ res, data: teams });
    } catch (error) {
      next(error);
    }
  }

  static async createTeam(req: any, res: Response, next: NextFunction) {
    try {
      const { name, description, managerId } = req.body;

      const team = await prisma.team.create({
        data: {
          organizationId: req.organizationId,
          name,
          description,
          managerId,
        },
      });

      return sendSuccess({ res, statusCode: 201, data: team, message: 'Team created' });
    } catch (error) {
      next(error);
    }
  }

  static async listInvitations(req: any, res: Response, next: NextFunction) {
    try {
      const invitations = await prisma.userInvitation.findMany({
        where: {
          organizationId: req.organizationId,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          teamId: true,
          team: { select: { id: true, name: true } },
          invitedBy: { select: { firstName: true, lastName: true } },
          expiresAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      return sendSuccess({ res, data: invitations });
    } catch (error) {
      next(error);
    }
  }

  static async createInvitation(req: any, res: Response, next: NextFunction) {
    try {
      const { email, firstName, lastName, role, teamId } = req.body;
      const normalizedEmail = String(email).trim().toLowerCase();

      if (role === 'SUPER_ADMIN') {
        throw new AppError('Cannot invite a Super Admin', 403, 'FORBIDDEN');
      }

      const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (existingUser) {
        throw new AppError('A user with this email address already exists', 409, 'EMAIL_EXISTS');
      }

      const org = await prisma.organization.findUnique({
        where: { id: req.organizationId },
        select: {
          name: true,
          billingTier: true,
          _count: { select: { users: true } },
        },
      });

      if (!org) {
        throw new AppError('Organization not found', 404, 'NOT_FOUND');
      }

      const entitlements = getPlanEntitlements(org.billingTier);
      const pendingCount = await prisma.userInvitation.count({
        where: {
          organizationId: req.organizationId,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
      });

      if ((org._count.users + pendingCount) >= entitlements.maxUsers) {
        throw new AppError(
          `Workspace seat limit (${entitlements.maxUsers} seats on ${entitlements.displayName}) reached.`,
          403,
          'PLAN_USER_LIMIT_REACHED'
        );
      }

      if (teamId) {
        const team = await prisma.team.findFirst({
          where: { id: teamId, organizationId: req.organizationId },
          select: { id: true },
        });
        if (!team) {
          throw new AppError('Selected team does not belong to this workspace', 400, 'INVALID_TEAM');
        }
      }

      // Replace any previous pending invitation for this email in the same org
      await prisma.userInvitation.deleteMany({
        where: {
          organizationId: req.organizationId,
          email: normalizedEmail,
          acceptedAt: null,
        },
      });

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashInviteToken(rawToken);
      const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000); // 72 hours

      const invitation = await prisma.userInvitation.create({
        data: {
          organizationId: req.organizationId,
          email: normalizedEmail,
          firstName: String(firstName).trim(),
          lastName: String(lastName).trim(),
          role: role || 'SALES_EXECUTIVE',
          teamId: teamId || null,
          invitedById: req.user.userId,
          tokenHash,
          expiresAt,
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          teamId: true,
          expiresAt: true,
          createdAt: true,
        },
      });

      const clientBase = env.CLIENT_URL.split(',')[0].trim().replace(/\/+$/, '');
      const inviteLink = `${clientBase}/accept-invite?token=${rawToken}`;

      const emailResult = await sendTransactionalEmail({
        toEmail: normalizedEmail,
        toName: `${invitation.firstName} ${invitation.lastName}`,
        subject: `You're invited to join ${org.name} on SalesMind AI`,
        htmlContent: `<p>Hello ${invitation.firstName},</p><p>You have been invited to join <strong>${org.name}</strong> on SalesMind AI as <strong>${invitation.role}</strong>.</p><p><a href="${inviteLink}">Accept Invitation</a> (valid for 72 hours)</p>`,
        textContent: `Hello ${invitation.firstName}, you have been invited to join ${org.name} on SalesMind AI. Accept your invitation: ${inviteLink}`,
      });

      await createAuditLog({
        req,
        action: 'CREATE',
        entityType: 'USER_INVITATION',
        entityId: invitation.id,
        newValues: { email: normalizedEmail, role: invitation.role },
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: {
          ...invitation,
          inviteLink,
          emailSent: emailResult.sent,
        },
        message: emailResult.sent
          ? 'Invitation email sent successfully'
          : 'Invitation created. Share the invite link with your teammate.',
      });
    } catch (error) {
      next(error);
    }
  }

  static async revokeInvitation(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const existing = await prisma.userInvitation.findFirst({
        where: { id, organizationId: req.organizationId, acceptedAt: null },
      });

      if (!existing) {
        throw new AppError('Pending invitation not found', 404, 'NOT_FOUND');
      }

      await prisma.userInvitation.delete({ where: { id } });

      await createAuditLog({
        req,
        action: 'DELETE',
        entityType: 'USER_INVITATION',
        entityId: id,
        oldValues: { email: existing.email, role: existing.role },
      });

      return sendSuccess({ res, message: 'Invitation revoked' });
    } catch (error) {
      next(error);
    }
  }
}
