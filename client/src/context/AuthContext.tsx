import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import api, {
  clearAccessToken,
  refreshAccessToken,
  registerSessionExpiredHandler,
  setAccessToken,
} from '../lib/api';

export type UserRole = 'SUPER_ADMIN' | 'COMPANY_ADMIN' | 'SALES_MANAGER' | 'SALES_EXECUTIVE';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  organizationId: string;
  organizationName?: string;
  teamId?: string | null;
  teamName?: string | null;
  phone?: string | null;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<void>;
  registerWorkspace: (payload: {
    organizationName: string;
    adminFirstName: string;
    adminLastName: string;
    adminEmail: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasRole: (roles: string[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_FLAG_KEY = 'salesflow_authenticated';

function clearLegacyStorage() {
  localStorage.removeItem('salesflow_access_token');
  localStorage.removeItem('salesflow_refresh_token');
  localStorage.removeItem('salesflow_user');
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  const clearAuthState = useCallback(
    (expired = false) => {
      clearAccessToken();
      localStorage.removeItem(AUTH_FLAG_KEY);
      clearLegacyStorage();
      queryClient.clear();
      setUser(null);
      setSessionExpired(expired);
    },
    [queryClient]
  );

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      clearAuthState(true);
    });
    return () => {
      registerSessionExpiredHandler(null);
    };
  }, [clearAuthState]);

  // Cross-tab logout synchronization
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === AUTH_FLAG_KEY && !event.newValue) {
        clearAuthState(false);
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [clearAuthState]);

  const refreshUser = useCallback(async () => {
    const res = await api.get('/auth/me');
    if (res.data?.success && res.data?.data) {
      setUser(res.data.data);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const verifyAuth = async () => {
      clearLegacyStorage();
      const hasSession = localStorage.getItem(AUTH_FLAG_KEY) === '1';

      if (!hasSession) {
        if (isMounted) setIsLoading(false);
        return;
      }

      try {
        const token = await refreshAccessToken();
        if (!token) {
          if (isMounted) clearAuthState(false);
          return;
        }
        const res = await api.get('/auth/me');
        if (isMounted && res.data?.success && res.data?.data) {
          setUser(res.data.data);
          setSessionExpired(false);
        }
      } catch {
        if (isMounted) {
          clearAuthState(false);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    verifyAuth();
    return () => {
      isMounted = false;
    };
  }, [clearAuthState]);

  const login = useCallback(
    async (email: string, password: string) => {
      // Clear any previous tenant query cache before signing in
      queryClient.clear();
      clearLegacyStorage();

      const res = await api.post('/auth/login', { email, password });
      if (res.data?.success && res.data?.data) {
        const { accessToken, user: userData } = res.data.data;
        setAccessToken(accessToken);
        localStorage.setItem(AUTH_FLAG_KEY, '1');
        setSessionExpired(false);
        setUser(userData);
      }
    },
    [queryClient]
  );

  const registerWorkspace = useCallback(
    async (payload: {
      organizationName: string;
      adminFirstName: string;
      adminLastName: string;
      adminEmail: string;
      password: string;
    }) => {
      queryClient.clear();
      clearLegacyStorage();

      const res = await api.post('/auth/register', payload);
      if (res.data?.success && res.data?.data) {
        const { accessToken, user: userData } = res.data.data;
        setAccessToken(accessToken);
        localStorage.setItem(AUTH_FLAG_KEY, '1');
        setSessionExpired(false);
        setUser(userData);
      }
    },
    [queryClient]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Proceed with local state cleanup even if network call fails
    } finally {
      clearAuthState(false);
    }
  }, [clearAuthState]);

  const hasRole = useCallback(
    (roles: string[]) => {
      if (!user) return false;
      return roles.includes(user.role);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{ user, isLoading, sessionExpired, login, registerWorkspace, logout, refreshUser, hasRole }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
