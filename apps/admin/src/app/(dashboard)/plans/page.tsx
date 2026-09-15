'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { formatCurrency } from '@/lib/admin/metrics';

interface Plan {
  id: string;
  name: string;
  code: string;
  description: string | null;
  price_monthly: number;
  price_yearly: number | null;
  max_doctors: number | null;
  max_receptionists: number | null;
  max_patients: number | null;
  max_services: number | null;
  max_branches: number | null;
  max_storage_mb: number | null;
  monthly_whatsapp: number | null;
  monthly_sms: number | null;
  monthly_emails: number | null;
  monthly_ai_credits: number | null;
  api_access: boolean;
  priority_support: boolean;
  is_active: boolean;
  is_public: boolean;
  sort_order: number;
}

interface PlanForm extends Record<string, unknown> {
  name: string;
  code: string;
  price_monthly: number;
  max_doctors: number | null;
  max_patients: number | null;
  max_services: number | null;
  max_storage_mb: number | null;
  monthly_whatsapp: number | null;
  monthly_sms: number | null;
  monthly_emails: number | null;
  monthly_ai_credits: number | null;
  api_access: boolean;
  priority_support: boolean;
  is_active: boolean;
  is_public: boolean;
  sort_order: number;
}

const EMPTY_FORM: PlanForm = {
  name: '',
  code: '',
  price_monthly: 0,
  max_doctors: null,
  max_patients: null,
  max_services: null,
  max_storage_mb: null,
  monthly_whatsapp: null,
  monthly_sms: null,
  monthly_emails: null,
  monthly_ai_credits: null,
  api_access: false,
  priority_support: false,
  is_active: true,
  is_public: true,
  sort_order: 0,
};

function num(value: string): number | null {
  const n = Number(value);
  return value === '' || Number.isNaN(n) ? null : n;
}

export default function PlansPage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [form, setForm] = useState<PlanForm>(EMPTY_FORM);
  const [deleting, setDeleting] = useState<Plan | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'plans'],
    queryFn: () => adminFetch<{ data: Plan[] }>('/api/admin/plans?include_inactive=1'),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'plans'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'subscriptions'] });
  };

  const saveMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      adminFetch('/api/admin/plans', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setEditing(null);
      setForm(EMPTY_FORM);
      setError(null);
      invalidate();
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Save failed'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminFetch(`/api/admin/plans?id=${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setDeleting(null);
      setError(null);
      invalidate();
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Delete failed'),
  });

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError(null);
  }

  function openEdit(plan: Plan) {
    setEditing(plan);
    setForm({
      name: plan.name,
      code: plan.code,
      price_monthly: plan.price_monthly,
      max_doctors: plan.max_doctors,
      max_patients: plan.max_patients,
      max_services: plan.max_services,
      max_storage_mb: plan.max_storage_mb,
      monthly_whatsapp: plan.monthly_whatsapp,
      monthly_sms: plan.monthly_sms,
      monthly_emails: plan.monthly_emails,
      monthly_ai_credits: plan.monthly_ai_credits,
      api_access: plan.api_access,
      priority_support: plan.priority_support,
      is_active: plan.is_active,
      is_public: plan.is_public,
      sort_order: plan.sort_order,
    });
    setError(null);
  }

  function submit() {
    if (editing) {
      saveMutation.mutate({ id: editing.id, ...form });
    } else {
      saveMutation.mutate(form);
    }
  }

  return (
    <div>
      <PageHeader
        title="Plans"
        description="Plan catalog, pricing and quota limits"
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" /> New plan
          </Button>
        }
      />

      {error && <p className="mb-4 text-sm text-[#F87171]">{error}</p>}

      <Card>
        {isLoading || !data ? (
          <p className="text-sm text-[#64748B]">Loading plans…</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                <th className="pb-2 pr-4">Plan</th>
                <th className="pb-2 pr-4">Price</th>
                <th className="pb-2 pr-4">Limits</th>
                <th className="pb-2 pr-4">Status</th>
                <th className="pb-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((plan) => (
                <tr key={plan.id} className="border-b border-[#1E293B]/50 last:border-0">
                  <td className="py-2.5 pr-4">
                    <p className="text-[#F1F5F9]">{plan.name}</p>
                    <p className="font-mono text-xs text-[#64748B]">{plan.code}</p>
                  </td>
                  <td className="py-2.5 pr-4">
                    <p className="text-[#E2E8F0]">{formatCurrency(plan.price_monthly)}/mo</p>
                    <p className="text-xs text-[#64748B]">
                      {plan.price_yearly ? formatCurrency(plan.price_yearly) + '/yr' : '—'}
                    </p>
                  </td>
                  <td className="py-2.5 pr-4 text-xs text-[#94A3B8]">
                    {plan.max_doctors ?? '∞'} doctors · {plan.max_patients ?? '∞'} patients ·{' '}
                    {plan.max_storage_mb ?? '∞'} MB · {plan.monthly_whatsapp ?? '∞'} WhatsApp
                  </td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={plan.is_active ? 'success' : 'default'}>
                      {plan.is_active ? 'active' : 'inactive'}
                    </Badge>
                    {plan.is_public && <Badge variant="primary" className="ml-1">public</Badge>}
                  </td>
                  <td className="py-2.5">
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => openEdit(plan)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setDeleting(plan)}>
                        <Trash2 className="h-3.5 w-3.5 text-[#F87171]" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Modal
        open={form.name !== '' || editing !== null || saveMutation.isPending}
        onOpenChange={() => { if (!saveMutation.isPending) { setEditing(null); setForm(EMPTY_FORM); } }}
        title={editing ? `Edit ${editing.name}` : 'New plan'}
        description="Quota values are enforced per clinic; leave empty for unlimited."
        footer={
          <>
            <Button variant="secondary" onClick={() => { setEditing(null); setForm(EMPTY_FORM); }}>Close</Button>
            <Button loading={saveMutation.isPending} onClick={submit}>Save plan</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Code">
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          </Field>
          <Field label="Price / month (USD)">
            <Input
              type="number"
              min={0}
              value={form.price_monthly}
              onChange={(e) => setForm({ ...form, price_monthly: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Sort order">
            <Input
              type="number"
              value={form.sort_order}
              onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Max doctors">
            <Input type="number" min={0} value={form.max_doctors ?? ''} onChange={(e) => setForm({ ...form, max_doctors: num(e.target.value) })} />
          </Field>
          <Field label="Max patients">
            <Input type="number" min={0} value={form.max_patients ?? ''} onChange={(e) => setForm({ ...form, max_patients: num(e.target.value) })} />
          </Field>
          <Field label="Max services">
            <Input type="number" min={0} value={form.max_services ?? ''} onChange={(e) => setForm({ ...form, max_services: num(e.target.value) })} />
          </Field>
          <Field label="Max storage (MB)">
            <Input type="number" min={0} value={form.max_storage_mb ?? ''} onChange={(e) => setForm({ ...form, max_storage_mb: num(e.target.value) })} />
          </Field>
          <Field label="WhatsApp / month">
            <Input type="number" min={0} value={form.monthly_whatsapp ?? ''} onChange={(e) => setForm({ ...form, monthly_whatsapp: num(e.target.value) })} />
          </Field>
          <Field label="SMS / month">
            <Input type="number" min={0} value={form.monthly_sms ?? ''} onChange={(e) => setForm({ ...form, monthly_sms: num(e.target.value) })} />
          </Field>
          <Field label="Emails / month">
            <Input type="number" min={0} value={form.monthly_emails ?? ''} onChange={(e) => setForm({ ...form, monthly_emails: num(e.target.value) })} />
          </Field>
          <Field label="AI credits / month">
            <Input type="number" min={0} value={form.monthly_ai_credits ?? ''} onChange={(e) => setForm({ ...form, monthly_ai_credits: num(e.target.value) })} />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-4">
          {(['api_access', 'priority_support', 'is_active', 'is_public'] as const).map((flag) => (
            <label key={flag} className="flex items-center gap-2 text-sm text-[#94A3B8]">
              <input
                type="checkbox"
                checked={form[flag]}
                onChange={(e) => setForm({ ...form, [flag]: e.target.checked })}
                className="h-4 w-4 accent-[#3B82F6]"
              />
              {flag}
            </label>
          ))}
        </div>
      </Modal>

      <Modal
        open={deleting !== null}
        onOpenChange={() => setDeleting(null)}
        title="Delete plan"
        description="Plans assigned to active subscriptions cannot be deleted — deactivate instead."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)}>Close</Button>
          <Button variant="danger" loading={deleteMutation.isPending} onClick={() => deleting && deleteMutation.mutate(deleting.id)}>
            Delete
          </Button>
          </>
        }
      >
        <p className="text-sm text-[#94A3B8]">
          {deleting ? `${deleting.name} will be permanently removed.` : ''}
        </p>
      </Modal>
    </div>
  );
}
