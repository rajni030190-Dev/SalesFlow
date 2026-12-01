import type { AxiosError } from 'axios';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

export interface ApiFieldError {
  path: string;
  message: string;
}

export interface ApiErrorInfo {
  status?: number;
  code: string;
  message: string;
  fieldErrors: ApiFieldError[];
  isNetworkError: boolean;
  isAuthError: boolean;
  isForbidden: boolean;
  isNotFound: boolean;
  isConflict: boolean;
  isValidationError: boolean;
  isRateLimited: boolean;
}

/**
 * Normalizes any error (Axios, Phase C API envelope, or unknown) into a safe,
 * user-friendly structure without leaking stack traces or internal details.
 */
export function parseApiError(error: unknown, fallbackMessage = 'An unexpected error occurred.'): ApiErrorInfo {
  const axiosErr = error as AxiosError<any>;
  const response = axiosErr?.response;

  if (!response) {
    if (axiosErr?.code === 'ECONNABORTED') {
      return {
        code: 'REQUEST_TIMEOUT',
        message: 'The request timed out. Please try again.',
        fieldErrors: [],
        isNetworkError: true,
        isAuthError: false,
        isForbidden: false,
        isNotFound: false,
        isConflict: false,
        isValidationError: false,
        isRateLimited: false,
      };
    }
    if (axiosErr?.isAxiosError || axiosErr?.code === 'ERR_NETWORK') {
      return {
        code: 'NETWORK_ERROR',
        message: 'Unable to reach the server. Please check your connection and try again.',
        fieldErrors: [],
        isNetworkError: true,
        isAuthError: false,
        isForbidden: false,
        isNotFound: false,
        isConflict: false,
        isValidationError: false,
        isRateLimited: false,
      };
    }

    const msg = error instanceof Error && error.message ? error.message : fallbackMessage;
    return {
      code: 'UNKNOWN_ERROR',
      message: msg,
      fieldErrors: [],
      isNetworkError: false,
      isAuthError: false,
      isForbidden: false,
      isNotFound: false,
      isConflict: false,
      isValidationError: false,
      isRateLimited: false,
    };
  }

  const status = response.status;
  const payload = response.data || {};
  const envelopeError = payload.error;
  const code = String(payload.code || envelopeError?.code || `HTTP_${status}`);

  const rawErrors: any[] = Array.isArray(payload.errors)
    ? payload.errors
    : Array.isArray(envelopeError?.details)
    ? envelopeError.details
    : [];

  const fieldErrors: ApiFieldError[] = rawErrors
    .filter((item) => item && typeof item.message === 'string')
    .map((item) => ({
      path: String(item.path || ''),
      message: String(item.message),
    }));

  const serverMessage: string | undefined =
    (typeof payload.message === 'string' && payload.message.trim()) ||
    (typeof envelopeError?.message === 'string' && envelopeError.message.trim()) ||
    undefined;

  let message = serverMessage || fallbackMessage;

  if (status === 401) {
    message = serverMessage || 'Your session has expired. Please sign in again.';
  } else if (status === 403) {
    message = serverMessage || 'You do not have permission to perform this action.';
  } else if (status === 404) {
    message = serverMessage || 'The requested resource was not found.';
  } else if (status === 409) {
    message = serverMessage || 'This record conflicts with an existing entry.';
  } else if (status === 422) {
    message = fieldErrors[0]?.message || serverMessage || 'Please review the highlighted form fields.';
  } else if (status === 429) {
    message = serverMessage || 'Too many requests. Please wait a moment and try again.';
  } else if (status >= 500) {
    message = 'A server error occurred while processing your request. Please try again shortly.';
  }

  return {
    status,
    code,
    message,
    fieldErrors,
    isNetworkError: false,
    isAuthError: status === 401,
    isForbidden: status === 403,
    isNotFound: status === 404,
    isConflict: status === 409,
    isValidationError: status === 422,
    isRateLimited: status === 429,
  };
}

/**
 * Convenience helper returning a safe, user-facing error message.
 */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  return parseApiError(error, fallback).message;
}

/**
 * Maps Phase C 422 Zod validation errors (e.g. "body.email" -> "email") onto React Hook Form fields.
 * Returns true if at least one field error was applied.
 */
export function applyServerValidationErrors<TFieldValues extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<TFieldValues>
): boolean {
  const parsed = parseApiError(error);
  if (!parsed.isValidationError || parsed.fieldErrors.length === 0) {
    return false;
  }

  let applied = false;
  for (const fieldErr of parsed.fieldErrors) {
    const cleanPath = fieldErr.path.replace(/^body\./, '').replace(/^query\./, '').replace(/^params\./, '');
    if (cleanPath) {
      setError(cleanPath as Path<TFieldValues>, {
        type: 'server',
        message: fieldErr.message,
      });
      applied = true;
    }
  }
  return applied;
}
