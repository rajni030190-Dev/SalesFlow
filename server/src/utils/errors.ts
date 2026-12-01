/**
 * SalesFlow CRM – Centralized Application Error Hierarchy
 * Standardized typed error classes for predictable HTTP error responses.
 */

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: any;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode: number = 400,
    code: string = 'BAD_REQUEST',
    details?: any,
    isOperational: boolean = true
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class BadRequestError extends AppError {
  constructor(message: string = 'Invalid request parameters', code: string = 'BAD_REQUEST', details?: any) {
    super(message, 400, code, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'Authentication required', code: string = 'UNAUTHORIZED', details?: any) {
    super(message, 401, code, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'You do not have permission to perform this action', code: string = 'FORBIDDEN', details?: any) {
    super(message, 403, code, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = 'Requested resource not found', code: string = 'NOT_FOUND', details?: any) {
    super(message, 404, code, details);
  }
}

export class ConflictError extends AppError {
  constructor(message: string = 'Resource conflict occurred', code: string = 'CONFLICT', details?: any) {
    super(message, 409, code, details);
  }
}

export class ValidationError extends AppError {
  constructor(message: string = 'Validation failed', details?: any, code: string = 'VALIDATION_ERROR') {
    super(message, 422, code, details);
  }
}

export class RateLimitError extends AppError {
  constructor(message: string = 'Too many requests. Please try again later.', code: string = 'RATE_LIMIT_EXCEEDED') {
    super(message, 429, code);
  }
}

export class InternalServerError extends AppError {
  constructor(message: string = 'An unexpected internal server error occurred', code: string = 'INTERNAL_SERVER_ERROR', details?: any) {
    super(message, 500, code, details, false);
  }
}
