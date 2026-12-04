import { Request } from 'express';
import { prisma } from '../config/db';
import { logger } from './logger';

interface AuditLogParams {
  req: Request;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'STATUS_CHANGE' | 'EXPORT' | 'LOGIN' | 'LOGOUT';
  entityType: string;
  entityId: string;
  oldValues?: any;
  newValues?: any;
}

export async function createAuditLog({
  req,
  action,
  entityType,
  entityId,
  oldValues,
  newValues,
}: AuditLogParams): Promise<void> {
  try {
    const user = (req as any).user;
    const organizationId = (req as any).organizationId || user?.organizationId;

    if (!organizationId) return;

    await prisma.auditLog.create({
      data: {
        organizationId,
        userId: user?.userId || null,
        action,
        entityType,
        entityId,
        oldValues: oldValues ? JSON.stringify(oldValues) : undefined,
        newValues: newValues ? JSON.stringify(newValues) : undefined,
        ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      },
    });
  } catch (error) {
    logger.error('Failed to create audit log', error, {
      requestId: req.id,
      action,
      entityType,
      entityId,
    });
  }
}
