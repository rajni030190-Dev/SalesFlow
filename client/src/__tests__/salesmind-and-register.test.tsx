import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as AuthContextModule from '../context/AuthContext';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { SalesMindPage } from '../pages/ai/SalesMindPage';
import { OnboardingChecklist } from '../components/dashboard/OnboardingChecklist';
import api, { setAccessToken } from '../lib/api';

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

function renderWithProviders(ui: React.ReactElement, initialEntries: string[] = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider>
          <ToastProvider>{ui}</ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('RegisterPage & SalesMindPage (G2/G7)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAccessToken(null);
    localStorage.clear();
  });

  it('RegisterPage submits workspace registration and navigates to dashboard', async () => {
    (api.post as any).mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          accessToken: 'tok-new',
          user: {
            id: 'u1',
            email: 'founder@acme.ai',
            firstName: 'Priya',
            lastName: 'Sharma',
            role: 'COMPANY_ADMIN',
            organizationId: 'org-1',
            organizationName: 'Acme AI',
          },
        },
      },
    });

    renderWithProviders(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/dashboard" element={<div>Dashboard Home</div>} />
      </Routes>,
      ['/register']
    );

    fireEvent.change(screen.getByPlaceholderText('Acme Robotics Inc.'), { target: { value: 'Acme AI' } });
    fireEvent.change(screen.getByPlaceholderText('Priya'), { target: { value: 'Priya' } });
    fireEvent.change(screen.getByPlaceholderText('Sharma'), { target: { value: 'Sharma' } });
    fireEvent.change(screen.getByPlaceholderText('you@company.com'), { target: { value: 'founder@acme.ai' } });
    fireEvent.change(screen.getByPlaceholderText('At least 6 characters'), { target: { value: 'Password123!' } });

    fireEvent.click(screen.getByRole('button', { name: /create free workspace/i }));

    await waitFor(() => {
      expect(screen.getByText('Dashboard Home')).toBeInTheDocument();
    });
    expect(api.post).toHaveBeenCalledWith('/auth/register', {
      organizationName: 'Acme AI',
      adminFirstName: 'Priya',
      adminLastName: 'Sharma',
      adminEmail: 'founder@acme.ai',
      password: 'Password123!',
    });
  });

  it('SalesMindPage displays quota, indexed documents, and sends chat prompt', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/ai/status') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              userUsed: 2,
              userLimit: 30,
              orgUsed: 5,
              orgLimit: 100,
              dateKey: '2026-12-02',
              resetAtUtc: '2026-12-03T00:00:00.000Z',
              provider: 'cloudflare',
              chatModel: '@cf/meta/llama-3.1-8b-instruct',
              configured: true,
            },
          },
        });
      }
      if (url === '/ai/documents') {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 'doc-1',
                title: 'Sales Playbook',
                fileType: 'MD',
                status: 'PROCESSED',
                createdAt: '2026-12-02T00:00:00Z',
                _count: { chunks: 3 },
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    });

    (api.post as any).mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          answer: 'Your open pipeline is $45,000.',
          sources: [{ documentId: 'doc-1', title: 'Sales Playbook', score: 0.91 }],
          toolsUsed: ['get_pipeline_summary', 'bi_pipeline_metrics'],
          analytics: [{ label: 'Open Pipeline', value: '$45,000' }],
          model: '@cf/meta/llama-3.1-8b-instruct',
          provider: 'cloudflare',
          quota: {
            userUsed: 3,
            userLimit: 30,
            orgUsed: 6,
            orgLimit: 100,
            dateKey: '2026-12-02',
            resetAtUtc: '2026-12-03T00:00:00.000Z',
            provider: 'cloudflare',
            chatModel: '@cf/meta/llama-3.1-8b-instruct',
            configured: true,
          },
        },
      },
    });

    renderWithProviders(<SalesMindPage />);

    await waitFor(() => {
      expect(screen.getByText(/Provider: cloudflare/i)).toBeInTheDocument();
      expect(screen.getByText('Sales Playbook')).toBeInTheDocument();
    });

    const input = screen.getByLabelText('SalesMind AI prompt');
    fireEvent.change(input, { target: { value: 'Summarize my pipeline' } });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(screen.getByText('Your open pipeline is $45,000.')).toBeInTheDocument();
      expect(screen.getByText('get_pipeline_summary')).toBeInTheDocument();
      expect(screen.getByText('Open Pipeline:')).toBeInTheDocument();
      expect(screen.getByText('$45,000')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /copy response/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /clear conversation/i })).toBeInTheDocument();
    });

    // Document deletion requires confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: /delete sales playbook/i }));
    expect(screen.getByText(/delete knowledge base document/i)).toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();

    (api.delete as any).mockResolvedValueOnce({ data: { success: true } });
    fireEvent.click(screen.getByRole('button', { name: /delete document/i }));

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/ai/documents/doc-1');
    });
  });

  it('OnboardingChecklist renders setup steps and triggers sample-data load and dismiss', async () => {
    const useAuthSpy = vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        id: 'u-1',
        email: 'admin@test.com',
        firstName: 'Priya',
        lastName: 'Sharma',
        role: 'COMPANY_ADMIN',
        organizationId: 'org-1',
        organizationName: 'Acme Corp',
      } as any,
      isLoading: false,
      sessionExpired: false,
      login: vi.fn(),
      registerWorkspace: vi.fn(),
      logout: vi.fn(),
      refreshUser: vi.fn(),
      hasRole: (roles: string[]) => roles.includes('COMPANY_ADMIN'),
    });
    (api.get as any).mockResolvedValue({
      data: {
        success: true,
        data: {
          onboardingCompleted: false,
          hasSampleData: false,
          steps: {
            profileConfigured: true,
            teamInvited: false,
            leadAdded: false,
            aiDocUploaded: false,
          },
        },
      },
    });
    (api.post as any).mockResolvedValueOnce({
      data: { success: true, data: { hasSampleData: true, created: true } },
    });
    (api.patch as any).mockResolvedValueOnce({
      data: { success: true, data: { onboardingCompleted: true } },
    });

    renderWithProviders(<OnboardingChecklist />);

    await waitFor(() => {
      expect(screen.getByText('Workspace Setup Checklist')).toBeInTheDocument();
      expect(screen.getByText('1/4 complete')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /load sample data/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/organizations/current/sample-data');
    });

    fireEvent.click(screen.getByRole('button', { name: /dismiss setup checklist/i }));
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/organizations/current/onboarding', {
        onboardingCompleted: true,
      });
    });
    useAuthSpy.mockRestore();
  });
});
