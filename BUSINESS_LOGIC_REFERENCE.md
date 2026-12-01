# SalesFlow CRM – Business Logic & Calculations Reference
**Document:** System Specification & Mathematical Model  
**Version:** 1.0.0 (Phase B Database & Business Logic Hardening)  
**Status:** Verified by Vitest Test Suite  

---

## 1. Executive Summary

This document specifies the exact mathematical models, rounding conventions, state transitions, duplicate prevention policies, and metrics aggregation algorithms used across SalesFlow CRM.

---

## 2. Financial Arithmetic & Currency Rounding

### 2.1 Rounding Standard
SalesFlow strictly adheres to **Banker's Commercial Rounding (`ROUND_HALF_UP`)** to prevent systematic rounding drift over high-volume transactions:
- When a fractional cent is $\ge 0.005$, it rounds up to the nearest cent ($0.01$).
- When $< 0.005$, it truncates.
- Handled via `Prisma.Decimal.set({ precision: 20, rounding: Prisma.Decimal.ROUND_HALF_UP })` in `server/src/utils/money.ts`.

### 2.2 Quotation Line Item Mathematics
For each line item $i$ in a quotation:
$$\text{Base Item Amount}_i = \text{quantity}_i \times \text{unitPrice}_i$$
$$\text{Line Discount Amount}_i = \text{Base Item Amount}_i \times \left(\frac{\text{discount}_i}{100}\right)$$
$$\text{Line Net Amount}_i = \text{Base Item Amount}_i - \text{Line Discount Amount}_i$$
$$\text{Line Tax Amount}_i = \text{Line Net Amount}_i \times \left(\frac{\text{taxRate}_i}{100}\right)$$
$$\text{Line Total}_i = \text{round}_2(\text{Line Net Amount}_i + \text{Line Tax Amount}_i)$$

### 2.3 Quotation Header Totals
Aggregated across all line items $i \in \{1 \dots n\}$:
$$\text{Subtotal} = \text{round}_2\left(\sum_{i=1}^n \text{Line Net Amount}_i\right)$$
$$\text{Tax Amount} = \text{round}_2\left(\sum_{i=1}^n \text{Line Tax Amount}_i\right)$$
$$\text{Global Discount Amount} = (\text{Subtotal} + \text{Tax Amount}) \times \left(\frac{\text{quotationDiscount}}{100}\right)$$
$$\text{Grand Total} = \text{round}_2(\text{Subtotal} + \text{Tax Amount} - \text{Global Discount Amount})$$

---

## 3. Duplicate Prevention & Entity Integrity Policies

To ensure CRM data quality, SalesFlow enforces multi-tenant scoped uniqueness policies:

| Entity | Uniqueness Key | Enforcement Rule | Error Response |
| :--- | :--- | :--- | :--- |
| **Lead** | `organizationId + LOWER(email)` | Checked against active leads (`deletedAt IS NULL`, `status != 'CONVERTED'`). Same email can be used across different tenants. | `409 Conflict` (`DUPLICATE_LEAD`) |
| **Customer** | `organizationId + LOWER(companyName)` | One company profile per organization. | `409 Conflict` (`DUPLICATE_CUSTOMER`) |
| **Contact** | `customerId + LOWER(email)` | Email must be unique per customer account. | `409 Conflict` (`DUPLICATE_CONTACT_EMAIL`) |
| **Deal** | `organizationId + customerId + LOWER(title)` | Prevents duplicate open deals with the same title for the same customer. | `409 Conflict` (`DUPLICATE_DEAL`) |
| **Product** | `organizationId + UPPER(sku)` | SKU must be strictly unique per tenant catalog. | `409 Conflict` (`DUPLICATE_SKU`) |
| **Quotation** | `organizationId + quotationNumber` | Number format: `QT-YYYY-XXXX`. Auto-incremented sequence with collision retry. | Collision resilience loop |

---

## 4. Sales Target Recalculation Engine

Sales Targets track quarterly and monthly performance against actual closed-won revenue:

### 4.1 Target Aggregation Formula
For any target assigned to a user $u$ (or team $t$) covering time window $[T_{\text{start}}, T_{\text{end}}]$:
$$\text{Achieved Revenue} = \sum_{d \in \text{Deals}_{\text{WON}}} d.\text{value}$$
$$\text{Won Deal Count} = |\text{Deals}_{\text{WON}}|$$
where:
$$\text{Deals}_{\text{WON}} = \{ d \in \text{Deals} \mid d.\text{organizationId} = \text{orgId} \land d.\text{userId} = u \land d.\text{stage.isWon} = \text{true} \land d.\text{closedAt} \in [T_{\text{start}}, T_{\text{end}}] \}$$

### 4.2 Achievement Percentage
$$\text{Achievement \%} = \begin{cases} 
0.00 & \text{if } \text{targetAmount} = 0 \\
\text{round}_2\left(\frac{\text{Achieved Revenue}}{\text{targetAmount}} \times 100\right) & \text{if } \text{targetAmount} > 0 
\end{cases}$$

---

## 5. Dashboard vs. Reports Metric Consistency

SalesFlow enforces consistent metric definitions across the entire analytics subsystem:
- **Total Leads:** Active leads (`organizationId = orgId AND deletedAt IS NULL`). In Reports, the sum of lead counts grouped by lead source equals `dashboard.summary.totalLeads`.
- **Won Revenue:** Sum of `deal.value` where `stage.isWon = true` and `deal.deletedAt IS NULL`. Verified across both Dashboard metrics and Performance charts.
- **Conversion Rate:**
  $$\text{Conversion Rate} = \text{round}_2\left(\frac{\text{Total Converted Leads}}{\text{Total Historical Leads}} \times 100\right)$$
