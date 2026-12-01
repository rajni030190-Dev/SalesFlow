# SalesFlow CRM – REST API Reference & Specification
**Document:** API Design Standard, Endpoints & Contract Reference  
**Version:** 1.0.0 (Phase C Standardized API)  
**Base URL:** `/api/v1`  
**Interactive UI:** `http://localhost:5000/api/v1/docs`  
**OpenAPI Specification:** `http://localhost:5000/api/v1/docs/openapi.json`  

---

## 1. Global API Standards

### 1.1 Content Negotiation & Encoding
- All endpoints accept and return `application/json; charset=utf-8`.
- Date and time values follow ISO-8601 UTC standard: `YYYY-MM-DDTHH:mm:ss.sssZ`.
- Currency amounts are rounded to 2 decimal places using Banker's Rounding (`ROUND_HALF_UP`).

### 1.2 Authentication
Requests require a standard HTTP Authorization header:
```http
Authorization: Bearer <jwt_access_token>
```

### 1.3 Request Correlation
Clients may pass a correlation identifier in the request header:
```http
X-Request-Id: <uuid_or_custom_id>
```
The server propagates this ID in every response header as `X-Request-Id` and binds it to all diagnostic logs.

---

## 2. Standardized Response Formats

### 2.1 Standard Success Response (`200 OK`, `201 Created`)
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": { ... },
  "meta": {},
  "error": null
}
```

### 2.2 Standard Paginated List Response (`200 OK`)
```json
{
  "success": true,
  "message": "Data retrieved successfully",
  "data": [ ... ],
  "meta": {
    "page": 1,
    "limit": 25,
    "totalCount": 100,
    "totalPages": 4,
    "hasNextPage": true,
    "hasPreviousPage": false
  },
  "error": null
}
```

### 2.3 Standard Error Response (`4xx`, `5xx`)
```json
{
  "success": false,
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "errors": [
    {
      "path": "body.companyName",
      "message": "Company name is required"
    }
  ],
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [ ... ]
  },
  "data": null
}
```

---

## 3. Core Endpoint Catalog

### Authentication (`/api/v1/auth`)
| Method | Endpoint | Description | Auth Required | RBAC Scope |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Authenticate credentials; issue JWTs | Public | All |
| `GET` | `/auth/me` | Fetch authenticated user profile | Bearer | All |
| `POST` | `/auth/refresh` | Rotate refresh token and issue new access token | Public | All |
| `POST` | `/auth/logout` | Revoke active refresh token session | Bearer | All |

### Leads Management (`/api/v1/leads`)
| Method | Endpoint | Description | Auth Required | RBAC Scope |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/leads` | List paginated leads with search and filters | Bearer | Exec (own), Admin/Manager (all) |
| `POST` | `/leads` | Create new lead (duplicate email prevention) | Bearer | All authenticated roles |
| `GET` | `/leads/:id` | Get lead details by UUID | Bearer | Exec (own), Admin/Manager (all) |
| `PATCH` | `/leads/:id` | Update lead contact or pipeline state | Bearer | Exec (own), Admin/Manager (all) |
| `DELETE` | `/leads/:id` | Soft delete lead record | Bearer | Admin & Manager only |
| `POST` | `/leads/:id/convert` | Atomic 3-way conversion to Customer + Deal | Bearer | All authenticated roles |

### Customers & Contacts (`/api/v1/customers`)
| Method | Endpoint | Description | Auth Required | RBAC Scope |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/customers` | List company accounts with contact counts | Bearer | All authenticated roles |
| `POST` | `/customers` | Create customer organization & primary contact | Bearer | All authenticated roles |
| `GET` | `/customers/:id` | Get customer profile & associated contacts | Bearer | All authenticated roles |
| `PATCH` | `/customers/:id` | Update customer details | Bearer | All authenticated roles |
| `POST` | `/customers/:id/contacts` | Add additional contact to customer account | Bearer | All authenticated roles |

### Deals & Pipeline Kanban (`/api/v1/deals`)
| Method | Endpoint | Description | Auth Required | RBAC Scope |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/deals/kanban` | Grouped pipeline columns with deal aggregates | Bearer | All authenticated roles |
| `GET` | `/deals/stages` | List configured pipeline stages | Bearer | All authenticated roles |
| `GET` | `/deals` | List paginated deals | Bearer | All authenticated roles |
| `POST` | `/deals` | Create new deal opportunity | Bearer | All authenticated roles |
| `GET` | `/deals/:id` | Get deal details and timeline | Bearer | All authenticated roles |
| `PATCH` | `/deals/:id` | Update deal title, value, or close date | Bearer | All authenticated roles |
| `PATCH` | `/deals/:id/stage` | Move deal across pipeline stages | Bearer | All authenticated roles |
| `POST` | `/deals/:id/close` | Mark deal as Won or Lost with reason | Bearer | All authenticated roles |

### Activities & Follow-ups (`/api/v1/activities`)
| Method | Endpoint | Description | Auth Required | RBAC Scope |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/activities` | List scheduled follow-ups, calls, tasks | Bearer | Exec (own), Admin/Manager (all) |
| `GET` | `/activities/calendar` | Retrieve calendar feed by date range | Bearer | All authenticated roles |
| `POST` | `/activities` | Schedule new activity | Bearer | All authenticated roles |
| `PATCH` | `/activities/:id` | Update activity or toggle completed | Bearer | Owner, Admin, Manager |
| `DELETE` | `/activities/:id` | Remove scheduled activity | Bearer | Owner, Admin, Manager |

### Quotations & Pricing (`/api/v1/quotations`)
| Method | Endpoint | Description | Auth Required | RBAC Scope |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/quotations` | List commercial quotations | Bearer | All authenticated roles |
| `POST` | `/quotations` | Create quotation with calculated line items | Bearer | All authenticated roles |
| `GET` | `/quotations/products` | Browse product pricing catalog | Bearer | All authenticated roles |
| `POST` | `/quotations/products` | Create catalog product (unique SKU) | Bearer | Admin & Manager only |
| `PATCH` | `/quotations/:id/status` | Advance quote status (DRAFT -> ACCEPTED) | Bearer | Admin & Manager only for ACCEPT |

### Sales Targets & Quotas (`/api/v1/sales-targets`)
| Method | Endpoint | Description | Auth Required | RBAC Scope |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/sales-targets` | List quotas (role-scoped) | Bearer | Exec (own), Admin/Manager (all) |
| `POST` | `/sales-targets` | Assign sales quota to user or team | Bearer | Admin & Manager only |
| `GET` | `/sales-targets/:id` | Get sales target progress | Bearer | Target owner, Admin, Manager |
| `POST` | `/sales-targets/:id/recalculate` | Recalculate achievement from database deals | Bearer | Admin & Manager only |

### Analytics & Reports (`/api/v1/analytics`)
| Method | Endpoint | Description | Auth Required | RBAC Scope |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/analytics/dashboard` | Main KPI metrics, funnel counts, won revenue | Bearer | All authenticated roles |
| `GET` | `/analytics/lead-sources` | Lead source distribution report | Bearer | All authenticated roles |
| `GET` | `/analytics/revenue-trends` | Monthly revenue trends | Bearer | All authenticated roles |
| `GET` | `/analytics/rep-performance` | Rep comparison leaderboard | Bearer | Admin & Manager only |

### Health & Reliability (`/health`)
| Method | Endpoint | Description | Auth Required | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Liveness probe (Express process status) | Public | `200 OK` |
| `GET` | `/health/ready` | Readiness probe (Database connectivity verification) | Public | `200 OK` / `503 Service Unavailable` |
| `GET` | `/api/v1/docs` | Interactive Swagger UI Explorer | Public | `200 OK` HTML |
| `GET` | `/api/v1/docs/openapi.json` | OpenAPI 3.0.3 JSON Specification | Public | `200 OK` JSON |
