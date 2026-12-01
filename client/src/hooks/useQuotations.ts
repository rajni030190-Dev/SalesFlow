import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../lib/errors';

export function useQuotations(params: Record<string, any> = {}) {
  return useQuery({
    queryKey: queryKeys.quotations.list(params),
    queryFn: async () => {
      const res = await api.get('/quotations', { params });
      return (res.data?.data || []) as any[];
    },
  });
}

export function useQuotation(id: string | null) {
  return useQuery({
    queryKey: queryKeys.quotations.detail(id || ''),
    queryFn: async () => {
      const res = await api.get(`/quotations/${id}`);
      return res.data?.data;
    },
    enabled: Boolean(id),
  });
}

export function useProducts() {
  return useQuery({
    queryKey: queryKeys.quotations.products,
    queryFn: async () => {
      const res = await api.get('/quotations/products');
      return (res.data?.data || []) as any[];
    },
  });
}

export function useQuotationMutations() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createQuotation = useMutation({
    mutationFn: async (quotationData: Record<string, any>) => {
      const res = await api.post('/quotations', quotationData);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      toast.success("Quotation generated successfully with banker's rounding");
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to create quotation'));
    },
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await api.patch(`/quotations/${id}/status`, { status });
      return res.data?.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.detail(variables.id) });
      toast.success(`Quotation marked as ${variables.status}`);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update quotation status'));
    },
  });

  return {
    createQuotation,
    updateStatus,
  };
}
