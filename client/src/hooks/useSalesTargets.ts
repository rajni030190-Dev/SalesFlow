import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../lib/errors';

export interface SalesTarget {
  id: string;
  organizationId: string;
  userId?: string | null;
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
  teamId?: string | null;
  team?: {
    id: string;
    name: string;
  } | null;
  revenueTarget: number;
  achievedRevenue: number;
  dealCountTarget: number;
  achievedDeals: number;
  period: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | string;
  startDate: string;
  endDate: string;
  createdAt: string;
  updatedAt?: string;
}

export function calculateTargetAchievement(target: Pick<SalesTarget, 'revenueTarget' | 'achievedRevenue'>): number {
  const targetVal = Number(target.revenueTarget || 0);
  const achievedVal = Number(target.achievedRevenue || 0);
  if (targetVal <= 0) return 0;
  return Math.round((achievedVal / targetVal) * 1000) / 10;
}

export function useSalesTargets(params: Record<string, any> = {}) {
  return useQuery({
    queryKey: queryKeys.salesTargets.list(params),
    queryFn: async () => {
      const res = await api.get('/sales-targets', { params });
      return (res.data?.data || []) as SalesTarget[];
    },
  });
}

export function useSalesTargetMutations() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createTarget = useMutation({
    mutationFn: async (targetData: Record<string, any>) => {
      const res = await api.post('/sales-targets', targetData);
      return res.data?.data as SalesTarget;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.salesTargets.all });
      toast.success('Sales target assigned successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to assign sales target'));
    },
  });

  const updateTarget = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, any> }) => {
      const res = await api.patch(`/sales-targets/${id}`, data);
      return res.data?.data as SalesTarget;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.salesTargets.all });
      toast.success('Sales target updated');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update target'));
    },
  });

  const recalculateTarget = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post(`/sales-targets/${id}/recalculate`);
      return res.data?.data as SalesTarget;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.salesTargets.all });
      toast.success('Achievement recalculated from closed-won deals');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to recalculate achievement'));
    },
  });

  return {
    createTarget,
    updateTarget,
    recalculateTarget,
  };
}
