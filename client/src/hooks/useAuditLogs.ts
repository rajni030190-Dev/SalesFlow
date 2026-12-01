import { useQuery } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';

export interface AuditLogFilters {
  page?: number;
  limit?: number;
  action?: string;
  entityType?: string;
}

export function useAuditLogs(filters: AuditLogFilters = {}) {
  return useQuery({
    queryKey: queryKeys.audit.list(filters),
    queryFn: async () => {
      const res = await api.get('/audit', { params: filters });
      return {
        logs: (res.data?.data || []) as any[],
        meta: res.data?.meta || {},
      };
    },
  });
}
