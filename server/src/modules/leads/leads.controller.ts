import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { createAuditLog } from '../../utils/auditLogger';
import { roundToTwoDecimals } from '../../utils/money';
import { parsePaginationParams } from '../../utils/pagination';

export class LeadsController {
  static async listLeads(req: any, res: Response, next: NextFunction) {
    try {
      const {
        page = '1',
        limit = '25',
        status,
        priority,
        source,
        assignedUserId,
        search,
        sortBy = 'createdAt',
        sortOrder = 'desc',
      } = req.query;

      const { page: pageNum, limit: limitNum, skip } = parsePaginationParams(page, limit, 25, 100);

      const where: any = {
        organizationId: req.organizationId,
        deletedAt: null,
      };

      // RBAC filtering: Sales Executive can only view leads assigned to them unless allowed
      if (req.user.role === 'SALES_EXECUTIVE') {
        where.assignedUserId = req.user.userId;
      } else if (assignedUserId) {
        where.assignedUserId = String(assignedUserId);
      }

      if (status) where.status = String(status);
      if (priority) where.priority = String(priority);
      if (source) where.source = String(source);
      if (search) {
        where.OR = [
          { firstName: { contains: String(search) } },
          { lastName: { contains: String(search) } },
          { companyName: { contains: String(search) } },
          { email: { contains: String(search) } },
          { phone: { contains: String(search) } },
        ];
      }

      const [leads, totalCount] = await Promise.all([
        prisma.lead.findMany({
          where,
          include: {
            assignedUser: {
              select: { id: true, firstName: true, lastName: true, email: true },
            },
          },
          orderBy: { [String(sortBy)]: sortOrder === 'asc' ? 'asc' : 'desc' },
          skip,
          take: limitNum,
        }),
        prisma.lead.count({ where }),
      ]);

      return sendSuccess({
        res,
        data: leads,
        meta: {
          page: pageNum,
          limit: limitNum,
          totalCount,
          totalPages: Math.ceil(totalCount / limitNum),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getLead(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const lead = await prisma.lead.findFirst({
        where: { id, organizationId: req.organizationId, deletedAt: null },
        include: {
          assignedUser: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          activities: {
            orderBy: { scheduledAt: 'desc' },
            include: {
              user: { select: { id: true, firstName: true, lastName: true } },
            },
          },
        },
      });

      if (!lead) {
        throw new AppError('Lead not found', 404, 'NOT_FOUND');
      }

      return sendSuccess({ res, data: lead });
    } catch (error) {
      next(error);
    }
  }

  static async createLead(req: any, res: Response, next: NextFunction) {
    try {
      const {
        firstName,
        lastName,
        companyName,
        email,
        phone,
        source,
        status,
        priority,
        estimatedValue,
        notes,
        assignedUserId,
      } = req.body;

      const normalizedEmail = String(email).trim().toLowerCase();

      // Duplicate prevention: check if an active lead with this email already exists in this organization
      const existingLead = await prisma.lead.findFirst({
        where: {
          organizationId: req.organizationId,
          email: normalizedEmail,
          deletedAt: null,
          status: { not: 'CONVERTED' },
        },
      });

      if (existingLead) {
        throw new AppError(
          `An active lead with email "${email}" already exists in your organization.`,
          409,
          'DUPLICATE_LEAD'
        );
      }

      // Default assign to current user if executive
      const effectiveAssignedUser =
        req.user.role === 'SALES_EXECUTIVE' ? req.user.userId : (assignedUserId || req.user.userId);

      const lead = await prisma.lead.create({
        data: {
          organizationId: req.organizationId,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          companyName: companyName ? companyName.trim() : null,
          email: normalizedEmail,
          phone: phone ? phone.trim() : null,
          source: source || 'WEBSITE',
          status: status || 'NEW',
          priority: priority || 'MEDIUM',
          estimatedValue: roundToTwoDecimals(estimatedValue || 0),
          notes,
          assignedUserId: effectiveAssignedUser,
        },
        include: {
          assignedUser: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      });

      await createAuditLog({
        req,
        action: 'CREATE',
        entityType: 'LEAD',
        entityId: lead.id,
        newValues: { name: `${firstName} ${lastName}`, email, companyName },
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: lead,
        message: 'Lead created successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateLead(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const existing = await prisma.lead.findFirst({
        where: { id, organizationId: req.organizationId, deletedAt: null },
      });

      if (!existing) {
        throw new AppError('Lead not found', 404, 'NOT_FOUND');
      }

      // Check ownership if user is SALES_EXECUTIVE
      if (req.user.role === 'SALES_EXECUTIVE' && existing.assignedUserId !== req.user.userId) {
        throw new AppError('You do not have permission to modify this lead', 403, 'FORBIDDEN');
      }

      // Mass assignment protection: whitelist permitted fields only
      const {
        firstName,
        lastName,
        companyName,
        email,
        phone,
        source,
        status,
        priority,
        estimatedValue,
        notes,
        assignedUserId,
      } = req.body;

      const updateData: any = {};
      if (firstName !== undefined) updateData.firstName = firstName;
      if (lastName !== undefined) updateData.lastName = lastName;
      if (companyName !== undefined) updateData.companyName = companyName;
      if (email !== undefined) updateData.email = email;
      if (phone !== undefined) updateData.phone = phone;
      if (source !== undefined) updateData.source = source;
      if (status !== undefined) updateData.status = status;
      if (priority !== undefined) updateData.priority = priority;
      if (estimatedValue !== undefined) updateData.estimatedValue = Number(estimatedValue);
      if (notes !== undefined) updateData.notes = notes;

      // Only Managers and Admins can reassign leads
      if (assignedUserId !== undefined) {
        if (req.user.role === 'SALES_EXECUTIVE' && assignedUserId !== existing.assignedUserId) {
          throw new AppError('Sales Executives cannot reassign leads', 403, 'FORBIDDEN');
        }
        updateData.assignedUserId = assignedUserId;
      }

      const updated = await prisma.lead.update({
        where: { id },
        data: updateData,
        include: {
          assignedUser: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      });

      await createAuditLog({
        req,
        action: 'UPDATE',
        entityType: 'LEAD',
        entityId: id,
        oldValues: { status: existing.status, priority: existing.priority },
        newValues: { status: updated.status, priority: updated.priority },
      });

      return sendSuccess({ res, data: updated, message: 'Lead updated successfully' });
    } catch (error) {
      next(error);
    }
  }

  static async deleteLead(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const existing = await prisma.lead.findFirst({
        where: { id, organizationId: req.organizationId },
      });

      if (!existing) {
        throw new AppError('Lead not found', 404, 'NOT_FOUND');
      }

      await prisma.lead.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await createAuditLog({
        req,
        action: 'DELETE',
        entityType: 'LEAD',
        entityId: id,
      });

      return sendSuccess({ res, message: 'Lead deleted successfully' });
    } catch (error) {
      next(error);
    }
  }

  static async convertLead(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { createDeal = true, dealTitle, dealValue, expectedCloseDate } = req.body;

      const lead = await prisma.lead.findFirst({
        where: { id, organizationId: req.organizationId, deletedAt: null },
      });

      if (!lead) {
        throw new AppError('Lead not found', 404, 'NOT_FOUND');
      }

      if (lead.status === 'CONVERTED') {
        throw new AppError('Lead has already been converted', 400, 'ALREADY_CONVERTED');
      }

      // Check ownership if user is SALES_EXECUTIVE
      if (req.user.role === 'SALES_EXECUTIVE' && lead.assignedUserId !== req.user.userId) {
        throw new AppError('You do not have permission to convert this lead', 403, 'FORBIDDEN');
      }

      // Atomic Lead Conversion using prisma.$transaction
      const result = await prisma.$transaction(async (tx) => {
        // 1. Create Customer
        const customer = await tx.customer.create({
          data: {
            organizationId: req.organizationId,
            ownerUserId: lead.assignedUserId || req.user.userId,
            companyName: lead.companyName || `${lead.firstName} ${lead.lastName}`,
            contacts: {
              create: {
                firstName: lead.firstName,
                lastName: lead.lastName,
                email: lead.email,
                phone: lead.phone,
                isPrimary: true,
              },
            },
          },
        });

        let dealId: string | null = null;

        // 2. If requested, create Deal in the first pipeline stage
        if (createDeal) {
          const firstStage = await tx.dealStage.findFirst({
            where: { organizationId: req.organizationId, isWon: false, isLost: false },
            orderBy: { displayOrder: 'asc' },
          });

          if (firstStage) {
            const deal = await tx.deal.create({
              data: {
                organizationId: req.organizationId,
                customerId: customer.id,
                stageId: firstStage.id,
                ownerUserId: lead.assignedUserId || req.user.userId,
                title: dealTitle || `${customer.companyName} - Initial Deal`,
                value: dealValue ?? lead.estimatedValue ?? 0,
                probability: firstStage.defaultProbability,
                expectedCloseDate: expectedCloseDate ? new Date(expectedCloseDate) : null,
              },
            });
            dealId = deal.id;
          }
        }

        // 3. Mark Lead as Converted
        const updatedLead = await tx.lead.update({
          where: { id },
          data: {
            status: 'CONVERTED',
            convertedCustomerId: customer.id,
            convertedDealId: dealId,
            convertedAt: new Date(),
          },
        });

        return { customer, dealId, updatedLead };
      });

      await createAuditLog({
        req,
        action: 'STATUS_CHANGE',
        entityType: 'LEAD',
        entityId: id,
        newValues: { status: 'CONVERTED', customerId: result.customer.id, dealId: result.dealId },
      });

      return sendSuccess({
        res,
        data: {
          lead: result.updatedLead,
          customerId: result.customer.id,
          dealId: result.dealId,
        },
        message: 'Lead converted successfully into Customer and Deal',
      });
    } catch (error) {
      next(error);
    }
  }

  static async importCsv(req: any, res: Response, next: NextFunction) {
    try {
      const { leads } = req.body; // Expects array of lead objects from parsed CSV

      if (!Array.isArray(leads) || leads.length === 0) {
        throw new AppError('No leads provided for import', 400, 'EMPTY_IMPORT');
      }

      const createdLeads = await prisma.$transaction(
        leads.map((l: any) =>
          prisma.lead.create({
            data: {
              organizationId: req.organizationId,
              firstName: l.firstName || 'Unknown',
              lastName: l.lastName || '',
              companyName: l.companyName || null,
              email: l.email || `lead-${Date.now()}@placeholder.com`,
              phone: l.phone || null,
              source: l.source || 'WEBSITE',
              status: l.status || 'NEW',
              priority: l.priority || 'MEDIUM',
              estimatedValue: parseFloat(l.estimatedValue) || 0,
              assignedUserId: req.user.userId,
            },
          })
        )
      );

      return sendSuccess({
        res,
        statusCode: 201,
        data: { importedCount: createdLeads.length },
        message: `Successfully imported ${createdLeads.length} leads`,
      });
    } catch (error) {
      next(error);
    }
  }

  static async exportCsv(req: any, res: Response, next: NextFunction) {
    try {
      const leads = await prisma.lead.findMany({
        where: { organizationId: req.organizationId, deletedAt: null },
        include: {
          assignedUser: { select: { firstName: true, lastName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      // Format as CSV
      const headers = ['ID,First Name,Last Name,Company,Email,Phone,Source,Status,Priority,Value,Assigned Rep,Created At'];
      const rows = leads.map((l) =>
        [
          `"${l.id}"`,
          `"${l.firstName}"`,
          `"${l.lastName}"`,
          `"${l.companyName || ''}"`,
          `"${l.email}"`,
          `"${l.phone || ''}"`,
          `"${l.source}"`,
          `"${l.status}"`,
          `"${l.priority}"`,
          `"${l.estimatedValue}"`,
          `"${l.assignedUser ? `${l.assignedUser.firstName} ${l.assignedUser.lastName}` : 'Unassigned'}"`,
          `"${l.createdAt.toISOString()}"`,
        ].join(',')
      );

      const csvContent = [headers, ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="leads-export.csv"');
      return res.status(200).send(csvContent);
    } catch (error) {
      next(error);
    }
  }
}
