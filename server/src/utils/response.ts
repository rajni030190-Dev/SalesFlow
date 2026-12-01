import { Response } from 'express';

export interface PaginationMeta {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  [key: string]: any;
}

export interface ApiResponseOptions<T = any> {
  res: Response;
  statusCode?: number;
  data?: T;
  message?: string;
  meta?: Partial<PaginationMeta> | Record<string, any>;
}

export function sendSuccess<T>({
  res,
  statusCode = 200,
  data,
  message = 'Operation completed successfully',
  meta = {},
}: ApiResponseOptions<T>): Response {
  let enrichedMeta: Record<string, any> = { ...meta };
  if (
    typeof meta.page === 'number' &&
    (typeof meta.totalPages === 'number' || typeof meta.limit === 'number')
  ) {
    const totalPages =
      typeof meta.totalPages === 'number'
        ? meta.totalPages
        : Math.ceil((meta.totalCount || 0) / (meta.limit || 1)) || 1;

    enrichedMeta = {
      ...meta,
      totalPages,
      hasNextPage: meta.hasNextPage !== undefined ? meta.hasNextPage : meta.page < totalPages,
      hasPreviousPage: meta.hasPreviousPage !== undefined ? meta.hasPreviousPage : meta.page > 1,
    };
  }

  return res.status(statusCode).json({
    success: true,
    message,
    data: data !== undefined ? data : null,
    meta: enrichedMeta,
    error: null,
  });
}

export function sendCreated<T>({
  res,
  data,
  message = 'Resource created successfully',
  meta = {},
}: {
  res: Response;
  data: T;
  message?: string;
  meta?: Record<string, any>;
}): Response {
  return sendSuccess({
    res,
    statusCode: 201,
    data,
    message,
    meta,
  });
}

export function sendPaginated<T>({
  res,
  data,
  page,
  limit,
  totalCount,
  message = 'Data retrieved successfully',
}: {
  res: Response;
  data: T[];
  page: number;
  limit: number;
  totalCount: number;
  message?: string;
}): Response {
  const totalPages = Math.ceil(totalCount / (limit || 1)) || 1;
  const meta: PaginationMeta = {
    page,
    limit,
    totalCount,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };

  return sendSuccess({
    res,
    statusCode: 200,
    data,
    message,
    meta,
  });
}

export function sendError({
  res,
  statusCode = 500,
  message = 'Internal server error',
  code = 'INTERNAL_ERROR',
  details,
}: {
  res: Response;
  statusCode?: number;
  message?: string;
  code?: string;
  details?: any;
}): Response {
  const errorsList = Array.isArray(details) ? details : details !== undefined ? [details] : [];

  return res.status(statusCode).json({
    success: false,
    message,
    code,
    errors: errorsList,
    data: null,
    // Preserved for complete backward compatibility with existing tests and client
    error: {
      code,
      message,
      details: errorsList,
    },
  });
}
