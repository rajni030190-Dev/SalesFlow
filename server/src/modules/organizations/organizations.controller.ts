import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { getPlanEntitlements } from '../../config/plans';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';

export class OrganizationsController {
  static async listAll(req: any, res: Response, next: NextFunction) {
    try {
      const orgs = await prisma.organization.findMany({
        include: {
          _count: {
            select: { users: true, leads: true, deals: true, customers: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      return sendSuccess({ res, data: orgs });
    } catch (error) {
      next(error);
    }
  }

  static async getCurrent(req: any, res: Response, next: NextFunction) {
    try {
      const org = await prisma.organization.findUnique({
        where: { id: req.organizationId },
        include: {
          _count: {
            select: { users: true, leads: true, deals: true, customers: true, documents: true },
          },
        },
      });

      if (!org) {
        throw new AppError('Organization not found', 404, 'NOT_FOUND');
      }

      return sendSuccess({
        res,
        data: {
          ...org,
          entitlements: getPlanEntitlements(org.billingTier),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateCurrent(req: any, res: Response, next: NextFunction) {
    try {
      const { name, currency, logoUrl, timezone } = req.body;
      const updated = await prisma.organization.update({
        where: { id: req.organizationId },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(currency !== undefined ? { currency } : {}),
          ...(logoUrl !== undefined ? { logoUrl } : {}),
          ...(timezone !== undefined ? { timezone } : {}),
        },
      });
      return sendSuccess({
        res,
        data: {
          ...updated,
          entitlements: getPlanEntitlements(updated.billingTier),
        },
        message: 'Organization updated',
      });
    } catch (error) {
      next(error);
    }
  }

  static async getOnboarding(req: any, res: Response, next: NextFunction) {
    try {
      const org = await prisma.organization.findUnique({
        where: { id: req.organizationId },
        select: {
          id: true,
          name: true,
          currency: true,
          timezone: true,
          billingTier: true,
          subscriptionStatus: true,
          onboardingCompleted: true,
          hasSampleData: true,
          _count: {
            select: {
              users: true,
              invitations: true,
              leads: true,
              documents: true,
            },
          },
        },
      });

      if (!org) {
        throw new AppError('Organization not found', 404, 'NOT_FOUND');
      }

      return sendSuccess({
        res,
        data: {
          onboardingCompleted: org.onboardingCompleted,
          hasSampleData: org.hasSampleData,
          entitlements: getPlanEntitlements(org.billingTier),
          steps: {
            profileConfigured: Boolean(org.name && org.currency),
            teamInvited: org._count.users > 1 || org._count.invitations > 0,
            leadAdded: org._count.leads > 0,
            aiDocUploaded: org._count.documents > 0,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateOnboarding(req: any, res: Response, next: NextFunction) {
    try {
      const { onboardingCompleted } = req.body;
      const updated = await prisma.organization.update({
        where: { id: req.organizationId },
        data: { onboardingCompleted: Boolean(onboardingCompleted) },
        select: { onboardingCompleted: true },
      });
      return sendSuccess({ res, data: updated, message: 'Onboarding status updated' });
    } catch (error) {
      next(error);
    }
  }

  static async loadSampleData(req: any, res: Response, next: NextFunction) {
    try {
      const org = await prisma.organization.findUnique({
        where: { id: req.organizationId },
        select: { id: true, hasSampleData: true },
      });

      if (!org) {
        throw new AppError('Organization not found', 404, 'NOT_FOUND');
      }

      if (org.hasSampleData) {
        return sendSuccess({
          res,
          data: { hasSampleData: true, created: false },
          message: 'Sample data is already loaded for this workspace',
        });
      }

      await prisma.$transaction(async (tx) => {
        const stages = await tx.dealStage.findMany({
          where: { organizationId: req.organizationId },
          orderBy: { displayOrder: 'asc' },
        });
        const activeStage = stages.find((s) => !s.isWon && !s.isLost) || stages[0];
        const wonStage = stages.find((s) => s.isWon) || activeStage;

        const customer = await tx.customer.create({
          data: {
            organizationId: req.organizationId,
            ownerUserId: req.user.userId,
            companyName: 'Acme Demo Industries [Sample]',
            website: 'https://acmedemo.example.com',
            industry: 'Software & Cloud',
            city: 'San Francisco',
            country: 'United States',
          },
        });

        await tx.contact.create({
          data: {
            customerId: customer.id,
            firstName: 'Jordan',
            lastName: 'Blake',
            email: `sample-contact-${org.id.slice(0, 8)}@acmedemo.example.com`,
            designation: 'VP of Operations',
            isPrimary: true,
          },
        });

        await tx.lead.createMany({
          data: [
            {
              organizationId: req.organizationId,
              assignedUserId: req.user.userId,
              firstName: 'Maya',
              lastName: 'Lin',
              companyName: '[Sample] Nimbus Cloud Corp',
              email: `sample-lead-1-${org.id.slice(0, 8)}@example.com`,
              source: 'WEBSITE',
              status: 'QUALIFIED',
              priority: 'HIGH',
              estimatedValue: 32000,
            },
            {
              organizationId: req.organizationId,
              assignedUserId: req.user.userId,
              firstName: 'Liam',
              lastName: 'Patel',
              companyName: '[Sample] Vertex Logistics',
              email: `sample-lead-2-${org.id.slice(0, 8)}@example.com`,
              source: 'REFERRAL',
              status: 'CONTACTED',
              priority: 'MEDIUM',
              estimatedValue: 18500,
            },
            {
              organizationId: req.organizationId,
              assignedUserId: req.user.userId,
              firstName: 'Elena',
              lastName: 'Cruz',
              companyName: '[Sample] Orion Retail',
              email: `sample-lead-3-${org.id.slice(0, 8)}@example.com`,
              source: 'SOCIAL',
              status: 'NEW',
              priority: 'LOW',
              estimatedValue: 9500,
            },
          ],
        });

        if (activeStage && wonStage) {
          await tx.deal.createMany({
            data: [
              {
                organizationId: req.organizationId,
                customerId: customer.id,
                stageId: activeStage.id,
                ownerUserId: req.user.userId,
                title: '[Sample] Enterprise Annual Rollout',
                value: 45000,
                probability: activeStage.defaultProbability,
              },
              {
                organizationId: req.organizationId,
                customerId: customer.id,
                stageId: wonStage.id,
                ownerUserId: req.user.userId,
                title: '[Sample] Pilot Onboarding Package',
                value: 15000,
                probability: 100,
              },
            ],
          });
        }

        await tx.activity.createMany({
          data: [
            {
              organizationId: req.organizationId,
              userId: req.user.userId,
              customerId: customer.id,
              type: 'CALL',
              subject: '[Sample] Executive Discovery Call',
              status: 'PENDING',
              scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            },
            {
              organizationId: req.organizationId,
              userId: req.user.userId,
              customerId: customer.id,
              type: 'MEETING',
              subject: '[Sample] Technical Architecture Review',
              status: 'COMPLETED',
              scheduledAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
              completedAt: new Date(),
            },
          ],
        });

        await tx.organization.update({
          where: { id: req.organizationId },
          data: { hasSampleData: true },
        });
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: { hasSampleData: true, created: true },
        message: 'Sample workspace data loaded successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  static async clearSampleData(req: any, res: Response, next: NextFunction) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.activity.deleteMany({
          where: {
            organizationId: req.organizationId,
            subject: { startsWith: '[Sample]' },
          },
        });
        await tx.deal.deleteMany({
          where: {
            organizationId: req.organizationId,
            title: { startsWith: '[Sample]' },
          },
        });
        await tx.lead.deleteMany({
          where: {
            organizationId: req.organizationId,
            companyName: { startsWith: '[Sample]' },
          },
        });
        await tx.customer.deleteMany({
          where: {
            organizationId: req.organizationId,
            companyName: 'Acme Demo Industries [Sample]',
          },
        });
        await tx.organization.update({
          where: { id: req.organizationId },
          data: { hasSampleData: false },
        });
      });

      return sendSuccess({
        res,
        data: { hasSampleData: false },
        message: 'Sample data cleared from workspace',
      });
    } catch (error) {
      next(error);
    }
  }
}
