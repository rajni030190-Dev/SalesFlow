/**
 * SalesFlow CRM – Centralized TanStack Query Keys Factory
 * Provides type-safe, scoped cache keys for seamless invalidation across the CRM.
 */

export const queryKeys = {
  leads: {
    all: ['leads'] as const,
    list: (params: Record<string, any> = {}) => ['leads', 'list', params] as const,
    detail: (id: string) => ['leads', 'detail', id] as const,
  },
  customers: {
    all: ['customers'] as const,
    list: (params: Record<string, any> = {}) => ['customers', 'list', params] as const,
    detail: (id: string) => ['customers', 'detail', id] as const,
  },
  deals: {
    all: ['deals'] as const,
    list: (params: Record<string, any> = {}) => ['deals', 'list', params] as const,
    kanban: ['deals', 'kanban'] as const,
    stages: ['deals', 'stages'] as const,
    detail: (id: string) => ['deals', 'detail', id] as const,
  },
  activities: {
    all: ['activities'] as const,
    list: (params: Record<string, any> = {}) => ['activities', 'list', params] as const,
    calendar: ['activities', 'calendar'] as const,
    detail: (id: string) => ['activities', 'detail', id] as const,
  },
  quotations: {
    all: ['quotations'] as const,
    list: (params: Record<string, any> = {}) => ['quotations', 'list', params] as const,
    products: ['quotations', 'products'] as const,
    detail: (id: string) => ['quotations', 'detail', id] as const,
  },
  salesTargets: {
    all: ['sales-targets'] as const,
    list: (params: Record<string, any> = {}) => ['sales-targets', 'list', params] as const,
    detail: (id: string) => ['sales-targets', 'detail', id] as const,
  },
  teams: {
    all: ['teams', 'all'] as const,
    users: (params: Record<string, any> = {}) => ['users', 'list', params] as const,
  },
  organization: {
    current: ['organization', 'current'] as const,
  },
  analytics: {
    all: ['analytics'] as const,
    dashboard: ['analytics', 'dashboard'] as const,
    revenueTrends: ['analytics', 'revenue-trends'] as const,
    repPerformance: ['analytics', 'rep-performance'] as const,
    leadSources: ['analytics', 'lead-sources'] as const,
  },
  notifications: {
    all: ['notifications'] as const,
  },
  audit: {
    all: ['audit'] as const,
    list: (params: Record<string, any> = {}) => ['audit', 'list', params] as const,
  },
  ai: {
    status: ['ai', 'status'] as const,
    documents: ['ai', 'documents'] as const,
    followUps: ['ai', 'intelligence', 'follow-ups'] as const,
    recommendations: ['ai', 'intelligence', 'recommendations'] as const,
  },
};
