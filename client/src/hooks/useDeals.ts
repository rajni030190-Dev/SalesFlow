import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../lib/errors';

export function useDeals(params: Record<string, any> = {}) {
  return useQuery({
    queryKey: queryKeys.deals.list(params),
    queryFn: async () => {
      const res = await api.get('/deals', { params });
      return {
        deals: (res.data?.data || []) as any[],
        meta: res.data?.meta || {},
      };
    },
  });
}

export function useKanban() {
  return useQuery({
    queryKey: queryKeys.deals.kanban,
    queryFn: async () => {
      const res = await api.get('/deals/kanban');
      return (res.data?.data || []) as any[];
    },
  });
}

export function useStages() {
  return useQuery({
    queryKey: queryKeys.deals.stages,
    queryFn: async () => {
      const res = await api.get('/deals/stages');
      return (res.data?.data || []) as any[];
    },
  });
}

export function useDealMutations() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createDeal = useMutation({
    mutationFn: async (dealData: Record<string, any>) => {
      const res = await api.post('/deals', dealData);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.deals.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success('Deal opportunity created successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to create deal'));
    },
  });

  const updateDeal = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, any> }) => {
      const res = await api.patch(`/deals/${id}`, data);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.deals.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success('Deal updated successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update deal'));
    },
  });

  const updateStage = useMutation({
    mutationFn: async ({
      id,
      stageId,
      positionInStage,
    }: {
      id: string;
      stageId: string;
      positionInStage?: number;
    }) => {
      const res = await api.patch(`/deals/${id}/stage`, { stageId, positionInStage });
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.deals.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.salesTargets.all });
      toast.success('Deal stage updated');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update deal stage'));
    },
  });

  const closeDeal = useMutation({
    mutationFn: async ({
      id,
      isWon,
      winLossReason,
    }: {
      id: string;
      isWon: boolean;
      winLossReason: string;
    }) => {
      const res = await api.post(`/deals/${id}/close`, { isWon, winLossReason });
      return res.data?.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.deals.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.salesTargets.all });
      toast.success(variables.isWon ? 'Deal marked as Won!' : 'Deal marked as Lost');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to close deal'));
    },
  });

  return {
    createDeal,
    updateDeal,
    updateStage,
    closeDeal,
  };
}
