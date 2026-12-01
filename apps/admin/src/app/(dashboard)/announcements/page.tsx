'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { formatDate } from '@/lib/admin/metrics';

interface Announcement {
  id: string;
  title: string;
  title_ar: string;
  body: string;
  body_ar: string;
  severity: string;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
}

const EMPTY = {
  title: '',
  title_ar: '',
  body: '',
  body_ar: '',
  severity: 'info',
  is_active: true,
  starts_at: '',
  ends_at: '',
};

const SEVERITY_VARIANT: Record<string, 'primary' | 'warning' | 'danger'> = {
  info: 'primary',
  warning: 'warning',
  critical: 'danger',
};

export default function AnnouncementsPage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [modalOpen, setModalOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'announcements'],
    queryFn: () => adminFetch<{ data: Announcement[] }>('/api/admin/announcements'),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin', 'announcements'] });

  const saveMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      adminFetch('/api/admin/announcements', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setForm(EMPTY);
      setError(null);
      invalidate();
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Save failed'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminFetch(`/api/admin/announcements?id=${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Delete failed'),
  });

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setModalOpen(true);
  }

  function openEdit(announcement: Announcement) {
    setEditing(announcement);
    setForm({
      title: announcement.title,
      title_ar: announcement.title_ar,
      body: announcement.body,
      body_ar: announcement.body_ar,
      severity: announcement.severity,
      is_active: announcement.is_active,
      starts_at: announcement.starts_at ? announcement.starts_at.slice(0, 16) : '',
      ends_at: announcement.ends_at ? announcement.ends_at.slice(0, 16) : '',
    });
    setModalOpen(true);
  }

  function submit() {
    if (editing) saveMutation.mutate({ id: editing.id, ...form });
    else saveMutation.mutate(form);
  }

  return (
    <div>
      <PageHeader
        title="Announcements"
        description="Platform-wide notices shown in the web app (Arabic + English)"
        actions={
          <Button onClick={openCreate}>
            <Plus className="me-2 h-4 w-4" /> New announcement
          </Button>
        }
      />

      {error && <p className="mb-4 text-sm text-[#F87171]">{error}</p>}

      <Card>
        {isLoading || !data ? (
          <p className="text-sm text-[#64748B]">Loading announcements…</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-[#64748B]">No announcements.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-start text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                  <th className="pb-2 pe-4">Title</th>
                  <th className="pb-2 pe-4">Severity</th>
                  <th className="pb-2 pe-4">Status</th>
                  <th className="pb-2 pe-4">Window</th>
                  <th className="pb-2 text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((a) => (
                  <tr key={a.id} className="border-b border-[#1E293B]/50 last:border-0">
                    <td className="py-2.5 pe-4">
                      <p className="text-[#F1F5F9]">{a.title}</p>
                      <p className="text-xs text-[#64748B]">{a.title_ar}</p>
                    </td>
                    <td className="py-2.5 pe-4">
                      <Badge variant={SEVERITY_VARIANT[a.severity] ?? 'default'}>{a.severity}</Badge>
                    </td>
                    <td className="py-2.5 pe-4">
                      <Badge variant={a.is_active ? 'success' : 'default'}>
                        {a.is_active ? 'active' : 'inactive'}
                      </Badge>
                    </td>
                    <td className="py-2.5 pe-4 text-xs tabular-nums text-[#94A3B8]">
                      {formatDate(a.starts_at)} → {formatDate(a.ends_at)}
                    </td>
                    <td className="py-2.5 text-end">
                      <div className="inline-flex gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openEdit(a)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => deleteMutation.mutate(a.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-[#F87171]" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onOpenChange={(open) => { setModalOpen(open); if (!open) setEditing(null); }}
        title={editing ? `Edit ${editing.title}` : 'New announcement'}
        footer={
          <>
            <Button variant="secondary" onClick={() => { setModalOpen(false); setEditing(null); }}>Close</Button>
            <Button loading={saveMutation.isPending} onClick={submit}>Save</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Title (EN)">
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field label="Title (AR)">
            <Input value={form.title_ar} onChange={(e) => setForm({ ...form, title_ar: e.target.value })} dir="rtl" />
          </Field>
          <Field label="Body (EN)">
            <Textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </Field>
          <Field label="Body (AR)">
            <Textarea value={form.body_ar} onChange={(e) => setForm({ ...form, body_ar: e.target.value })} dir="rtl" />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Severity">
              <Select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </Select>
            </Field>
            <Field label="Starts at">
              <Input type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
            </Field>
            <Field label="Ends at">
              <Input type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-[#94A3B8]">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-4 w-4 accent-[#0E7A8B]"
            />
            Active
          </label>
        </div>
      </Modal>
    </div>
  );
}
