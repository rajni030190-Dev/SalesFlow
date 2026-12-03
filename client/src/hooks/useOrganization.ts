import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../lib/errors';

export function useCurrentOrganization(enabled = true) {
  return useQuery({
    queryKey: queryKeys.organization.current,
    queryFn: async () => {
      const res = await api.get('/organizations/current');
      return res.data?.data;
    },
    enabled,
  });
}

export function useOnboardingStatus(enabled = true) {
  return useQuery({
    queryKey: ['organization', 'onboarding'],
    queryFn: async () => {
      const res = await api.get('/organizations/current/onboarding');
      return res.data?.data;
    },
    enabled,
    retry: false,
  });
}

export function useOrganizationMutations() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { refreshUser } = useAuth();

  const updateOrganization = useMutation({
    mutationFn: async (data: Record<string, any>) => {
      const res = await api.patch('/organizations/current', data);
      return res.data?.data;
    },
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.organization.current });
      await refreshUser().catch(() => {});
      toast.success('Organization settings updated successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update organization settings'));
    },
  });

  const loadSampleData = useMutation({
    mutationFn: async () => {
      const res = await api.post('/organizations/current/sample-data');
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organization', 'onboarding'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['deals'] });
      queryClient.invalidateQueries({ queryKey: ['activities'] });
      toast.success('Sample workspace data loaded');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to load sample data'));
    },
  });

  const clearSampleData = useMutation({
    mutationFn: async () => {
      const res = await api.delete('/organizations/current/sample-data');
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organization', 'onboarding'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['deals'] });
      queryClient.invalidateQueries({ queryKey: ['activities'] });
      toast.success('Sample data cleared');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to clear sample data'));
    },
  });

  const dismissOnboarding = useMutation({
    mutationFn: async () => {
      const res = await api.patch('/organizations/current/onboarding', {
        onboardingCompleted: true,
      });
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organization', 'onboarding'] });
    },
  });

  return {
    updateOrganization,
    loadSampleData,
    clearSampleData,
    dismissOnboarding,
  };
}
