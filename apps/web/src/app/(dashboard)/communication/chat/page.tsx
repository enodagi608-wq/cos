'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useAuth } from '@/providers/AuthProvider';
import { createClient } from '@/lib/supabase/client';
import { useRealtimeTable, emitLocalRealtimeEvent } from '@/lib/realtime/useRealtimeChannel';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Toast } from '@/components/ui/Toast';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  Send,
  MessageSquareText,
  Search,
  UserRound,
  Plus,
  Paperclip,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  ExternalLink,
} from 'lucide-react';

interface Conversation {
  id: string;
  status: string;
  created_at: string;
  patients: { id: string; name: string; phone: string | null } | null;
  last_message: Array<{ created_at: string; content: string }> | null;
}

interface Message {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  patient_sender_id: string | null;
  content: string;
  message_type: string;
  attachment_url?: string | null;
  is_read: boolean;
  created_at: string;
}

interface PatientOption {
  id: string;
  name: string;
  phone: string | null;
}

export default function ChatPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { profile } = useAuth();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [statusFilter, setStatusFilter] = useState<'active' | 'closed' | 'all'>('active');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [creatingChat, setCreatingChat] = useState(false);

  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({
    open: false,
    title: '',
  });
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const presenceChannelRef = useRef<ReturnType<ReturnType<typeof createClient>['channel']> | null>(null);

  const loadConversations = useCallback(async () => {
    if (!profile?.clinic_id) {
      setLoading(false);
      return;
    }
    try {
      const qs = statusFilter === 'all' ? 'page_size=50' : `status=${statusFilter}&page_size=50`;
      const res = await fetch(`/api/communication/conversations?${qs}`, { cache: 'no-store' });
      const data = (await res.json()) as { data?: Conversation[] };
      setConversations(data.data ?? []);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [profile?.clinic_id, statusFilter, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadConversations();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadConversations]);

  const openConversation = useCallback(
    async (id: string) => {
      setActiveId(id);
      try {
        const [messagesRes] = await Promise.all([
          fetch(`/api/communication/conversations/${id}/messages?page_size=100`, { cache: 'no-store' }),
          fetch(`/api/communication/conversations/${id}/read`, { method: 'PUT' }),
        ]);
        const data = (await messagesRes.json()) as { data?: Message[] };
        setMessages((data.data ?? []).slice().reverse());
      } catch {
        setToast({ open: true, title: t('common.error'), variant: 'error' });
      }
    },
    [t],
  );

  useRealtimeTable({
    table: 'conversations',
    filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
    enabled: Boolean(profile?.clinic_id),
    debounceMs: 600,
    onChange: () => void loadConversations(),
  });

  useRealtimeTable<Message>({
    table: 'messages',
    filter: activeId ? `conversation_id=eq.${activeId}` : undefined,
    enabled: Boolean(activeId),
    debounceMs: 0,
    onChange: ({ eventType, new: newMsg }) => {
      if (eventType === 'INSERT' && newMsg) {
        setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));
        setConversations((prev) =>
          prev.map((c) =>
            c.id === newMsg.conversation_id
              ? { ...c, last_message: [{ created_at: newMsg.created_at, content: newMsg.content }] }
              : c,
          ),
        );
      } else if (eventType === 'UPDATE' && newMsg) {
        setMessages((prev) => prev.map((m) => (m.id === newMsg.id ? { ...m, ...newMsg } : m)));
      }
    },
  });

  useEffect(() => {
    if (!activeId) return;
    const supabase = createClient();
    const channel = supabase.channel(`typing:${activeId}`, {
      config: { presence: { key: profile?.id ?? 'staff' } },
    });
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState() as Record<string, Array<{ typing?: boolean; actor?: string }>>;
        const someoneTyping = Object.entries(state).some(
          ([key, entries]) => key !== (profile?.id ?? 'staff') && entries.some((e) => e.typing),
        );
        setPeerTyping(someoneTyping);
      })
      .subscribe();
    presenceChannelRef.current = channel;
    return () => {
      presenceChannelRef.current = null;
      setPeerTyping(false);
      void supabase.removeChannel(channel);
    };
  }, [activeId, profile?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const broadcastTyping = (typing: boolean) => {
    void presenceChannelRef.current?.track({ typing, actor: 'staff' });
  };

  const sendMessage = async (attachmentUrl?: string, fallbackLabel?: string) => {
    if (!activeId || sending) return;
    const text = draft.trim() || fallbackLabel || '';
    if (!text) return;

    setSending(true);
    broadcastTyping(false);
    try {
      const res = await fetch(`/api/communication/conversations/${activeId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: text,
          message_type: attachmentUrl ? 'file' : 'text',
          ...(attachmentUrl ? { attachment_url: attachmentUrl } : {}),
        }),
      });
      const data = (await res.json()) as Message & { message?: string };
      if (!res.ok) {
        setToast({ open: true, title: data.message ?? t('common.error'), variant: 'error' });
        return;
      }
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));
      if (!attachmentUrl) setDraft('');
      emitLocalRealtimeEvent('conversations', { id: activeId });
      void loadConversations();
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const activeConv = conversations.find((c) => c.id === activeId);
    if (!file || !activeConv?.patients?.id || !profile?.clinic_id) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('bucket', 'patient-documents');
      formData.append('clinic_id', profile.clinic_id);
      formData.append('entity_id', activeConv.patients.id);

      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      const json = (await res.json()) as { url?: string; message?: string };
      if (!res.ok || !json.url) {
        setToast({ open: true, title: json.message ?? t('common.error'), variant: 'error' });
        return;
      }
      await sendMessage(json.url, file.name);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const openNewChatModal = async () => {
    setNewChatOpen(true);
    if (patients.length === 0) {
      const res = await fetch('/api/patients?page_size=100').then((r) => r.json()).catch(() => ({ data: [] }));
      setPatients(Array.isArray(res.data) ? res.data : []);
    }
  };

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId) return;
    setCreatingChat(true);
    try {
      const res = await fetch('/api/communication/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patient_id: selectedPatientId }),
      });
      const conv = (await res.json()) as { id?: string; message?: string };
      if (!res.ok || !conv.id) {
        setToast({ open: true, title: conv.message ?? t('common.error'), variant: 'error' });
        return;
      }
      setNewChatOpen(false);
      setSelectedPatientId('');
      setStatusFilter('active');
      await loadConversations();
      await openConversation(conv.id);
    } finally {
      setCreatingChat(false);
    }
  };

  const toggleConversationStatus = async (conv: Conversation) => {
    const nextStatus = conv.status === 'active' ? 'closed' : 'active';
    const res = await fetch(`/api/communication/conversations/${conv.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setConversations((prev) => prev.map((c) => (c.id === conv.id ? { ...c, status: nextStatus } : c)));
      void loadConversations();
    } else {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    }
  };

  const visible = conversations.filter(
    (c) =>
      !search ||
      (c.patients?.name ?? '').toLowerCase().includes(search.toLowerCase()) ||
      (c.patients?.phone ?? '').includes(search),
  );

  const active = conversations.find((c) => c.id === activeId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('communication.chat.title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('communication.chat.subtitle')}</p>
        </div>
        <Button type="button" size="sm" onClick={() => void openNewChatModal()}>
          <Plus className="me-1.5 h-4 w-4" />
          {t('communication.chat.newConversation')}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3" style={{ minHeight: '560px' }}>
        {/* Conversations Pane */}
        <Card className={`flex flex-col lg:col-span-1 ${activeId ? 'hidden lg:flex' : 'flex'}`}>
          <div className="mb-3 flex gap-1.5">
            {(['active', 'closed', 'all'] as const).map((st) => (
              <Button
                key={st}
                type="button"
                size="sm"
                variant={statusFilter === st ? 'primary' : 'secondary'}
                onClick={() => setStatusFilter(st)}
                className="flex-1"
              >
                {st === 'all'
                  ? t('common.all')
                  : st === 'active'
                    ? t('communication.chat.activeBadge')
                    : t('communication.chat.closedBadge')}
              </Button>
            ))}
          </div>

          <div className="relative mb-3">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('communication.chat.search')}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white ps-10 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto">
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
                ))}
              </div>
            ) : visible.length === 0 ? (
              <EmptyState
                title={t('communication.chat.noConversations')}
                description={t('communication.chat.noConversationsDesc')}
                action={{
                  label: t('communication.chat.newConversation'),
                  onClick: () => void openNewChatModal(),
                  icon: <Plus className="h-4 w-4" />,
                }}
              />
            ) : (
              visible.map((conv) => {
                const lastMsg = conv.last_message?.[0];
                const isActive = conv.id === activeId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => void openConversation(conv.id)}
                    className={`w-full rounded-xl border p-3 text-start transition-colors ${
                      isActive
                        ? 'border-[#0E7A8B] bg-[#0E7A8B]/5 dark:bg-[#0E7A8B]/15'
                        : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0E7A8B]/10 text-[#0E7A8B] dark:text-[#3FA7B6]">
                        <UserRound className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                            {conv.patients?.name ?? t('common.unknown')}
                          </p>
                          {lastMsg && (
                            <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                              {new Date(lastMsg.created_at).toLocaleTimeString(locale, {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </div>
                        {lastMsg && (
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{lastMsg.content}</p>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Active Thread */}
        <Card className={`flex flex-col lg:col-span-2 ${activeId ? 'flex' : 'hidden lg:flex'}`}>
          {!active ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
              <MessageSquareText className="h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="text-sm text-slate-500 dark:text-slate-400">{t('communication.chat.selectConversation')}</p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="lg:hidden"
                    onClick={() => setActiveId(null)}
                    aria-label={t('communication.chat.backToList')}
                  >
                    <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                  </Button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-semibold text-slate-900 dark:text-white">
                        {active.patients?.name ?? t('common.unknown')}
                      </p>
                      <Badge variant={active.status === 'active' ? 'success' : 'default'} size="sm">
                        {active.status === 'active'
                          ? t('communication.chat.activeBadge')
                          : t('communication.chat.closedBadge')}
                      </Badge>
                    </div>
                    <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {peerTyping ? t('communication.chat.typing') : active.patients?.phone ?? ''}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void toggleConversationStatus(active)}
                >
                  {active.status === 'active' ? (
                    <>
                      <XCircle className="me-1.5 h-3.5 w-3.5" />
                      {t('communication.chat.closeChat')}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="me-1.5 h-3.5 w-3.5" />
                      {t('communication.chat.reopenChat')}
                    </>
                  )}
                </Button>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto py-2">
                {messages.map((msg) => {
                  const fromPatient = msg.patient_sender_id != null;
                  return (
                    <div key={msg.id} className={`flex ${fromPatient ? 'justify-start' : 'justify-end'}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                          fromPatient
                            ? 'rounded-es-sm bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                            : 'rounded-ee-sm bg-[#0E7A8B] text-white'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        {msg.attachment_url && (
                          <a
                            href={msg.attachment_url}
                            download
                            className={`mt-1.5 inline-flex items-center gap-1 text-xs underline ${
                              fromPatient ? 'text-[#0E7A8B] dark:text-[#3FA7B6]' : 'text-white/90'
                            }`}
                          >
                            <ExternalLink className="h-3 w-3" />
                            Attachment
                          </a>
                        )}
                        <p className={`mt-1 text-[10px] tabular-nums ${fromPatient ? 'text-slate-400' : 'text-white/75'}`}>
                          {new Date(msg.created_at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
                          {!fromPatient && msg.is_read && ' ✓'}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => void handleFileUpload(e)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={uploading || active.status !== 'active'}
                  onClick={() => fileInputRef.current?.click()}
                  title={uploading ? t('communication.chat.uploading') : t('communication.chat.attachFile')}
                  aria-label={t('communication.chat.attachFile')}
                >
                  <Paperclip className="h-4 w-4" />
                </Button>
                <input
                  value={draft}
                  disabled={active.status !== 'active'}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    broadcastTyping(e.target.value.trim().length > 0);
                  }}
                  onBlur={() => broadcastTyping(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  placeholder={t('communication.chat.typeMessage')}
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                />
                <Button
                  type="button"
                  onClick={() => void sendMessage()}
                  loading={sending || uploading}
                  disabled={!draft.trim() || active.status !== 'active'}
                >
                  <Send className="me-1.5 h-4 w-4" />
                  {t('communication.chat.send')}
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>

      <Modal open={newChatOpen} onOpenChange={setNewChatOpen} title={t('communication.chat.newConversation')}>
        <form onSubmit={handleCreateConversation} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {t('communication.notifications.patient')}
            </label>
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              required
              className="form-input h-10 w-full text-sm"
            >
              <option value="">{t('communication.chat.selectPatient')}</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.phone ? `(${p.phone})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setNewChatOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={creatingChat}>
              {t('communication.chat.startChat')}
            </Button>
          </div>
        </form>
      </Modal>

      <Toast
        open={toast.open}
        title={toast.title}
        variant={toast.variant}
        onOpenChange={() => setToast({ open: false, title: '' })}
      />
    </div>
  );
}
