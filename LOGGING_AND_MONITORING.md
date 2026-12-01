# SalesFlow CRM – Logging, Observability & Health Monitoring Guide
**Document:** Telemetry, Correlation & Production Monitoring Architecture  
**Version:** 1.0.0 (Phase C)  
**Status:** Implemented in `server/src/utils/logger.ts` & `server/src/middleware/requestCorrelation.ts`  

---

## 1. Observability Architecture Overview

SalesFlow CRM features end-to-end request tracing, high-resolution latency tracking, multi-tenant contextual logging, and automated sensitive data redaction:

```
[ Inbound Request ] 
       │
       ▼
[ Request Correlation Middleware ] ──► Generates or adopts `X-Request-Id`
       │                                Starts `process.hrtime.bigint()`
       ▼
[ Business Execution ] ─────────────► Attaches `req.organizationId` & `req.user.userId`
       │                                Domain events logged via `logger.audit()`
       ▼
[ Outbound Response ] ──────────────► Calculates `durationMs`
                                        Records structured log to stdout/stderr
                                        Attaches `X-Request-Id` response header
```

---

## 2. Request Correlation & Distributed Tracing

Every incoming HTTP request is assigned a unique UUID correlation identifier:
- If the client supplies `X-Request-Id`, the server adopts that value to maintain end-to-end trace context across microservices or reverse proxies.
- If omitted, `crypto.randomUUID()` generates a new UUID.
- The ID is set on `req.id` and echoed in the `X-Request-Id` HTTP response header.

---

## 3. Sensitive Data Redaction Policy

To comply with SOC-2, GDPR, and enterprise security standards, the logger automatically intercepts and redacts sensitive fields:

### Redacted Keys:
- `password`
- `refreshToken` / `refresh_token`
- `token` / `access_token`
- `authorization` (Bearer tokens)
- `cookie`
- `secret`
- `jwt`
- `creditCard` / `credit_card`

### Redaction Behavior:
When logged, sensitive values are replaced with `"[REDACTED]"`. The redaction utility recursively traverses nested request bodies and context objects.

---

## 4. Environment-Specific Log Output

### Production Mode (`NODE_ENV=production`)
Outputs single-line, structured JSON to `stdout` (for `INFO`/`WARN`/`AUDIT`) and `stderr` (for `ERROR`), ideal for ingestion by Datadog, AWS CloudWatch, Grafana Loki, or Google Cloud Logging:
```json
{
  "timestamp": "2026-11-30T12:15:30.123Z",
  "level": "INFO",
  "message": "HTTP POST /api/v1/leads completed",
  "context": {
    "requestId": "5d2b704e-2895-46f9-b883-933df7571340",
    "method": "POST",
    "url": "/api/v1/leads",
    "statusCode": 201,
    "durationMs": 24.52,
    "organizationId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "userId": "u1v2w3x4-y5z6-7890-abcd-ef1234567890"
  }
}
```

### Development Mode (`NODE_ENV=development`)
Outputs color-coded, human-readable terminal output:
```
[INFO] 2026-11-30T12:15:30.123Z - HTTP POST /api/v1/leads completed | {"requestId":"5d2b704e...","durationMs":24.52}
```

---

## 5. Health Probes & Readiness Checks

| Endpoint | Probe Type | Purpose | Healthy Response | Unhealthy Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET /health` | Liveness | Checks if Node.js process is active and accepting requests | `200 OK` `{ "status": "ok", "uptimeSeconds": 1420 }` | `503 Service Unavailable` |
| `GET /health/ready` | Readiness | Pings database via `SELECT 1` with 3s timeout | `200 OK` `{ "status": "ready", "database": "connected" }` | `503 Service Unavailable` `{ "status": "unready", "database": "disconnected" }` |

Kubernetes / Container Orchestration Configuration:
```yaml
livenessProbe:
  httpGet:
    path: /health
    port: 5000
  initialDelaySeconds: 10
  periodSeconds: 15
readinessProbe:
  httpGet:
    path: /health/ready
    port: 5000
  initialDelaySeconds: 5
  periodSeconds: 10
```
