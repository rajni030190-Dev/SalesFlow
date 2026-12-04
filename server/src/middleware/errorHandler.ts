import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { sendError } from '../utils/response';
import { AppError } from '../utils/errors';
import { Prisma } from '@prisma/client';
import { logger } from '../utils/logger';

export * from '../utils/errors';

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  _next: NextFunction
): Response {
  // 1. Handled Application Errors
  if (err instanceof AppError) {
    return sendError({
      res,
      statusCode: err.statusCode,
      message: err.message,
      code: err.code,
      details: err.details,
    });
  }

  // 2. Zod Validation Errors
  if (err instanceof ZodError) {
    const formattedErrors = err.errors.map((e) => ({
      path: e.path.join('.'),
      message: e.message,
      expected: (e as any).expected,
      received: (e as any).received,
    }));

    return sendError({
      res,
      statusCode: 422,
      message: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: formattedErrors,
    });
  }

  // 3. Prisma Known Request Errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': {
        const target = (err.meta?.target as string[])?.join(', ') || 'field';
        return sendError({
          res,
          statusCode: 409,
          message: `A record with this ${target} already exists.`,
          code: 'DUPLICATE_RESOURCE',
          details: { field: target },
        });
      }
      case 'P2025': {
        return sendError({
          res,
          statusCode: 404,
          message: 'The requested record was not found or has been deleted.',
          code: 'NOT_FOUND',
        });
      }
      case 'P2003': {
        return sendError({
          res,
          statusCode: 400,
          message: 'Foreign key constraint violation: referenced entity does not exist.',
          code: 'FOREIGN_KEY_VIOLATION',
        });
      }
      default:
        break;
    }
  }

  // 4. Prisma Validation Errors (schema mismatch)
  if (err instanceof Prisma.PrismaClientValidationError) {
    return sendError({
      res,
      statusCode: 400,
      message: 'Database query validation failed. Please check provided data types.',
      code: 'DATABASE_VALIDATION_ERROR',
    });
  }

  // 5. JSON Parsing Syntax Errors in Body
  if (err instanceof SyntaxError && 'body' in err) {
    return sendError({
      res,
      statusCode: 400,
      message: 'Malformed JSON payload in request body.',
      code: 'INVALID_JSON_BODY',
    });
  }

  // 6. Unhandled Internal Errors
  const isProduction = process.env.NODE_ENV === 'production';
  logger.error('Unhandled server error', err, {
    requestId: req.id,
    method: req.method,
    url: req.originalUrl || req.url,
    organizationId: (req as any).organizationId,
    userId: (req as any).user?.userId,
  });

  return sendError({
    res,
    statusCode: 500,
    message: isProduction ? 'An unexpected internal error occurred' : (err?.message || 'An unexpected internal error occurred'),
    code: 'INTERNAL_SERVER_ERROR',
    details: isProduction ? undefined : { stack: err?.stack },
  });
}
