import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { createAuditLog } from '../../utils/auditLogger';
import { calculateQuotationTotals, roundToTwoDecimals } from '../../utils/money';

export class QuotationsController {
  static async listProducts(req: any, res: Response, next: NextFunction) {
    try {
      const products = await prisma.product.findMany({
        where: { organizationId: req.organizationId, isActive: true },
        orderBy: { name: 'asc' },
      });
      return sendSuccess({ res, data: products });
    } catch (error) {
      next(error);
    }
  }

  static async createProduct(req: any, res: Response, next: NextFunction) {
    try {
      const { sku, name, description, unitPrice, taxRate } = req.body;

      // Duplicate prevention: check SKU within organization
      const existing = await prisma.product.findFirst({
        where: { organizationId: req.organizationId, sku: String(sku).trim() },
      });

      if (existing) {
        throw new AppError(`A product with SKU "${sku}" already exists in your organization`, 409, 'DUPLICATE_SKU');
      }

      const product = await prisma.product.create({
        data: {
          organizationId: req.organizationId,
          sku: String(sku).trim(),
          name,
          description,
          unitPrice: roundToTwoDecimals(unitPrice || 0),
          taxRate: roundToTwoDecimals(taxRate || 0),
        },
      });

      return sendSuccess({ res, statusCode: 201, data: product, message: 'Product created' });
    } catch (error) {
      next(error);
    }
  }

  static async listQuotations(req: any, res: Response, next: NextFunction) {
    try {
      const { status, customerId } = req.query;

      const where: any = {
        organizationId: req.organizationId,
      };

      if (status) where.status = String(status);
      if (customerId) where.customerId = String(customerId);

      const quotations = await prisma.quotation.findMany({
        where,
        include: {
          customer: { select: { id: true, companyName: true } },
          deal: { select: { id: true, title: true } },
          _count: { select: { items: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });

      return sendSuccess({ res, data: quotations });
    } catch (error) {
      next(error);
    }
  }

  static async getQuotation(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const quotation = await prisma.quotation.findFirst({
        where: { id, organizationId: req.organizationId },
        include: {
          organization: { select: { id: true, name: true, currency: true, logoUrl: true } },
          customer: { include: { contacts: true } },
          deal: true,
          items: {
            include: { product: true },
          },
        },
      });

      if (!quotation) {
        throw new AppError('Quotation not found', 404, 'NOT_FOUND');
      }

      return sendSuccess({ res, data: quotation });
    } catch (error) {
      next(error);
    }
  }

  static async createQuotation(req: any, res: Response, next: NextFunction) {
    try {
      const { customerId, dealId, expiryDate, notes, terms, items } = req.body;

      // 1. Verify Customer exists and belongs to this organization
      const customer = await prisma.customer.findFirst({
        where: { id: customerId, organizationId: req.organizationId, deletedAt: null },
      });
      if (!customer) {
        throw new AppError('Customer not found in your organization', 404, 'CUSTOMER_NOT_FOUND');
      }

      // 2. If dealId is provided, verify Deal exists and belongs to this organization
      if (dealId) {
        const deal = await prisma.deal.findFirst({
          where: { id: dealId, organizationId: req.organizationId, deletedAt: null },
        });
        if (!deal) {
          throw new AppError('Deal not found in your organization', 404, 'DEAL_NOT_FOUND');
        }
      }

      // 3. Exact Decimal financial calculation for line items and aggregates
      const { subtotal, discountTotal, taxTotal, grandTotal, items: computedItems } = calculateQuotationTotals(items);

      // 4. Atomic transaction for sequential quotation number generation and record creation
      const quotation = await prisma.$transaction(async (tx) => {
        // Generate collision-resistant unique quotation number
        const count = await tx.quotation.count({
          where: { organizationId: req.organizationId },
        });
        const currentYear = new Date().getFullYear();
        let quotationNumber = `QT-${currentYear}-${String(count + 1).padStart(4, '0')}`;

        // Ensure collision resilience if multiple creations occur
        let existingWithNumber = await tx.quotation.findFirst({
          where: { organizationId: req.organizationId, quotationNumber },
        });
        let suffix = 1;
        while (existingWithNumber) {
          quotationNumber = `QT-${currentYear}-${String(count + 1 + suffix).padStart(4, '0')}`;
          existingWithNumber = await tx.quotation.findFirst({
            where: { organizationId: req.organizationId, quotationNumber },
          });
          suffix++;
        }

        const created = await tx.quotation.create({
          data: {
            organizationId: req.organizationId,
            customerId,
            dealId: dealId || null,
            createdById: req.user.userId,
            quotationNumber,
            status: 'DRAFT',
            expiryDate: new Date(expiryDate),
            subtotal,
            discountTotal,
            taxTotal,
            grandTotal,
            notes,
            terms,
            items: {
              create: computedItems.map((item, idx) => ({
                productId: items[idx].productId || null,
                description: items[idx].description,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                discountPercentage: item.discountPercentage,
                taxRate: item.taxRate,
                lineTotal: item.lineTotal,
              })),
            },
          },
          include: {
            customer: true,
            items: true,
          },
        });

        return created;
      });

      await createAuditLog({
        req,
        action: 'CREATE',
        entityType: 'QUOTATION',
        entityId: quotation.id,
        newValues: { quotationNumber: quotation.quotationNumber, grandTotal: quotation.grandTotal },
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: quotation,
        message: 'Quotation created successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateStatus(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { status } = req.body;

      const existing = await prisma.quotation.findFirst({
        where: { id, organizationId: req.organizationId },
      });

      if (!existing) {
        throw new AppError('Quotation not found', 404, 'NOT_FOUND');
      }

      // Check role permissions: Sales Executives cannot mark quotations as ACCEPTED directly
      if (status === 'ACCEPTED' && req.user.role === 'SALES_EXECUTIVE') {
        throw new AppError(
          'Only Sales Managers or Company Admins can approve and mark quotations as ACCEPTED',
          403,
          'FORBIDDEN'
        );
      }

      // Prevent modifications to already finalized quotations
      if (existing.status === 'ACCEPTED' && status !== 'ACCEPTED') {
        throw new AppError('Accepted quotations cannot be reverted', 400, 'INVALID_TRANSITION');
      }

      const quotation = await prisma.quotation.update({
        where: { id },
        data: { status },
      });

      await createAuditLog({
        req,
        action: 'STATUS_CHANGE',
        entityType: 'QUOTATION',
        entityId: id,
        oldValues: { status: existing.status },
        newValues: { status },
      });

      return sendSuccess({ res, data: quotation, message: `Quotation status updated to ${status}` });
    } catch (error) {
      next(error);
    }
  }
}
