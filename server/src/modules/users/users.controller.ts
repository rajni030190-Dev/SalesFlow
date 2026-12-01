import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { hashPassword } from '../../utils/password';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { createAuditLog } from '../../utils/auditLogger';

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

      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        throw new AppError('A user with this email address already exists', 409, 'EMAIL_EXISTS');
      }

      const passwordHash = await hashPassword(password || 'SalesFlow2026!');

      const user = await prisma.user.create({
        data: {
          organizationId: req.organizationId,
          email,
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
}
