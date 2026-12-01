import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  entityType?: string | null;
  entityId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export function useNotifications(enabled = true) {
  return useQuery({
    queryKey: queryKeys.notifications.all,
    queryFn: async () => {
      const res = await api.get('/notifications');
      return {
        notifications: (res.data?.data?.notifications || []) as NotificationItem[],
        unreadCount: Number(res.data?.data?.unreadCount || 0),
      };
    },
    enabled,
    refetchInterval: 30000,
    staleTime: 15000,
  });
}

export function useNotificationMutations() {
  const queryClient = useQueryClient();

  const markAsRead = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.patch(`/notifications/${id}/read`);
      return res.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });

  const markAllRead = useMutation({
    mutationFn: async () => {
      const res = await api.patch('/notifications/read-all');
      return res.data;
    },
    onSuccess: () => {
      queryClient.setQueryData(queryKeys.notifications.all, (old: any) => {
        if (!old) return old;
        return {
          notifications: (old.notifications || []).map((n: NotificationItem) => ({
            ...n,
            isRead: true,
          })),
          unreadCount: 0,
        };
      });
    },
  });

  return { markAsRead, markAllRead };
}
