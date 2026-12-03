import React, { useEffect, useState } from 'react';
import { Mail, Sparkles, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { useApproveAndSendFollowUp, useGenerateFollowUpDraft } from '../../hooks/useSalesMindAI';
import { getErrorMessage } from '../../lib/errors';

export interface FollowUpTarget {
  targetType: 'LEAD' | 'DEAL';
  targetId: string;
  label: string;
}

interface FollowUpDraftModalProps {
  target: FollowUpTarget | null;
  onClose: () => void;
}

const PURPOSE_OPTIONS = [
  { value: 'FIRST_CONTACT', label: 'First Contact' },
  { value: 'POST_MEETING', label: 'Post-Meeting Follow-up' },
  { value: 'PROPOSAL_FOLLOWUP', label: 'Proposal Follow-up' },
  { value: 'RE_ENGAGEMENT', label: 'Re-engagement' },
];

const TONE_OPTIONS = [
  { value: 'PROFESSIONAL', label: 'Professional' },
  { value: 'FRIENDLY', label: 'Friendly' },
  { value: 'CONCISE', label: 'Concise' },
];

export const FollowUpDraftModal: React.FC<FollowUpDraftModalProps> = ({ target, onClose }) => {
  const draftMutation = useGenerateFollowUpDraft();
  const sendMutation = useApproveAndSendFollowUp();

  const [purpose, setPurpose] = useState<'FIRST_CONTACT' | 'POST_MEETING' | 'PROPOSAL_FOLLOWUP' | 'RE_ENGAGEMENT'>('FIRST_CONTACT');
  const [tone, setTone] = useState<'PROFESSIONAL' | 'FRIENDLY' | 'CONCISE'>('PROFESSIONAL');
  const [customInstructions, setCustomInstructions] = useState('');
  const [includeDocs, setIncludeDocs] = useState(false);

  const [toEmail, setToEmail] = useState('');
  const [toName, setToName] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [hasDraft, setHasDraft] = useState(false);
  const [approved, setApproved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setHasDraft(false);
      setApproved(false);
      setSubject('');
      setBodyText('');
      setToEmail('');
      setToName('');
      setCustomInstructions('');
      setError(null);
      setSentMessage(null);
    }
  }, [target]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setError(null);
    setSentMessage(null);
    setApproved(false);

    try {
      const res = await draftMutation.mutateAsync({
        targetType: target.targetType,
        targetId: target.targetId,
        purpose,
        tone,
        customInstructions: customInstructions.trim() || undefined,
        includeDocs,
      });
      setToEmail(res.toEmail);
      setToName(res.toName);
      setSubject(res.subject);
      setBodyText(res.bodyText);
      setHasDraft(true);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to generate follow-up draft.'));
    }
  };

  const handleApproveAndSend = async () => {
    if (!target || !approved) return;
    setError(null);

    try {
      const res = await sendMutation.mutateAsync({
        targetType: target.targetType,
        targetId: target.targetId,
        toEmail,
        toName,
        subject: subject.trim(),
        bodyText: bodyText.trim(),
        approved: true,
      });
      setSentMessage(
        res.sent
          ? `Approved email sent to ${toEmail} via Brevo and logged to Activities.`
          : `Approved email logged to Activities for ${toEmail}.`
      );
      setApproved(false);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to send approved email.'));
    }
  };

  return (
    <Modal
      isOpen={Boolean(target)}
      onClose={onClose}
      title={`AI Follow-up Draft: ${target?.label || ''}`}
    >
      <div className="space-y-4">
        {error && (
          <div role="alert" className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {sentMessage && (
          <div role="status" className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            <span>{sentMessage}</span>
          </div>
        )}

        <form onSubmit={handleGenerate} className="space-y-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Follow-up Purpose"
              options={PURPOSE_OPTIONS}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as any)}
            />
            <Select
              label="Tone"
              options={TONE_OPTIONS}
              value={tone}
              onChange={(e) => setTone(e.target.value as any)}
            />
          </div>

          <Input
            label="Optional Guidance"
            placeholder="e.g. Mention 14-day pilot timeline or Q4 pricing..."
            value={customInstructions}
            onChange={(e) => setCustomInstructions(e.target.value)}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDocs}
                onChange={(e) => setIncludeDocs(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Include Knowledge Base context
            </label>
            <Button type="submit" size="sm" isLoading={draftMutation.isPending}>
              <Sparkles className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
              {hasDraft ? 'Regenerate Draft' : 'Generate Draft'}
            </Button>
          </div>
        </form>

        {hasDraft && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Mail className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                Recipient: <strong className="text-slate-900">{toName}</strong> ({toEmail})
              </span>
              <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                Manual approval required
              </span>
            </div>

            <Input
              label="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />

            <Textarea
              label="Email Body (Editable)"
              rows={6}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
            />

            <label className="flex items-start gap-2 p-2.5 rounded-lg bg-indigo-50/70 border border-indigo-200 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={approved}
                onChange={(e) => setApproved(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                I have reviewed and edited this draft and explicitly approve sending it to <strong>{toEmail}</strong> via Brevo.
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Close
              </Button>
              <Button
                type="button"
                onClick={handleApproveAndSend}
                disabled={!approved || subject.trim().length < 2 || bodyText.trim().length < 10}
                isLoading={sendMutation.isPending}
              >
                <Send className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                Approve &amp; Send
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
