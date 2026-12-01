import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../lib/errors';

export interface LeadFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  priority?: string;
  source?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export function useLeads(filters: LeadFilters = {}) {
  return useQuery({
    queryKey: queryKeys.leads.list(filters),
    queryFn: async () => {
      const res = await api.get('/leads', { params: filters });
      return {
        leads: (res.data?.data || []) as any[],
        meta: res.data?.meta || {},
      };
    },
  });
}

export function useLeadMutations() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createLead = useMutation({
    mutationFn: async (leadData: Record<string, any>) => {
      const res = await api.post('/leads', leadData);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.leads.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success('Lead created successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to create lead'));
    },
  });

  const updateLead = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, any> }) => {
      const res = await api.patch(`/leads/${id}`, data);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.leads.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success('Lead updated successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update lead'));
    },
  });

  const deleteLead = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/leads/${id}`);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.leads.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success('Lead deleted successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to delete lead'));
    },
  });

  const convertLead = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, any> }) => {
      const res = await api.post(`/leads/${id}/convert`, data);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.leads.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.deals.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success('Lead converted to Customer and Deal successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to convert lead'));
    },
  });

  return {
    createLead,
    updateLead,
    deleteLead,
    convertLead,
  };
}
