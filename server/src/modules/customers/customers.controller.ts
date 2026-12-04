import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { createAuditLog } from '../../utils/auditLogger';
import { parsePaginationParams } from '../../utils/pagination';

export class CustomersController {
  static async listCustomers(req: any, res: Response, next: NextFunction) {
    try {
      const { search, page = '1', limit = '25' } = req.query;
      const { page: pageNum, limit: limitNum, skip } = parsePaginationParams(page, limit, 25, 100);

      const where: any = {
        organizationId: req.organizationId,
        deletedAt: null,
      };

      if (search) {
        where.OR = [
          { companyName: { contains: String(search) } },
          { industry: { contains: String(search) } },
          { city: { contains: String(search) } },
        ];
      }

      const [customers, totalCount] = await Promise.all([
        prisma.customer.findMany({
          where,
          include: {
            contacts: true,
            ownerUser: { select: { id: true, firstName: true, lastName: true } },
            _count: {
              select: { deals: true, quotations: true, activities: true },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limitNum,
        }),
        prisma.customer.count({ where }),
      ]);

      return sendSuccess({
        res,
        data: customers,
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

  static async getCustomer(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const customer = await prisma.customer.findFirst({
        where: { id, organizationId: req.organizationId, deletedAt: null },
        include: {
          contacts: true,
          ownerUser: { select: { id: true, firstName: true, lastName: true, email: true } },
          deals: {
            include: { stage: true },
            orderBy: { createdAt: 'desc' },
          },
          quotations: {
            orderBy: { createdAt: 'desc' },
          },
          activities: {
            include: { user: { select: { firstName: true, lastName: true } } },
            orderBy: { scheduledAt: 'desc' },
          },
        },
      });

      if (!customer) {
        throw new AppError('Customer not found', 404, 'NOT_FOUND');
      }

      return sendSuccess({ res, data: customer });
    } catch (error) {
      next(error);
    }
  }

  static async createCustomer(req: any, res: Response, next: NextFunction) {
    try {
      const {
        companyName,
        industry,
        website,
        taxId,
        addressLine,
        city,
        state,
        country,
        postalCode,
        primaryContact,
      } = req.body;

      const trimmedName = String(companyName).trim();

      // Duplicate prevention: warn/block if a company with the exact same name exists in this org
      const existing = await prisma.customer.findFirst({
        where: {
          organizationId: req.organizationId,
          companyName: trimmedName,
          deletedAt: null,
        },
      });

      if (existing) {
        throw new AppError(
          `A customer account named "${trimmedName}" already exists in your organization.`,
          409,
          'DUPLICATE_CUSTOMER'
        );
      }

      // If primary contact email is provided, check for duplicate primary contact email in this org
      if (primaryContact?.email) {
        const existingContact = await prisma.contact.findFirst({
          where: {
            customer: { organizationId: req.organizationId, deletedAt: null },
            email: String(primaryContact.email).trim().toLowerCase(),
          },
        });
        if (existingContact) {
          throw new AppError(
            `A contact with email "${primaryContact.email}" already exists under an active customer.`,
            409,
            'DUPLICATE_CONTACT_EMAIL'
          );
        }
      }

      // Transactional creation of customer and initial primary contact
      const customer = await prisma.$transaction(async (tx) => {
        return tx.customer.create({
          data: {
            organizationId: req.organizationId,
            ownerUserId: req.user.userId,
            companyName: trimmedName,
            industry,
            website,
            taxId,
            addressLine,
            city,
            state,
            country,
            postalCode,
            contacts: primaryContact
              ? {
                  create: {
                    firstName: primaryContact.firstName,
                    lastName: primaryContact.lastName,
                    email: String(primaryContact.email).trim().toLowerCase(),
                    phone: primaryContact.phone,
                    designation: primaryContact.designation,
                    isPrimary: true,
                  },
                }
              : undefined,
          },
          include: { contacts: true },
        });
      });

      await createAuditLog({
        req,
        action: 'CREATE',
        entityType: 'CUSTOMER',
        entityId: customer.id,
        newValues: { companyName: trimmedName },
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: customer,
        message: 'Customer account created',
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateCustomer(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const existing = await prisma.customer.findFirst({
        where: { id, organizationId: req.organizationId, deletedAt: null },
      });

      if (!existing) {
        throw new AppError('Customer not found', 404, 'NOT_FOUND');
      }

      // Whitelist update fields to prevent mass assignment (e.g. organizationId)
      const {
        companyName,
        industry,
        website,
        taxId,
        addressLine,
        city,
        state,
        country,
        postalCode,
      } = req.body;

      const updated = await prisma.customer.update({
        where: { id },
        data: {
          companyName,
          industry,
          website,
          taxId,
          addressLine,
          city,
          state,
          country,
          postalCode,
        },
      });

      await createAuditLog({
        req,
        action: 'UPDATE',
        entityType: 'CUSTOMER',
        entityId: id,
        oldValues: { companyName: existing.companyName },
        newValues: { companyName: updated.companyName },
      });

      return sendSuccess({ res, data: updated, message: 'Customer updated' });
    } catch (error) {
      next(error);
    }
  }

  static async addContact(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const customer = await prisma.customer.findFirst({
        where: { id, organizationId: req.organizationId, deletedAt: null },
      });

      if (!customer) {
        throw new AppError('Customer not found', 404, 'NOT_FOUND');
      }

      const { firstName, lastName, email, phone, designation, isPrimary } = req.body;

      const contact = await prisma.contact.create({
        data: {
          customerId: id,
          firstName,
          lastName,
          email,
          phone,
          designation,
          isPrimary: Boolean(isPrimary),
        },
      });

      return sendSuccess({ res, statusCode: 201, data: contact, message: 'Contact added' });
    } catch (error) {
      next(error);
    }
  }
}
