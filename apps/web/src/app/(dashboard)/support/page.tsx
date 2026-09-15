'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Toast } from '@/components/ui/Toast';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { LifeBuoy, Plus, Send } from 'lucide-react';

interface Ticket {
  id: string;
  subject: string;
  description: string;
  status: 'open' | 'pending' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  created_at: string;
  updated_at: string;
}

interface TicketMessage {
  id: string;
  ticket_id: string;
  sender_type: 'clinic' | 'support';
  body: string;
  created_at: string;
}

const STATUS_VARIANT: Record<string, 'default' | 'primary' | 'success' | 'warning' | 'danger'> = {
  open: 'primary',
  pending: 'warning',
  resolved: 'success',
  closed: 'default',
};

const PRIORITY_VARIANT: Record<string, 'default' | 'warning' | 'danger'> = {
  low: 'default',
  medium: 'warning',
  high: 'danger',
  urgent: 'danger',
};

export default function SupportPage() {
  const t = useTranslations();

  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const [createOpen, setCreateOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [submitting, setSubmitting] = useState(false);

  const [detail, setDetail] = useState<{ ticket: Ticket; messages: TicketMessage[] } | null>(null);
  const [reply, setReply] = useState('');
  const [replying, setReplying] = useState(false);

  const loadTickets = () => {
    fetch('/api/support/tickets')
      .then((res) => res.json())
      .then((json) => {
        if (Array.isArray(json.data)) setTickets(json.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const createTicket = async () => {
    setSubmitting(true);
    try {
      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, description, priority }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('support.errors.createFailed'), variant: 'error' });
        return;
      }
      setToast({ open: true, title: t('support.created'), variant: 'success' });
      setCreateOpen(false);
      setSubject('');
      setDescription('');
      setPriority('medium');
      loadTickets();
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (ticket: Ticket) => {
    const res = await fetch(`/api/support/tickets/${ticket.id}`);
    const json = await res.json();
    if (json.data) {
      setDetail({ ticket: json.data, messages: json.messages ?? [] });
    }
  };

  const sendReply = async () => {
    if (!detail || !reply.trim()) return;
    setReplying(true);
    try {
      const res = await fetch(`/api/support/tickets/${detail.ticket.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: reply }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('support.errors.replyFailed'), variant: 'error' });
        return;
      }
      setReply('');
      await openDetail(detail.ticket);
    } finally {
      setReplying(false);
    }
  };

  if (loading) return <CardSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">{t('support.title')}</h1>
          <p className="text-sm text-[#64748B]">{t('support.subtitle')}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1 h-4 w-4" />
          {t('support.newTicket')}
        </Button>
      </div>

      {detail ? (
        <Card title={detail.ticket.subject}>
          <div className="mb-4 flex items-center gap-2">
            <Badge variant={STATUS_VARIANT[detail.ticket.status] ?? 'default'}>{t(`support.status.${detail.ticket.status}`)}</Badge>
            <Badge variant={PRIORITY_VARIANT[detail.ticket.priority] ?? 'default'}>{t(`support.priority_.${detail.ticket.priority}`)}</Badge>
            <span className="text-xs text-[#94A3B8]">{detail.ticket.created_at.slice(0, 16).replace('T', ' ')}</span>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <p className="mb-1 text-xs font-medium text-[#64748B]">{t('support.you')}</p>
              <p className="text-sm text-[#0F172A]">{detail.ticket.description}</p>
            </div>
            {detail.messages.map((msg) => (
              <div key={msg.id} className={`rounded-xl border p-4 ${msg.sender_type === 'support' ? 'border-[#2563EB]/30 bg-[#2563EB]/5' : 'border-[#E2E8F0] bg-white'}`}>
                <p className="mb-1 text-xs font-medium text-[#64748B]">
                  {msg.sender_type === 'support' ? t('support.supportTeam') : t('support.you')}
                  <span className="ml-2 text-[#94A3B8]">{msg.created_at.slice(0, 16).replace('T', ' ')}</span>
                </p>
                <p className="text-sm text-[#0F172A]">{msg.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex gap-2 border-t border-[#E2E8F0] pt-4">
            <textarea
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder={t('support.replyPlaceholder')}
              className="min-h-24 flex-1 rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A]"
            />
            <Button loading={replying} onClick={sendReply} disabled={!reply.trim()}>
              <Send className="mr-1 h-4 w-4" />
              {t('support.sendReply')}
            </Button>
          </div>

          <div className="mt-4">
            <Button variant="ghost" onClick={() => setDetail(null)}>{t('support.back')}</Button>
          </div>
        </Card>
      ) : (
        <Card title={t('support.messages')}>
          {tickets.length === 0 ? (
            <div className="py-8 text-center">
              <LifeBuoy className="mx-auto mb-3 h-10 w-10 text-[#CBD5E1]" />
              <p className="text-sm font-medium text-[#0F172A]">{t('support.empty')}</p>
              <p className="text-sm text-[#64748B]">{t('support.emptyDesc')}</p>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {tickets.map((ticket) => (
                <button
                  key={ticket.id}
                  onClick={() => openDetail(ticket)}
                  className="flex w-full items-center justify-between gap-4 py-3 text-left hover:bg-[#F8FAFC]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#0F172A]">{ticket.subject}</p>
                    <p className="truncate text-sm text-[#64748B]">{ticket.description}</p>
                    <p className="mt-0.5 text-xs text-[#94A3B8]">{ticket.updated_at.slice(0, 16).replace('T', ' ')}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Badge variant={PRIORITY_VARIANT[ticket.priority] ?? 'default'}>{t(`support.priority_.${ticket.priority}`)}</Badge>
                    <Badge variant={STATUS_VARIANT[ticket.status] ?? 'default'}>{t(`support.status.${ticket.status}`)}</Badge>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      )}

      <Modal open={createOpen} onOpenChange={setCreateOpen} title={t('support.newTitle')}>
        <div className="space-y-4">
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={t('support.subjectPlaceholder')}
            className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A]"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('support.descriptionPlaceholder')}
            className="min-h-28 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A]"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high' | 'urgent')}
            className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A]"
          >
            {(['low', 'medium', 'high', 'urgent'] as const).map((p) => (
              <option key={p} value={p}>{t(`support.priority_.${p}`)}</option>
            ))}
          </select>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>{t('common.cancel')}</Button>
            <Button loading={submitting} onClick={createTicket} disabled={!subject.trim() || description.trim().length < 10}>
              {t('support.submit')}
            </Button>
          </div>
        </div>
      </Modal>

      <Toast
        open={toast.open}
        title={toast.title}
        variant={toast.variant}
        onOpenChange={(open) => setToast((prev) => ({ ...prev, open }))}
      />
    </div>
  );
}
