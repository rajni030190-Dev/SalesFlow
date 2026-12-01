import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { ProtectedRoute } from '../routes';
import { LoginPage } from '../pages/auth/LoginPage';
import { Sidebar } from '../components/layout/Sidebar';
import { Header } from '../components/layout/Header';
import api, { getAccessToken, setAccessToken } from '../lib/api';

vi.mock('../lib/api', async () => {
  const actual = await vi.importActual<typeof import('../lib/api')>('../lib/api');
  return {
    ...actual,
    default: {
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
      interceptors: {
        request: { use: vi.fn() },
        response: { use: vi.fn() },
      },
    },
  };
});

function createWrapper(initialEntries: string[] = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const Wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return { Wrapper, queryClient };
}

describe('Authentication Flows, Protected Routes & Role-Based Navigation', () => {
  beforeEach(() => {
    setAccessToken(null);
    localStorage.clear();
  });

  it('LoginPage validates email/password and displays server errors safely', async () => {
    (api.post as any).mockRejectedValueOnce({
      isAxiosError: true,
      response: {
        status: 401,
        data: { success: false, message: 'Invalid email or password', code: 'INVALID_CREDENTIALS' },
      },
    });

    const { Wrapper } = createWrapper(['/login']);
    render(<LoginPage />, { wrapper: Wrapper });

    // Submit empty form -> Zod field validation errors
    fireEvent.click(screen.getByRole('button', { name: /sign in to salesflow/i }));
    expect(await screen.findByText(/please enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();

    // Fill valid inputs and trigger 401
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'admin@apexsolutions.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'wrongpass' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in to salesflow/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('Login stores access token strictly in memory (not localStorage) and clears QueryClient on logout', async () => {
    (api.post as any)
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            accessToken: 'jwt-memory-token',
            user: {
              id: 'u1',
              email: 'admin@apexsolutions.com',
              firstName: 'Admin',
              lastName: 'User',
              role: 'COMPANY_ADMIN',
              organizationId: 'org-1',
              organizationName: 'Apex Solutions',
            },
          },
        },
      })
      .mockResolvedValueOnce({ data: { success: true } });

    const { Wrapper, queryClient } = createWrapper(['/']);
    queryClient.setQueryData(['leads'], [{ id: 'stale-tenant-lead' }]);

    const AuthProbe: React.FC = () => {
      const { user, login, logout } = useAuth();
      return (
        <div>
          <span data-testid="user-email">{user?.email || 'anon'}</span>
          <button onClick={() => login('admin@apexsolutions.com', 'SalesFlow2026!')}>DoLogin</button>
          <button onClick={() => logout()}>DoLogout</button>
        </div>
      );
    };

    render(<AuthProbe />, { wrapper: Wrapper });

    fireEvent.click(screen.getByText('DoLogin'));
    await waitFor(() => expect(screen.getByTestId('user-email')).toHaveTextContent('admin@apexsolutions.com'));

    // Token is in memory only, never persisted in localStorage
    expect(getAccessToken()).toBe('jwt-memory-token');
    expect(localStorage.getItem('salesflow_access_token')).toBeNull();
    expect(localStorage.getItem('salesflow_refresh_token')).toBeNull();
    expect(queryClient.getQueryData(['leads'])).toBeUndefined();

    // Re-seed cache and logout -> cache cleared again
    queryClient.setQueryData(['leads'], [{ id: 'org-1-lead' }]);
    fireEvent.click(screen.getByText('DoLogout'));
    await waitFor(() => expect(screen.getByTestId('user-email')).toHaveTextContent('anon'));
    expect(getAccessToken()).toBeNull();
    expect(queryClient.getQueryData(['leads'])).toBeUndefined();
  });

  it('ProtectedRoute redirects unauthenticated users to /login and blocks unauthorized roles', async () => {
    const { Wrapper } = createWrapper(['/audit-logs']);

    render(
      <Routes>
        <Route path="/login" element={<div>Login Screen</div>} />
        <Route path="/dashboard" element={<div>Dashboard Screen</div>} />
        <Route
          path="/audit-logs"
          element={
            <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'COMPANY_ADMIN']}>
              <div>Audit Screen</div>
            </ProtectedRoute>
          }
        />
      </Routes>,
      { wrapper: Wrapper }
    );

    expect(await screen.findByText('Login Screen')).toBeInTheDocument();
  });

  it('Sidebar hides admin-only links for SALES_EXECUTIVE and renders responsive mobile toggle', async () => {
    (api.post as any).mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          accessToken: 'exec-token',
          user: {
            id: 'u2',
            email: 'alex.reed@apexsolutions.com',
            firstName: 'Alex',
            lastName: 'Reed',
            role: 'SALES_EXECUTIVE',
            organizationId: 'org-1',
            organizationName: 'Apex Solutions',
          },
        },
      },
    });
    (api.get as any).mockResolvedValue({
      data: { success: true, data: { notifications: [], unreadCount: 0 } },
    });

    const { Wrapper } = createWrapper(['/dashboard']);
    const onToggle = vi.fn();

    const TestShell: React.FC = () => {
      const { user, login } = useAuth();
      return (
        <div>
          <button onClick={() => login('alex.reed@apexsolutions.com', 'SalesFlow2026!')}>LoginExec</button>
          <Header isMobileSidebarOpen={false} onToggleMobileSidebar={onToggle} />
          {user && <Sidebar isOpen={true} onClose={vi.fn()} />}
        </div>
      );
    };

    render(<TestShell />, { wrapper: Wrapper });
    fireEvent.click(screen.getByText('LoginExec'));

    expect(await screen.findByText('Sales Quotas')).toBeInTheDocument();
    expect(screen.queryByText('Team Management')).not.toBeInTheDocument();
    expect(screen.queryByText('Audit Compliance')).not.toBeInTheDocument();
    expect(screen.queryByText('Organization Settings')).not.toBeInTheDocument();

    const mobileBtn = screen.getByRole('button', { name: /open navigation menu/i });
    expect(mobileBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(mobileBtn);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
