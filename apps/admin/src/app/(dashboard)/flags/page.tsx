'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { useAdminLanguage } from '@/app/AdminLanguageProvider';

interface FeatureFlag {
  id: string;
  key: string;
  label: string;
  description: string | null;
  enabled: boolean;
  rollout_percent: number;
  updated_at: string | null;
}

const EMPTY_FLAG = {
  key: '',
  label: '',
  description: '',
  enabled: true,
  rollout_percent: 100,
};

export default function FlagsPage() {
  const { locale } = useAdminLanguage();
  const rtl = locale === 'ar';
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FLAG);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'flags'],
    queryFn: () => adminFetch<{ data: FeatureFlag[] }>('/api/admin/flags'),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin', 'flags'] });

  const mutation = useMutation({
    mutationFn: (payload: { id: string; rollout_percent: number; is_enabled?: boolean }) =>
      adminFetch('/api/admin/flags', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setError(null);
      void invalidate();
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Update failed'),
  });

  const createMutation = useMutation({
    mutationFn: () => adminFetch('/api/admin/flags', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => {
      setCreateOpen(false);
      setForm(EMPTY_FLAG);
      setError(null);
      void invalidate();
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Create failed'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminFetch(`/api/admin/flags?id=${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setError(null);
      void invalidate();
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Delete failed'),
  });

  return (
    <div>
      <PageHeader
        title={rtl ? 'مفاتيح الميزات' : 'Feature Flags'}
        description={rtl ? 'إطلاق الميزات تدريجياً عبر المنصة' : 'Roll out features gradually with percentage-based release'}
        actions={
          <Button onClick={() => { setError(null); setForm(EMPTY_FLAG); setCreateOpen(true); }}>
            <Plus className="me-1.5 h-4 w-4" />
            {rtl ? 'مفتاح جديد' : 'New Flag'}
          </Button>
        }
      />

      {error && <p className="mb-4 text-sm text-[#F87171]">{error}</p>}

      <Card>
        {isLoading || !data ? (
          <p className="text-sm text-[#64748B]">{rtl ? 'جاري التحميل…' : 'Loading flags…'}</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-[#64748B]">{rtl ? 'لا توجد مفاتيح ميزات.' : 'No feature flags.'}</p>
        ) : (
          <div className="space-y-3">
            {data.data.map((flag) => (
              <div
                key={flag.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#1E293B] bg-[#0B1526] p-4 sm:flex-nowrap"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-sm text-[#F1F5F9]">{flag.key}</p>
                    <Badge variant={flag.enabled ? 'success' : 'default'}>
                      {flag.enabled ? (rtl ? 'مفعّل' : 'enabled') : (rtl ? 'معطّل' : 'disabled')}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">{flag.label}</p>
                  {flag.description && <p className="mt-0.5 text-xs text-[#64748B]">{flag.description}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={flag.rollout_percent}
                      disabled={!flag.enabled}
                      onChange={(e) =>
                        mutation.mutate({ id: flag.id, rollout_percent: Number(e.target.value) })
                      }
                      className="w-28 accent-[#0E7A8B]"
                    />
                    <span className="w-10 text-xs tabular-nums text-[#94A3B8]">{flag.rollout_percent}%</span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      mutation.mutate({ id: flag.id, rollout_percent: flag.rollout_percent, is_enabled: !flag.enabled })
                    }
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${flag.enabled ? 'bg-[#0E7A8B]' : 'bg-[#334155]'}`}
                    aria-label={`Toggle ${flag.key}`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${flag.enabled ? 'start-[22px]' : 'start-0.5'}`}
                    />
                  </button>

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => deleteMutation.mutate(flag.id)}
                    aria-label={`Delete ${flag.key}`}
                  >
                    <Trash2 className="h-4 w-4 text-[#F87171]" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={rtl ? 'إنشاء مفتاح ميزة' : 'Create Feature Flag'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>{rtl ? 'إلغاء' : 'Cancel'}</Button>
            <Button
              loading={createMutation.isPending}
              disabled={!form.key.trim() || !form.label.trim()}
              onClick={() => createMutation.mutate()}
            >
              {rtl ? 'إنشاء' : 'Create Flag'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={rtl ? 'المعرّف (Key)' : 'Key'}>
            <Input
              value={form.key}
              onChange={(e) => setForm({ ...form, key: e.target.value.toLowerCase() })}
              placeholder="ai_triage_assistant"
            />
          </Field>
          <Field label={rtl ? 'الاسم الظاهر' : 'Label'}>
            <Input
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              placeholder="AI Triage Assistant"
            />
          </Field>
          <Field label={rtl ? 'الوصف' : 'Description'}>
            <Input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Optional rollout description"
            />
          </Field>
          <Field label={`${rtl ? 'نسبة الإطلاق' : 'Rollout %'} (${form.rollout_percent}%)`}>
            <input
              type="range"
              min={0}
              max={100}
              value={form.rollout_percent}
              onChange={(e) => setForm({ ...form, rollout_percent: Number(e.target.value) })}
              className="w-full accent-[#0E7A8B]"
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-[#CBD5E1]">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              className="h-4 w-4 accent-[#0E7A8B]"
            />
            {rtl ? 'مفعّل' : 'Enabled immediately'}
          </label>
        </div>
      </Modal>
    </div>
  );
}
