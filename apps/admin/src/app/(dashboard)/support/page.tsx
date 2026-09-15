'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { formatDate } from '@/lib/admin/metrics';

interface Ticket {
  id: string;
  clinic_id: string;
  subject: string;
  description: string;
  priority: string;
  status: string;
  created_at: string;
  updated_at: string;
  clinics: { name: string } | null;
}

const STATUS_VARIANT: Record<string, 'primary' | 'success' | 'warning' | 'danger' | 'default'> = {
  open: 'primary',
  pending: 'warning',
  resolved: 'success',
  closed: 'default',
};

export default function SupportPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [replyingTo, setReplyingTo] = useState<Ticket | null>(null);
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'support', status],
    queryFn: () => adminFetch<{ data: Ticket[]; total: number }>(`/api/admin/support?status=${status}`),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin', 'support'] });

  const statusMutation = useMutation({
    mutationFn: (payload: { ticketId: string; status: string }) =>
      adminFetch('/api/admin/support', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: invalidate,
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Update failed'),
  });

  const replyMutation = useMutation({
    mutationFn: (payload: { ticketId: string; message: string }) =>
      adminFetch('/api/admin/support', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setReplyingTo(null);
      setReply('');
      setError(null);
      invalidate();
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Reply failed'),
  });

  return (
    <div>
      <PageHeader title="Support" description="Ticket queue across all clinics" />

      {error && <p className="mb-4 text-sm text-[#F87171]">{error}</p>}

      <Card className="mb-4">
        <Field label="Filter by status">
          <div className="w-48">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All</option>
              <option value="open">Open</option>
              <option value="pending">Pending</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </Select>
          </div>
        </Field>
      </Card>

      <Card>
        {isLoading || !data ? (
          <p className="text-sm text-[#64748B]">Loading tickets…</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-[#64748B]">No tickets.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                <th className="pb-2 pr-4">Subject</th>
                <th className="pb-2 pr-4">Clinic</th>
                <th className="pb-2 pr-4">Priority</th>
                <th className="pb-2 pr-4">Status</th>
                <th className="pb-2 pr-4">Updated</th>
                <th className="pb-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((ticket) => (
                <tr key={ticket.id} className="border-b border-[#1E293B]/50 last:border-0">
                  <td className="py-2.5 pr-4">
                    <p className="text-[#F1F5F9]">{ticket.subject}</p>
                    <p className="line-clamp-1 max-w-md text-xs text-[#64748B]">{ticket.description}</p>
                  </td>
                  <td className="py-2.5 pr-4 text-[#E2E8F0]">{ticket.clinics?.name ?? '—'}</td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={ticket.priority === 'urgent' ? 'danger' : ticket.priority === 'high' ? 'warning' : 'default'}>
                      {ticket.priority}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={STATUS_VARIANT[ticket.status] ?? 'default'}>{ticket.status}</Badge>
                  </td>
                  <td className="py-2.5 pr-4 text-xs text-[#64748B]">{formatDate(ticket.updated_at)}</td>
                  <td className="py-2.5">
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => { setReplyingTo(ticket); setReply(''); }}>
                        Reply
                      </Button>
                      {ticket.status !== 'resolved' && (
                        <Button size="sm" variant="outline" onClick={() => statusMutation.mutate({ ticketId: ticket.id, status: 'resolved' })}>
                          Resolve
                        </Button>
                      )}
                      {ticket.status === 'resolved' && (
                        <Button size="sm" variant="ghost" onClick={() => statusMutation.mutate({ ticketId: ticket.id, status: 'closed' })}>
                          Close
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Modal
        open={replyingTo !== null}
        onOpenChange={() => setReplyingTo(null)}
        title={replyingTo?.subject ?? 'Reply'}
        description={`Replying as platform staff — ${replyingTo?.clinics?.name ?? ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReplyingTo(null)}>Close</Button>
            <Button
              loading={replyMutation.isPending}
              disabled={reply.trim().length === 0}
              onClick={() => replyingTo && replyMutation.mutate({ ticketId: replyingTo.id, message: reply })}
            >
              Send reply
            </Button>
          </>
        }
      >
        <Field label="Message">
          <Textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Type your reply…" />
        </Field>
      </Modal>
    </div>
  );
}
