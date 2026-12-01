import { z } from 'zod';

export const createDealSchema = z.object({
  body: z.object({
    customerId: z.string().uuid(),
    stageId: z.string().uuid(),
    title: z.string().min(1, 'Deal title is required'),
    value: z.number().nonnegative().default(0),
    probability: z.number().int().min(0).max(100).default(50),
    expectedCloseDate: z.string().optional().nullable(),
    ownerUserId: z.string().uuid().optional().nullable(),
    notes: z.string().optional().nullable(),
  }),
});

export const updateDealSchema = z.object({
  body: z.object({
    title: z.string().min(1).optional(),
    value: z.number().nonnegative().optional(),
    stageId: z.string().uuid().optional(),
    probability: z.number().int().min(0).max(100).optional(),
    expectedCloseDate: z.string().optional().nullable(),
    ownerUserId: z.string().uuid().optional().nullable(),
    notes: z.string().optional().nullable(),
    positionInStage: z.number().int().optional(),
  }),
});

export const updateDealStageSchema = z.object({
  body: z.object({
    stageId: z.string().uuid(),
    positionInStage: z.number().int().default(0),
  }),
});

export const closeDealSchema = z.object({
  body: z.object({
    isWon: z.boolean(),
    winLossReason: z.string().min(1, 'Reason is required'),
  }),
});
