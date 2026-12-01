# SalesFlow CRM – Centralized Error Handling & Exception Mapping
**Document:** System Error Handling Standard & Security Guide  
**Version:** 1.0.0 (Phase C)  
**Status:** Implemented in `server/src/middleware/errorHandler.ts` & `server/src/utils/errors.ts`  

---

## 1. Error Handling Philosophy

The SalesFlow error handling architecture ensures that:
1. **Predictable Client Contracts:** Every error response conforms to the standardized error schema with an HTTP status code, machine-readable code, human-readable message, and structured field details.
2. **No Information Leakage in Production:** Stack traces, internal SQL statements, file system paths, and raw database engine errors are strictly hidden from clients when `NODE_ENV === 'production'`.
3. **Database Exception Translation:** Prisma engine errors are mapped to appropriate HTTP status codes (`P2002` -> `409 Conflict`, `P2025` -> `404 Not Found`, `P2003` -> `400 Bad Request`).
4. **Backward Compatibility:** Preserves legacy `error: { code, message, details }` structure alongside the top-level standard fields `success: false, message, code, errors: []` to guarantee uninterrupted frontend operation.

---

## 2. Standardized Error Response Contract

```json
{
  "success": false,
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "errors": [
    {
      "path": "body.email",
      "message": "Valid email is required"
    }
  ],
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [
      {
        "path": "body.email",
        "message": "Valid email is required"
      }
    ]
  },
  "data": null
}
```

---

## 3. Application Error Class Hierarchy

```
Error (native JavaScript)
  └── AppError (Base custom error: statusCode, code, details, isOperational)
        ├── BadRequestError (400, BAD_REQUEST)
        ├── UnauthorizedError (401, UNAUTHORIZED)
        ├── ForbiddenError (403, FORBIDDEN)
        ├── NotFoundError (404, NOT_FOUND)
        ├── ConflictError (409, CONFLICT)
        ├── ValidationError (422, VALIDATION_ERROR)
        ├── RateLimitError (429, RATE_LIMIT_EXCEEDED)
        └── InternalServerError (500, INTERNAL_SERVER_ERROR)
```

### Usage Pattern in Services & Controllers
```typescript
import { NotFoundError, ForbiddenError, ConflictError } from '../../utils/errors';

// 404 Not Found
if (!lead) {
  throw new NotFoundError('Lead does not exist in your organization');
}

// 403 Forbidden
if (req.user.role === 'SALES_EXECUTIVE' && lead.assignedUserId !== req.user.userId) {
  throw new ForbiddenError('You do not have permission to modify this lead');
}

// 409 Conflict
if (existingLead) {
  throw new ConflictError('A lead with this email already exists', 'DUPLICATE_LEAD');
}
```

---

## 4. Prisma ORM Exception Mapping

The centralized error middleware automatically translates Prisma-specific errors:

| Prisma Error Code | Meaning | HTTP Status | Mapped Error Code | Client Message |
| :--- | :--- | :---: | :--- | :--- |
| `P2002` | Unique constraint violation | `409 Conflict` | `DUPLICATE_RESOURCE` | A record with this field already exists. |
| `P2025` | Record to update or delete not found | `404 Not Found` | `NOT_FOUND` | The requested record was not found or has been deleted. |
| `P2003` | Foreign key constraint violation | `400 Bad Request` | `FOREIGN_KEY_VIOLATION` | Foreign key constraint violation: referenced entity does not exist. |
| `PrismaClientValidationError` | Invalid Prisma query syntax | `400 Bad Request` | `DATABASE_VALIDATION_ERROR` | Database query validation failed. Please check provided data types. |

---

## 5. Security & Information Sanitization Rules

1. **Stack Trace Redaction:** Under `NODE_ENV === 'production'`, `details.stack` is never sent to the client. Stack traces are recorded only in server-side logs accompanied by the `requestId`.
2. **Malformed JSON Payloads:** If a client sends broken JSON syntax, Express `SyntaxError` is trapped and returned as `400 Bad Request` with `INVALID_JSON_BODY`, preventing default unstyled HTML error pages.
3. **Database Connection Failures:** Unhandled connection errors return a clean `500 Internal Server Error` with `code: 'INTERNAL_SERVER_ERROR'`, hiding database hostnames and credentials.
