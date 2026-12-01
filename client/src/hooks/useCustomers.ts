import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../lib/errors';

export function useCustomers(params: Record<string, any> = {}) {
  return useQuery({
    queryKey: queryKeys.customers.list(params),
    queryFn: async () => {
      const res = await api.get('/customers', { params });
      return {
        customers: (res.data?.data || []) as any[],
        meta: res.data?.meta || {},
      };
    },
  });
}

export function useCustomer(id: string | null) {
  return useQuery({
    queryKey: queryKeys.customers.detail(id || ''),
    queryFn: async () => {
      const res = await api.get(`/customers/${id}`);
      return res.data?.data;
    },
    enabled: Boolean(id),
  });
}

export function useCustomerMutations() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createCustomer = useMutation({
    mutationFn: async (customerData: Record<string, any>) => {
      const res = await api.post('/customers', customerData);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.dashboard });
      toast.success('Customer profile created successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to create customer'));
    },
  });

  const updateCustomer = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, any> }) => {
      const res = await api.patch(`/customers/${id}`, data);
      return res.data?.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.detail(variables.id) });
      toast.success('Customer profile updated successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update customer'));
    },
  });

  const addContact = useMutation({
    mutationFn: async ({ customerId, contactData }: { customerId: string; contactData: Record<string, any> }) => {
      const res = await api.post(`/customers/${customerId}/contacts`, contactData);
      return res.data?.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.detail(variables.customerId) });
      toast.success('Contact added successfully');
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to add contact'));
    },
  });

  return {
    createCustomer,
    updateCustomer,
    addContact,
  };
}
