import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { queryKeys } from './queryKeys';

export interface AiQuotaStatus {
  userUsed: number;
  userLimit: number;
  orgUsed: number;
  orgLimit: number;
  dateKey: string;
  resetAtUtc: string;
  provider: 'cloudflare' | 'ollama' | null;
  chatModel: string | null;
  configured: boolean;
}

export interface AiDocumentItem {
  id: string;
  title: string;
  fileType: string;
  category?: string;
  accessLevel?: string;
  status: string;
  createdAt: string;
  _count?: { chunks: number };
}

export interface SalesMindSourceItem {
  index?: number;
  documentId: string;
  title: string;
  category?: string;
  chunkIndex?: number;
  score: number;
  excerpt?: string;
}

export interface SalesMindChatResponse {
  answer: string;
  ragStatus?: 'MATCHED' | 'NO_RELEVANT_DOCS' | 'DISABLED';
  sources: SalesMindSourceItem[];
  toolsUsed: string[];
  analytics?: Array<{ label: string; value: string }>;
  model: string;
  provider: string;
  quota: AiQuotaStatus;
}

export function useAiStatus() {
  return useQuery<AiQuotaStatus>({
    queryKey: queryKeys.ai.status,
    queryFn: async () => {
      const res = await api.get('/ai/status');
      return res.data.data;
    },
  });
}

export function useAiDocuments() {
  return useQuery<AiDocumentItem[]>({
    queryKey: queryKeys.ai.documents,
    queryFn: async () => {
      const res = await api.get('/ai/documents');
      return res.data.data;
    },
  });
}

export function useIngestAiDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      title: string;
      fileType: 'TXT' | 'MD' | 'CSV';
      category?: string;
      accessLevel?: 'ALL' | 'MANAGERS_ONLY';
      content: string;
    }) => {
      const res = await api.post('/ai/documents', payload);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ai.documents });
      queryClient.invalidateQueries({ queryKey: queryKeys.ai.status });
    },
  });
}

export function useDeleteAiDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/ai/documents/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ai.documents });
    },
  });
}

export function useSalesMindChat() {
  const queryClient = useQueryClient();
  return useMutation<
    SalesMindChatResponse,
    unknown,
    { message: string; includeCrmContext?: boolean; includeDocs?: boolean }
  >({
    mutationFn: async (payload) => {
      const res = await api.post('/ai/chat', payload);
      return res.data.data;
    },
    onSuccess: (data) => {
      if (data?.quota) {
        queryClient.setQueryData(queryKeys.ai.status, data.quota);
      } else {
        queryClient.invalidateQueries({ queryKey: queryKeys.ai.status });
      }
    },
  });
}

export interface LeadScoreItem {
  leadId: string;
  name: string;
  companyName: string | null;
  status: string;
  score: number;
  priority: 'High' | 'Medium' | 'Low';
  confidence: 'High' | 'Medium' | 'Low';
  missingFields: string[];
  factors: Array<{ label: string; impact: number; detail: string }>;
}

export interface DealProbabilityItem {
  dealId: string;
  title: string;
  customerName: string;
  stageName: string;
  value: number;
  stageBaseline: number;
  estimatedProbability: number;
  confidence: 'High' | 'Medium' | 'Low';
  positiveFactors: Array<{ label: string; impact: number; detail: string }>;
  negativeFactors: Array<{ label: string; impact: number; detail: string }>;
  disclaimer: string;
}

export interface SalesForecastData {
  period: 'THIS_MONTH' | 'NEXT_MONTH' | 'THIS_QUARTER';
  periodStart: string;
  periodEnd: string;
  actualWonRevenue: number;
  actualWonDeals: number;
  predictedWeightedRevenue: number;
  expectedTotalForecast: number;
  conservativeForecast: number;
  upsideForecast: number;
  unscheduledOpenPipeline: number;
  unscheduledDealsCount: number;
  confidence: 'High' | 'Medium' | 'Low';
  assumptions: string[];
  drivers: string[];
  disclaimer: string;
}

export function useLeadScores(enabled = true) {
  return useQuery<LeadScoreItem[]>({
    queryKey: ['ai', 'intelligence', 'leads'],
    queryFn: async () => {
      const res = await api.get('/ai/intelligence/leads');
      return (res.data?.data || []) as LeadScoreItem[];
    },
    enabled,
    retry: false,
  });
}

export function useDealProbabilities(enabled = true) {
  return useQuery<DealProbabilityItem[]>({
    queryKey: ['ai', 'intelligence', 'deals'],
    queryFn: async () => {
      const res = await api.get('/ai/intelligence/deals');
      return (res.data?.data || []) as DealProbabilityItem[];
    },
    enabled,
    retry: false,
  });
}

export function useSalesForecast(
  period: 'THIS_MONTH' | 'NEXT_MONTH' | 'THIS_QUARTER' = 'THIS_MONTH',
  enabled = true
) {
  return useQuery<SalesForecastData>({
    queryKey: ['ai', 'intelligence', 'forecast', period],
    queryFn: async () => {
      const res = await api.get('/ai/intelligence/forecast', { params: { period } });
      return res.data?.data as SalesForecastData;
    },
    enabled,
    retry: false,
  });
}

export interface SmartFollowUpItem {
  leadId: string;
  name: string;
  companyName: string | null;
  email: string;
  status: string;
  priority: string;
  aiScore: number;
  urgency: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  overdueCount: number;
  daysSinceLastTouch: number;
  recommendedAction: string;
  suggestedFollowUpDate: string;
  reasons: string[];
}

export interface RecommendedNextAction {
  actionKey: string;
  entityType: 'LEAD' | 'DEAL';
  entityId: string;
  entityName: string;
  subtitle: string;
  priority: 'HIGH' | 'MEDIUM';
  ruleCode: string;
  actionTitle: string;
  reasoning: string;
  suggestedDate: string;
  value: number;
}

export interface FollowUpDraftResponse {
  targetType: 'LEAD' | 'DEAL';
  targetId: string;
  toEmail: string;
  toName: string;
  purpose: string;
  tone: string;
  subject: string;
  bodyText: string;
  requiresApproval: boolean;
  disclaimer: string;
  quota: AiQuotaStatus;
}

export function useSmartFollowUps(enabled = true) {
  return useQuery<SmartFollowUpItem[]>({
    queryKey: queryKeys.ai.followUps,
    queryFn: async () => {
      const res = await api.get('/ai/intelligence/follow-ups');
      return (res.data?.data || []) as SmartFollowUpItem[];
    },
    enabled,
    retry: false,
  });
}

export function useRecommendedActions(enabled = true) {
  return useQuery<RecommendedNextAction[]>({
    queryKey: queryKeys.ai.recommendations,
    queryFn: async () => {
      const res = await api.get('/ai/intelligence/recommendations');
      return (res.data?.data || []) as RecommendedNextAction[];
    },
    enabled,
    retry: false,
  });
}

export function useDismissRecommendation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { actionKey: string; entityType: 'LEAD' | 'DEAL'; entityId: string }) => {
      await api.post('/ai/recommendations/dismiss', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ai.recommendations });
    },
  });
}

export function useGenerateFollowUpDraft() {
  const queryClient = useQueryClient();
  return useMutation<
    FollowUpDraftResponse,
    unknown,
    {
      targetType: 'LEAD' | 'DEAL';
      targetId: string;
      purpose: 'FIRST_CONTACT' | 'POST_MEETING' | 'PROPOSAL_FOLLOWUP' | 'RE_ENGAGEMENT';
      tone?: 'PROFESSIONAL' | 'FRIENDLY' | 'CONCISE';
      customInstructions?: string;
      includeDocs?: boolean;
    }
  >({
    mutationFn: async (payload) => {
      const res = await api.post('/ai/follow-ups/draft', payload);
      return res.data.data as FollowUpDraftResponse;
    },
    onSuccess: (data) => {
      if (data?.quota) {
        queryClient.setQueryData(queryKeys.ai.status, data.quota);
      }
    },
  });
}

export function useApproveAndSendFollowUp() {
  const queryClient = useQueryClient();
  return useMutation<
    { sent: boolean; skipped: boolean; messageId: string | null },
    unknown,
    {
      targetType: 'LEAD' | 'DEAL';
      targetId: string;
      toEmail: string;
      toName?: string;
      subject: string;
      bodyText: string;
      approved: true;
    }
  >({
    mutationFn: async (payload) => {
      const res = await api.post('/ai/follow-ups/send', payload);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ai.followUps });
      queryClient.invalidateQueries({ queryKey: queryKeys.ai.recommendations });
      queryClient.invalidateQueries({ queryKey: queryKeys.activities.all });
    },
  });
}
