'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/providers/AuthProvider';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Toast } from '@/components/ui/Toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { Send, MessageSquareText, Search, UserRound } from 'lucide-react';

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
  is_read: boolean;
  created_at: string;
}

export default function ChatPage() {
  const t = useTranslations();
  const { profile } = useAuth();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(async () => {
    if (!profile?.clinic_id) return;
    try {
      const res = await fetch('/api/communication/conversations?status=active&page_size=50');
      const data = (await res.json()) as { data: Conversation[] };
      setConversations(data.data ?? []);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [profile, t]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const openConversation = useCallback(
    async (id: string) => {
      setActiveId(id);
      try {
        const [messagesRes] = await Promise.all([
          fetch(`/api/communication/conversations/${id}/messages?page_size=100`),
          fetch(`/api/communication/conversations/${id}/read`, { method: 'PUT' }),
        ]);
        const data = (await messagesRes.json()) as { data: Message[] };
        setMessages((data.data ?? []).reverse());
      } catch {
        setToast({ open: true, title: t('common.error'), variant: 'error' });
      }
    },
    [t],
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async () => {
    if (!activeId || !draft.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/communication/conversations/${activeId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: draft.trim(), message_type: 'text' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: data.message ?? t('common.error'), variant: 'error' });
        return;
      }
      setMessages((prev) => [...prev, data]);
      setDraft('');
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  const visible = conversations.filter(
    (c) => !search || (c.patients?.name ?? '').toLowerCase().includes(search.toLowerCase()) || (c.patients?.phone ?? '').includes(search),
  );

  const active = conversations.find((c) => c.id === activeId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">{t('communication.chat.title')}</h1>
        <p className="mt-1 text-sm text-[#64748B]">{t('communication.chat.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3" style={{ minHeight: '560px' }}>
        <Card className="flex flex-col lg:col-span-1" >
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('communication.chat.search')}
              className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto">
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-[#E2E8F0]" />
                ))}
              </div>
            ) : visible.length === 0 ? (
              <EmptyState title={t('communication.chat.noConversations')} description={t('communication.chat.noConversationsDesc')} />
            ) : (
              visible.map((conv) => {
                const lastMsg = conv.last_message?.[0];
                const isActive = conv.id === activeId;
                return (
                  <button
                    key={conv.id}
                    onClick={() => openConversation(conv.id)}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${
                      isActive ? 'border-[#2563EB] bg-[#2563EB]/5' : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2563EB]/10 text-[#2563EB]">
                        <UserRound className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[#0F172A]">{conv.patients?.name ?? t('common.unknown')}</p>
                        {lastMsg && <p className="truncate text-xs text-[#94A3B8]">{lastMsg.content}</p>}
                      </div>
                      {lastMsg && (
                        <span className="text-[10px] text-[#94A3B8]">
                          {new Date(lastMsg.created_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        <Card className="flex flex-col lg:col-span-2" >
          {!active ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
              <MessageSquareText className="h-10 w-10 text-[#CBD5E1]" />
              <p className="text-sm text-[#64748B]">{t('communication.chat.selectConversation')}</p>
            </div>
          ) : (
            <>
              <div className="mb-3 border-b border-[#F1F5F9] pb-3">
                <p className="font-semibold text-[#0F172A]">{active.patients?.name ?? t('common.unknown')}</p>
                <p className="text-xs text-[#64748B]">{active.patients?.phone ?? ''}</p>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto py-2">
                {messages.map((msg) => {
                  const fromPatient = msg.patient_sender_id != null;
                  return (
                    <div key={msg.id} className={`flex ${fromPatient ? 'justify-start' : 'justify-end'}`}>
                      <div
                        className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm ${
                          fromPatient ? 'rounded-bl-sm bg-[#F1F5F9] text-[#0F172A]' : 'rounded-br-sm bg-[#2563EB] text-white'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        <p className={`mt-1 text-[10px] ${fromPatient ? 'text-[#94A3B8]' : 'text-[#BFDBFE]'}`}>
                          {new Date(msg.created_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                          {!fromPatient && msg.is_read && ' ✓'}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <div className="mt-3 flex gap-2 border-t border-[#F1F5F9] pt-3">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={t('communication.chat.typeMessage')}
                  className="h-10 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                <Button onClick={sendMessage} loading={sending} disabled={!draft.trim()}>
                  <Send className="mr-1 h-4 w-4" />
                  {t('communication.chat.send')}
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>

      <Toast open={toast.open} title={toast.title} variant={toast.variant} onOpenChange={() => setToast({ open: false, title: '' })} />
    </div>
  );
}
