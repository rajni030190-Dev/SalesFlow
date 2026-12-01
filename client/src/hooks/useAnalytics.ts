import { useQuery } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';

export function useDashboardData() {
  return useQuery({
    queryKey: queryKeys.analytics.dashboard,
    queryFn: async () => {
      const [dashRes, trendsRes, repRes, sourcesRes] = await Promise.all([
        api.get('/analytics/dashboard'),
        api.get('/analytics/revenue-trends'),
        api.get('/analytics/rep-performance'),
        api.get('/analytics/lead-sources'),
      ]);

      return {
        dashboard: dashRes.data?.data || null,
        revenueTrends: (trendsRes.data?.data || []) as any[],
        repPerformance: (repRes.data?.data || []) as any[],
        leadSources: (sourcesRes.data?.data || []) as any[],
      };
    },
    staleTime: 30000,
  });
}
