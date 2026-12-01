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

  return {
    updateOrganization,
  };
}
