import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../lib/errors';

export function useActivities(params: Record<string, any> = {}) {
  return useQuery({
    queryKey: queryKeys.activities.list(params),
    queryFn: async () => {
      const res = await api.get('/activities', { params });
      return (res.data?.data || []) as any[];
    },
  });
}

export function useActivityMutations() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createActivity = useMutation({
    mutationFn: async (activityData: Record<string, any>) => {
      const res = await api.post('/activities', activityData);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.activities.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.dashboard });
      toast.success('Activity scheduled successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to schedule activity'));
    },
  });

  const updateActivity = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, any> }) => {
      const res = await api.patch(`/activities/${id}`, data);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.activities.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.dashboard });
      toast.success('Activity updated');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update activity'));
    },
  });

  const deleteActivity = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/activities/${id}`);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.activities.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.dashboard });
      toast.success('Activity removed');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to delete activity'));
    },
  });

  return {
    createActivity,
    updateActivity,
    deleteActivity,
  };
}
