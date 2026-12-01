import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../lib/errors';

export function useUsers(params: Record<string, any> = {}, enabled = true) {
  return useQuery({
    queryKey: queryKeys.teams.users(params),
    queryFn: async () => {
      const res = await api.get('/users', { params });
      return (res.data?.data || []) as any[];
    },
    enabled,
  });
}

export function useTeams(enabled = true) {
  return useQuery({
    queryKey: queryKeys.teams.all,
    queryFn: async () => {
      const res = await api.get('/users/teams/all');
      return (res.data?.data || []) as any[];
    },
    enabled,
  });
}

export function useUserMutations() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createUser = useMutation({
    mutationFn: async (userData: Record<string, any>) => {
      const res = await api.post('/users', userData);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
      toast.success('Employee created successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to create employee'));
    },
  });

  const updateUser = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, any> }) => {
      const res = await api.patch(`/users/${id}`, data);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
      toast.success('Employee updated successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update employee'));
    },
  });

  const createTeam = useMutation({
    mutationFn: async (teamData: Record<string, any>) => {
      const res = await api.post('/users/teams', teamData);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
      toast.success('Sales team created successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to create team'));
    },
  });

  return {
    createUser,
    updateUser,
    createTeam,
  };
}
