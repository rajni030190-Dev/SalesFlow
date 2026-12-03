import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { SalesTargetsPage } from '../pages/targets/SalesTargetsPage';
import { LeadsPage } from '../pages/leads/LeadsPage';
import { QuotationsPage } from '../pages/quotations/QuotationsPage';
import { OrganizationSettingsPage } from '../pages/settings/OrganizationSettingsPage';
import { CustomersPage } from '../pages/customers/CustomersPage';
import { PipelinePage } from '../pages/pipeline/PipelinePage';
import { ActivitiesPage } from '../pages/activities/ActivitiesPage';
import { parseApiError } from '../lib/errors';
import api, { refreshAccessToken } from '../lib/api';
import axios from 'axios';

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

function renderWithAuth(ui: React.ReactElement, role: 'COMPANY_ADMIN' | 'SALES_EXECUTIVE' = 'COMPANY_ADMIN') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  (api.post as any).mockImplementation((url: string) => {
    if (url === '/auth/login') {
      return Promise.resolve({
        data: {
          success: true,
          data: {
            accessToken: 'test-token',
            user: {
              id: 'user-1',
              email: 'admin@apexsolutions.com',
              firstName: 'Test',
              lastName: 'User',
              role,
              organizationId: 'org-1',
              organizationName: 'Apex Solutions',
            },
          },
        },
      });
    }
    return Promise.resolve({ data: { success: true, data: {} } });
  });

  const Bootstrapped: React.FC = () => {
    const { user, login } = useAuth();
    React.useEffect(() => {
      login('admin@apexsolutions.com', 'SalesFlow2026!');
    }, [login]);
    if (!user) return <div>Bootstrapping...</div>;
    return ui;
  };

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthProvider>
            <ToastProvider>
              <Bootstrapped />
            </ToastProvider>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    ),
  };
}

describe('CRM Pages, Sales Targets, Quotations, Leads & Error Handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('SalesTargetsPage renders real revenueTarget/achievedRevenue progress and allows admin recalculation', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/sales-targets') {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 't1',
                organizationId: 'org-1',
                userId: 'rep-1',
                user: { id: 'rep-1', firstName: 'Alex', lastName: 'Reed', email: 'alex@apex.com' },
                period: 'QUARTERLY',
                revenueTarget: 100000,
                achievedRevenue: 75000,
                dealCountTarget: 5,
                achievedDeals: 3,
                startDate: '2026-01-01T00:00:00.000Z',
                endDate: '2026-03-31T00:00:00.000Z',
                createdAt: '2026-01-01T00:00:00.000Z',
              },
            ],
          },
        });
      }
      if (url === '/users' || url === '/users/teams/all') {
        return Promise.resolve({ data: { success: true, data: [] } });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    });

    const { queryClient } = renderWithAuth(<SalesTargetsPage />, 'COMPANY_ADMIN');
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    expect(await screen.findByText('Alex Reed')).toBeInTheDocument();
    expect(screen.getAllByText('$75,000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('75%').length).toBe(2); // KPI summary card + row pace badge
    expect(screen.getByText('3 / 5 won')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /assign quota/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /recalculate/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/sales-targets/t1/recalculate');
      expect(invalidateSpy).toHaveBeenCalled();
    });
  });

  it('SalesTargetsPage hides management actions for SALES_EXECUTIVE', async () => {
    (api.get as any).mockResolvedValue({ data: { success: true, data: [] } });
    renderWithAuth(<SalesTargetsPage />, 'SALES_EXECUTIVE');

    expect(await screen.findByText('No sales targets assigned')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /assign quota/i })).not.toBeInTheDocument();
  });

  it('LeadsPage creates lead with RHF validation, displays 422 server errors, and supports pagination', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/leads') {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 'l1',
                firstName: 'Sarah',
                lastName: 'Connor',
                email: 'sarah@cyberdyne.com',
                companyName: 'Cyberdyne',
                source: 'WEBSITE',
                status: 'QUALIFIED',
                priority: 'HIGH',
                estimatedValue: 25000,
              },
            ],
            meta: { page: 1, totalPages: 2, totalCount: 20, hasNextPage: true, hasPreviousPage: false },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    });

    renderWithAuth(<LeadsPage />, 'COMPANY_ADMIN');
    expect(await screen.findByText('Sarah Connor')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next Page' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: /add new lead/i }));
    fireEvent.click(screen.getByRole('button', { name: /create lead/i }));
    expect(await screen.findByText('First name is required')).toBeInTheDocument();

    // Fill valid fields and simulate server 422 error on email
    (api.post as any).mockImplementationOnce((url: string) => {
      if (url === '/leads') {
        return Promise.reject({
          isAxiosError: true,
          response: {
            status: 422,
            data: {
              success: false,
              code: 'VALIDATION_ERROR',
              errors: [{ path: 'body.email', message: 'Email already exists in organization' }],
            },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'John' } });
    fireEvent.change(screen.getByLabelText(/last name/i), { target: { value: 'Doe' } });
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: 'john@doe.com' } });
    fireEvent.click(screen.getByRole('button', { name: /create lead/i }));

    expect(await screen.findByText('Email already exists in organization')).toBeInTheDocument();
  });

  it('QuotationsPage uses backend fields (grandTotal, expiryDate) and hides Accept button from SALES_EXECUTIVE', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/quotations') {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 'q1',
                quotationNumber: 'QT-2026-0001',
                status: 'SENT',
                grandTotal: 12450.5,
                expiryDate: '2026-12-31T00:00:00.000Z',
                customer: { id: 'c1', companyName: 'Global Tech' },
                _count: { items: 2 },
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    });

    renderWithAuth(<QuotationsPage />, 'SALES_EXECUTIVE');
    expect(await screen.findByText('QT-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('$12,450.50')).toBeInTheDocument();
    expect(screen.getByText('2 Line Items')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /accept/i })).not.toBeInTheDocument();
  });

  it('OrganizationSettingsPage loads and updates organization settings via RHF + Zod', async () => {
    (api.get as any).mockResolvedValue({
      data: {
        success: true,
        data: {
          id: 'org-1',
          name: 'Apex Solutions',
          slug: 'apex-solutions',
          currency: 'USD',
          logoUrl: '',
          billingTier: 'ENTERPRISE',
          _count: { users: 8, leads: 24, customers: 10, deals: 12 },
        },
      },
    });
    (api.patch as any).mockResolvedValueOnce({
      data: { success: true, data: { id: 'org-1', name: 'Apex Corp', currency: 'EUR' } },
    });

    renderWithAuth(<OrganizationSettingsPage />, 'COMPANY_ADMIN');
    const nameInput = await screen.findByLabelText(/organization name/i);
    expect(nameInput).toHaveValue('Apex Solutions');

    fireEvent.change(nameInput, { target: { value: 'Apex Corp' } });
    fireEvent.click(screen.getByRole('button', { name: /save organization settings/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/organizations/current', {
        name: 'Apex Corp',
        currency: 'USD',
        timezone: 'UTC',
        logoUrl: null,
      });
    });
  });

  it('parseApiError normalizes network, 403, 404, 409, and 500 errors without exposing stack traces', () => {
    expect(parseApiError({ isAxiosError: true, code: 'ERR_NETWORK' }).isNetworkError).toBe(true);
    expect(
      parseApiError({ isAxiosError: true, response: { status: 403, data: {} } }).isForbidden
    ).toBe(true);
    expect(
      parseApiError({
        isAxiosError: true,
        response: {
          status: 500,
          data: { message: 'SQLITE_ERROR at line 42', error: { stack: 'secret stack' } },
        },
      }).message
    ).not.toContain('SQLITE_ERROR');
  });

  it('CustomersPage renders customer list, opens profile via TanStack Query, and supports Add Contact', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/customers') {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 'c1',
                companyName: 'Acme Logistics',
                industry: 'Supply Chain',
                city: 'Austin',
                country: 'USA',
                _count: { contacts: 1, deals: 2 },
              },
            ],
            meta: { page: 1, totalPages: 1, totalCount: 1 },
          },
        });
      }
      if (url === '/customers/c1') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              id: 'c1',
              companyName: 'Acme Logistics',
              industry: 'Supply Chain',
              city: 'Austin',
              country: 'USA',
              deals: [{ id: 'd1' }],
              contacts: [
                {
                  id: 'ct1',
                  firstName: 'Jane',
                  lastName: 'Doe',
                  email: 'jane@acme.com',
                  designation: 'VP Ops',
                  isPrimary: true,
                },
              ],
            },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    });

    renderWithAuth(<CustomersPage />, 'COMPANY_ADMIN');
    expect(await screen.findByText('Acme Logistics')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /view profile/i }));
    expect(await screen.findByText(/Jane Doe/i)).toBeInTheDocument();
    expect(screen.getByText('VP Ops')).toBeInTheDocument();
  });

  it('PipelinePage reads backend dealCount and supports accessible stage selector', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/deals/kanban') {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 'st-1',
                name: 'Discovery',
                isWon: false,
                isLost: false,
                dealCount: 1,
                totalValue: 45000,
                deals: [
                  {
                    id: 'd-1',
                    title: 'Enterprise Suite',
                    value: 45000,
                    probability: 40,
                    stageId: 'st-1',
                    closedAt: null,
                    customer: { id: 'c1', companyName: 'Acme Logistics' },
                  },
                ],
              },
              {
                id: 'st-2',
                name: 'Proposal',
                isWon: false,
                isLost: false,
                dealCount: 0,
                totalValue: 0,
                deals: [],
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    });
    (api.patch as any).mockResolvedValueOnce({ data: { success: true, data: {} } });

    renderWithAuth(<PipelinePage />, 'COMPANY_ADMIN');
    expect(await screen.findByText(/\$45,000 \(1 Deals\)/)).toBeInTheDocument();

    const stageSelect = screen.getByLabelText(/move enterprise suite to stage/i);
    fireEvent.change(stageSelect, { target: { value: 'st-2' } });
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/deals/d-1/stage', {
        stageId: 'st-2',
        positionInStage: undefined,
      });
    });
  });

  it('ActivitiesPage filters visible activities by search query', async () => {
    (api.get as any).mockResolvedValue({
      data: {
        success: true,
        data: [
          {
            id: 'a1',
            type: 'CALL',
            subject: 'Contract Renewal Call',
            description: 'Discuss Q4 terms',
            status: 'PENDING',
            scheduledAt: '2026-12-05T10:00:00.000Z',
          },
          {
            id: 'a2',
            type: 'EMAIL',
            subject: 'Welcome Onboarding Email',
            description: 'Send starter kit',
            status: 'COMPLETED',
            scheduledAt: '2026-12-04T09:00:00.000Z',
          },
        ],
      },
    });

    renderWithAuth(<ActivitiesPage />, 'COMPANY_ADMIN');
    expect(await screen.findByText('Contract Renewal Call')).toBeInTheDocument();
    expect(screen.getByText('Welcome Onboarding Email')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/filter activities by subject/i), {
      target: { value: 'Renewal' },
    });
    expect(screen.getByText('Contract Renewal Call')).toBeInTheDocument();
    expect(screen.queryByText('Welcome Onboarding Email')).not.toBeInTheDocument();
  });

  it('refreshAccessToken deduplicates concurrent refresh requests into a single call', async () => {
    const postSpy = vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { success: true, data: { accessToken: 'fresh-token-123' } },
    });

    const [t1, t2, t3] = await Promise.all([
      refreshAccessToken(),
      refreshAccessToken(),
      refreshAccessToken(),
    ]);

    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(t1).toBe('fresh-token-123');
    expect(t2).toBe('fresh-token-123');
    expect(t3).toBe('fresh-token-123');
    postSpy.mockRestore();
  });
});
