import React, { useState } from 'react';
import {
  Sparkles,
  Send,
  FileText,
  Trash2,
  Upload,
  Database,
  ShieldCheck,
  AlertCircle,
  Copy,
  Check,
  RotateCcw,
} from 'lucide-react';
import {
  useAiDocuments,
  useAiStatus,
  useDeleteAiDocument,
  useIngestAiDocument,
  useSalesMindChat,
} from '../../hooks/useSalesMindAI';
import { getErrorMessage } from '../../lib/errors';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  ragStatus?: 'MATCHED' | 'NO_RELEVANT_DOCS' | 'DISABLED';
  toolsUsed?: string[];
  analytics?: Array<{ label: string; value: string }>;
  sources?: Array<{
    index?: number;
    documentId: string;
    title: string;
    category?: string;
    chunkIndex?: number;
    score: number;
    excerpt?: string;
  }>;
}

const STARTER_PROMPTS = [
  'What is our total pipeline value?',
  'Which sales representative has the highest conversion rate?',
  "Compare this month's sales with last month",
  'What are the biggest reasons for lost deals?',
  'Which leads require immediate attention?',
  'What do our workspace playbooks say about discounts?',
];

export const SalesMindPage: React.FC = () => {
  const { data: status } = useAiStatus();
  const { data: documents = [], isLoading: docsLoading } = useAiDocuments();
  const chatMutation = useSalesMindChat();
  const ingestMutation = useIngestAiDocument();
  const deleteMutation = useDeleteAiDocument();

  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [prompt, setPrompt] = useState('');
  const [includeCrmContext, setIncludeCrmContext] = useState(true);
  const [includeDocs, setIncludeDocs] = useState(true);
  const [chatError, setChatError] = useState<string | null>(null);

  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<'TXT' | 'MD' | 'CSV'>('MD');
  const [docCategory, setDocCategory] = useState<'PLAYBOOK' | 'PRODUCT' | 'FAQ' | 'PRICING' | 'POLICY' | 'GENERAL'>('GENERAL');
  const [docAccessLevel, setDocAccessLevel] = useState<'ALL' | 'MANAGERS_ONLY'>('ALL');
  const [docContent, setDocContent] = useState('');
  const [expandedSourceKey, setExpandedSourceKey] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [docSuccess, setDocSuccess] = useState<string | null>(null);
  const [docToDelete, setDocToDelete] = useState<{ id: string; title: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleSend = async (textOverride?: string) => {
    const query = (textOverride ?? prompt).trim();
    if (query.length < 2 || chatMutation.isPending) return;

    setChatError(null);
    const userTurn: ChatTurn = { id: `u-${Date.now()}`, role: 'user', content: query };
    setMessages((prev) => [...prev, userTurn]);
    if (!textOverride) setPrompt('');

    try {
      const res = await chatMutation.mutateAsync({
        message: query,
        includeCrmContext,
        includeDocs,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.answer,
          ragStatus: res.ragStatus,
          toolsUsed: res.toolsUsed,
          analytics: res.analytics,
          sources: res.sources,
        },
      ]);
    } catch (err) {
      setChatError(getErrorMessage(err, 'SalesMind AI could not process your request.'));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocError(null);
    setDocSuccess(null);

    if (file.size > 512 * 1024) {
      setDocError('File size must be under 512 KB for free-tier indexing.');
      return;
    }

    const ext = file.name.split('.').pop()?.toUpperCase();
    if (ext === 'MD' || ext === 'CSV' || ext === 'TXT') {
      setDocType(ext);
    } else {
      setDocType('TXT');
    }

    if (!docTitle) {
      setDocTitle(file.name.replace(/\.[^/.]+$/, ''));
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setDocContent(text.slice(0, 150_000));
    };
    reader.readAsText(file);
  };

  const handleIngestDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setDocError(null);
    setDocSuccess(null);

    try {
      const res = await ingestMutation.mutateAsync({
        title: docTitle.trim(),
        fileType: docType,
        category: docCategory,
        accessLevel: docAccessLevel,
        content: docContent,
      });
      setDocSuccess(`Indexed "${res.title}" (${res.chunkCount} chunks).`);
      setDocTitle('');
      setDocContent('');
    } catch (err) {
      setDocError(getErrorMessage(err, 'Failed to index document.'));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Quota Status */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-indigo-600" aria-hidden="true" />
            SalesMind AI
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tenant-isolated CRM copilot &amp; RAG knowledge assistant
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 font-medium border border-slate-200">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            {status?.configured
              ? `Provider: ${status.provider}`
              : 'Provider not configured'}
          </span>
          {status && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 font-medium border border-indigo-200">
              Daily Quota: {status.userUsed}/{status.userLimit} (You) · {status.orgUsed}/{status.orgLimit} (Org)
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chat Column */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col min-h-[540px]">
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-slate-800">Assistant Conversation</span>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setChatError(null);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 px-2 py-0.5 rounded-md hover:bg-slate-100 transition-colors"
                  aria-label="Clear conversation"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Clear
                </button>
              )}
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCrmContext}
                  onChange={(e) => setIncludeCrmContext(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Include CRM Data
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDocs}
                  onChange={(e) => setIncludeDocs(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Include Knowledge Base
              </label>
            </div>
          </div>

          <div className="flex-1 p-5 overflow-y-auto space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10">
                <Sparkles className="w-10 h-10 text-indigo-500 mb-3" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-800">Ask SalesMind AI anything about your CRM</p>
                <p className="text-xs text-slate-500 mt-1 max-w-md">
                  Queries are strictly scoped to your organization and role permissions.
                </p>
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg">
                  {STARTER_PROMPTS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => handleSend(sp)}
                      className="text-left text-xs px-3 py-2 rounded-lg border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 text-slate-700 transition-colors"
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-50 border border-slate-200/90 text-slate-800'
                    }`}
                  >
                    <p>{m.content}</p>
                    {m.role === 'assistant' && (m.analytics?.length ?? 0) > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                        {m.analytics?.map((metric) => (
                          <span
                            key={`${metric.label}-${metric.value}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-slate-700 border border-slate-200 font-medium shadow-2xs"
                          >
                            <span className="text-slate-400">{metric.label}:</span>
                            <span className="font-bold text-slate-900">{metric.value}</span>
                          </span>
                        ))}
                      </div>
                    )}
                    {m.role === 'assistant' && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap gap-1.5">
                          {m.toolsUsed?.map((t) => (
                            <span
                              key={t}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200"
                            >
                              <Database className="w-3 h-3" aria-hidden="true" />
                              {t}
                            </span>
                          ))}
                          {m.ragStatus === 'NO_RELEVANT_DOCS' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                              No matching workspace docs found
                            </span>
                          )}
                          {m.sources?.map((s, idx) => {
                            const sKey = `${m.id}-${s.documentId}-${idx}`;
                            const label = s.index ? `[Source ${s.index}] ${s.title}` : s.title;
                            return (
                              <button
                                key={sKey}
                                type="button"
                                onClick={() => setExpandedSourceKey((prev) => (prev === sKey ? null : sKey))}
                                title={s.excerpt || 'Click to view cited excerpt'}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                              >
                                <FileText className="w-3 h-3" aria-hidden="true" />
                                {label} ({Math.round(s.score * 100)}%)
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(m.id, m.content)}
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-700 px-1.5 py-0.5 rounded hover:bg-slate-200/60 transition-colors ml-auto"
                          aria-label="Copy response"
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                              <span className="text-emerald-600">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                    {m.role === 'assistant' &&
                      m.sources?.map((s, idx) => {
                        const sKey = `${m.id}-${s.documentId}-${idx}`;
                        if (expandedSourceKey !== sKey || !s.excerpt) return null;
                        return (
                          <div
                            key={`${sKey}-excerpt`}
                            className="mt-2 p-2.5 rounded-lg bg-white border border-emerald-200 text-xs text-slate-700"
                          >
                            <p className="font-semibold text-emerald-800 mb-0.5">
                              {s.index ? `[Source ${s.index}] ` : ''}
                              {s.title} {s.category ? `· ${s.category}` : ''} (chunk #{(s.chunkIndex ?? 0) + 1})
                            </p>
                            <p className="text-slate-600 italic">&ldquo;{s.excerpt}&rdquo;</p>
                          </div>
                        );
                      })}
                  </div>
                </div>
              ))
            )}
          </div>

          {chatError && (
            <div role="alert" className="mx-5 mb-2 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span>{chatError}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-4 border-t border-slate-100 flex items-center gap-2"
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask about leads, pipeline, follow-ups, or playbooks..."
              className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              aria-label="SalesMind AI prompt"
            />
            <Button type="submit" isLoading={chatMutation.isPending} disabled={prompt.trim().length < 2}>
              <Send className="w-4 h-4 mr-1.5" aria-hidden="true" />
              Send
            </Button>
          </form>
        </div>

        {/* Knowledge Base Column */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-600" aria-hidden="true" />
              Workspace Knowledge Base
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload playbooks, pricing notes, or FAQs for RAG retrieval (max 20 docs).
            </p>
          </div>

          <form onSubmit={handleIngestDoc} className="space-y-3">
            {docError && (
              <div role="alert" className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">
                {docError}
              </div>
            )}
            {docSuccess && (
              <div role="status" className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-700">
                {docSuccess}
              </div>
            )}

            <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 hover:border-indigo-400 text-xs font-medium text-slate-600 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Load .txt, .md, or .csv file
              <input type="file" accept=".txt,.md,.csv" onChange={handleFileUpload} className="hidden" />
            </label>

            <Input
              label="Document Title"
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="e.g. Q4 Enterprise Pricing Policy"
              required
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as any)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="GENERAL">General</option>
                  <option value="PLAYBOOK">Sales Playbook</option>
                  <option value="PRODUCT">Product Info</option>
                  <option value="FAQ">FAQ</option>
                  <option value="PRICING">Pricing</option>
                  <option value="POLICY">Internal Policy</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Visibility</label>
                <select
                  value={docAccessLevel}
                  onChange={(e) => setDocAccessLevel(e.target.value as any)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">All Team</option>
                  <option value="MANAGERS_ONLY">Managers &amp; Admins</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Content
              </label>
              <textarea
                rows={4}
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Paste playbook or policy text (min 20 characters)..."
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <Button
              type="submit"
              isLoading={ingestMutation.isPending}
              disabled={docTitle.trim().length < 2 || docContent.trim().length < 20}
              className="w-full"
            >
              Index Document
            </Button>
          </form>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
              Indexed Documents ({documents.length}/20)
            </h3>
            {docsLoading ? (
              <p className="text-xs text-slate-400">Loading documents...</p>
            ) : documents.length === 0 ? (
              <p className="text-xs text-slate-400">No documents indexed yet.</p>
            ) : (
              <ul className="space-y-2 max-h-60 overflow-y-auto">
                {documents.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-800 truncate">{d.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {d.fileType} · {d.category || 'GENERAL'} · {d.accessLevel === 'MANAGERS_ONLY' ? 'Managers Only' : 'All Team'} · {d._count?.chunks ?? 0} chunks
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDocToDelete({ id: d.id, title: d.title })}
                      disabled={deleteMutation.isPending}
                      aria-label={`Delete ${d.title}`}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(docToDelete)}
        onClose={() => setDocToDelete(null)}
        onConfirm={async () => {
          if (!docToDelete) return;
          await deleteMutation.mutateAsync(docToDelete.id);
          setDocToDelete(null);
        }}
        title="Delete Knowledge Base Document"
        description={`Are you sure you want to remove "${docToDelete?.title ?? ''}"? Its indexed chunks will no longer be available to SalesMind AI.`}
        confirmText="Delete Document"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
};
