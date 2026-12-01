'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Trash2, Plus, Pencil } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Field, Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { formatCurrency } from '@/lib/admin/metrics';

interface PlanPrice {
  billing_interval: string;
  amount: number;
  currency: string;
}

interface PlanLimit {
  resource_key: string;
  limit_value: number | null;
}

interface PlanFeature {
  feature_key: string;
  enabled: boolean;
}

interface Plan {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  description_ar: string | null;
  status: string;
  trial_days: number;
  is_popular: boolean;
  sort_order: number;
  plan_prices?: PlanPrice[];
  plan_limits?: PlanLimit[];
  plan_features?: PlanFeature[];
}

const LIMIT_FIELDS = [
  { key: 'doctors', label: 'Max Doctors' },
  { key: 'staff_users', label: 'Max Staff Users' },
  { key: 'patients', label: 'Max Patients' },
  { key: 'appointments_per_month', label: 'Appointments / mo' },
  { key: 'storage_mb', label: 'Storage (MB)' },
  { key: 'notifications_per_month', label: 'Notifications / mo' },
  { key: 'whatsapp_messages', label: 'WhatsApp / mo' },
  { key: 'sms_messages', label: 'SMS / mo' },
  { key: 'ai_credits', label: 'AI Triage Credits / mo' },
  { key: 'branches', label: 'Max Branches' },
] as const;

const FEATURE_KEYS = [
  { key: 'appointments', label: 'Appointments' },
  { key: 'patients', label: 'Patients' },
  { key: 'prescriptions', label: 'Prescriptions' },
  { key: 'invoices', label: 'Invoices & Billing' },
  { key: 'reports', label: 'Reports & Analytics' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'multi_branch', label: 'Multi-Branch' },
  { key: 'custom_roles', label: 'Custom Roles' },
  { key: 'data_export', label: 'Data Export' },
  { key: 'api_access', label: 'API Access' },
] as const;

type LimitState = Record<string, string>;
type FeatureState = Record<string, boolean>;

interface PlanFormState {
  id?: string;
  name: string;
  slug: string;
  description: string;
  description_ar: string;
  status: 'active' | 'hidden' | 'archived';
  trial_days: number;
  sort_order: number;
  is_popular: boolean;
  monthly_price: number;
  yearly_price: number;
  limits: LimitState;
  features: FeatureState;
}

function defaultLimitsState(): LimitState {
  return {
    doctors: '3',
    staff_users: '5',
    patients: '500',
    appointments_per_month: '500',
    storage_mb: '1024',
    notifications_per_month: '1000',
    whatsapp_messages: '500',
    sms_messages: '200',
    ai_credits: '100',
    branches: '1',
  };
}

function defaultFeaturesState(): FeatureState {
  return {
    appointments: true,
    patients: true,
    prescriptions: true,
    invoices: true,
    reports: true,
    inventory: false,
    multi_branch: false,
    custom_roles: false,
    data_export: false,
    api_access: false,
  };
}

const EMPTY_FORM: PlanFormState = {
  name: '',
  slug: '',
  description: '',
  description_ar: '',
  status: 'active',
  trial_days: 14,
  sort_order: 10,
  is_popular: false,
  monthly_price: 29,
  yearly_price: 290,
  limits: defaultLimitsState(),
  features: defaultFeaturesState(),
};

export default function AdminPlansPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Plan | null>(null);
  const [form, setForm] = useState<PlanFormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'plans'],
    queryFn: () => adminFetch<{ data: Plan[] }>('/api/admin/plans'),
  });

  const saveMutation = useMutation({
    mutationFn: (state: PlanFormState) => {
      const limitsPayload: Record<string, number | null> = {};
      for (const field of LIMIT_FIELDS) {
        const raw = state.limits[field.key]?.trim() ?? '';
        limitsPayload[field.key] = raw === '' ? null : Math.max(0, Math.floor(Number(raw) || 0));
      }
      return adminFetch('/api/admin/plans', {
        method: state.id ? 'PATCH' : 'POST',
        body: JSON.stringify({
          id: state.id,
          name: state.name,
          slug: state.slug,
          description: state.description,
          description_ar: state.description_ar,
          status: state.status,
          trial_days: state.trial_days,
          sort_order: state.sort_order,
          is_popular: state.is_popular,
          monthly_price: state.monthly_price,
          yearly_price: state.yearly_price,
          limits: limitsPayload,
          features: state.features,
        }),
      });
    },
    onSuccess: () => {
      setModalOpen(false);
      setError(null);
      setNotice('Plan saved successfully.');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'plans'] });
    },
    onError: (err: unknown) => {
      setError(err instanceof AdminApiError ? err.message : 'Failed to save plan');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      adminFetch<{ deleted?: boolean; archived?: boolean; message?: string }>(
        `/api/admin/plans?id=${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      ),
    onSuccess: (res) => {
      setDeleteTarget(null);
      setError(null);
      setNotice(res.message ?? (res.deleted ? 'Plan deleted permanently.' : 'Plan archived.'));
      void queryClient.invalidateQueries({ queryKey: ['admin', 'plans'] });
    },
    onError: (err: unknown) => {
      setDeleteTarget(null);
      setError(err instanceof AdminApiError ? err.message : 'Failed to delete plan');
    },
  });

  const openCreate = () => {
    setError(null);
    setNotice(null);
    setForm({
      ...EMPTY_FORM,
      limits: defaultLimitsState(),
      features: defaultFeaturesState(),
    });
    setModalOpen(true);
  };

  const openEdit = (plan: Plan) => {
    setError(null);
    setNotice(null);
    const monthly = plan.plan_prices?.find((p) => p.billing_interval === 'monthly')?.amount ?? 0;
    const yearly = plan.plan_prices?.find((p) => p.billing_interval === 'yearly')?.amount ?? 0;

    const limitsState: LimitState = {};
    for (const field of LIMIT_FIELDS) {
      const found = plan.plan_limits?.find((l) => l.resource_key === field.key);
      limitsState[field.key] =
        found === undefined || found.limit_value === null ? '' : String(found.limit_value);
    }

    const featuresState: FeatureState = defaultFeaturesState();
    for (const f of FEATURE_KEYS) {
      const found = plan.plan_features?.find((pf) => pf.feature_key === f.key);
      if (found) featuresState[f.key] = Boolean(found.enabled);
    }

    setForm({
      id: plan.id,
      name: plan.name,
      slug: plan.slug,
      description: plan.description ?? '',
      description_ar: plan.description_ar ?? '',
      status: plan.status === 'hidden' ? 'hidden' : plan.status === 'archived' ? 'archived' : 'active',
      trial_days: plan.trial_days ?? 14,
      sort_order: plan.sort_order ?? 0,
      is_popular: Boolean(plan.is_popular),
      monthly_price: monthly,
      yearly_price: yearly,
      limits: limitsState,
      features: featuresState,
    });
    setModalOpen(true);
  };

  const formatLimit = (plan: Plan, key: string) => {
    const found = plan.plan_limits?.find((l) => l.resource_key === key);
    if (!found || found.limit_value === null) return 'Unlimited';
    return String(found.limit_value);
  };

  const plans = data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Plans & Pricing"
        description="Manage SaaS subscription tiers, hard clinic quota limits, feature gates, and visibility"
        actions={
          <Button onClick={openCreate}>
            <Plus className="me-1.5 h-4 w-4" />
            Create Plan
          </Button>
        }
      />

      {error && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-[#6EE7B7]">
          {notice}
        </div>
      )}

      <Card>
        {isLoading ? (
          <p className="text-sm text-[#64748B]">Loading plans…</p>
        ) : plans.length === 0 ? (
          <p className="text-sm text-[#64748B]">No plans configured.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-start text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                  <th className="pb-2 pe-4">Plan</th>
                  <th className="pb-2 pe-4">Monthly / Yearly</th>
                  <th className="pb-2 pe-4">Doctors</th>
                  <th className="pb-2 pe-4">Staff</th>
                  <th className="pb-2 pe-4">Patients</th>
                  <th className="pb-2 pe-4">Appts / mo</th>
                  <th className="pb-2 pe-4">Status</th>
                  <th className="pb-2 text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((plan) => {
                  const monthly = plan.plan_prices?.find((p) => p.billing_interval === 'monthly')?.amount;
                  const yearly = plan.plan_prices?.find((p) => p.billing_interval === 'yearly')?.amount;
                  return (
                    <tr key={plan.id} className="border-b border-[#1E293B]/50 last:border-0">
                      <td className="py-3 pe-4">
                        <p className="font-medium text-[#F1F5F9]">{plan.name}</p>
                        <p className="font-mono text-xs text-[#64748B]">
                          {plan.slug}
                          {plan.is_popular ? ' · Popular' : ''}
                          {` · ${plan.trial_days}d trial`}
                        </p>
                      </td>
                      <td className="py-3 pe-4 tabular-nums text-[#E2E8F0]">
                        {monthly !== undefined ? formatCurrency(monthly) : '—'}
                        <span className="mx-1 text-[#64748B]">/</span>
                        {yearly !== undefined ? formatCurrency(yearly) : '—'}
                      </td>
                      <td className="py-3 pe-4 tabular-nums text-[#94A3B8]">{formatLimit(plan, 'doctors')}</td>
                      <td className="py-3 pe-4 tabular-nums text-[#94A3B8]">{formatLimit(plan, 'staff_users')}</td>
                      <td className="py-3 pe-4 tabular-nums text-[#94A3B8]">{formatLimit(plan, 'patients')}</td>
                      <td className="py-3 pe-4 tabular-nums text-[#94A3B8]">
                        {formatLimit(plan, 'appointments_per_month')}
                      </td>
                      <td className="py-3 pe-4">
                        <Badge variant={plan.status === 'active' ? 'success' : 'default'}>{plan.status}</Badge>
                      </td>
                      <td className="py-3 text-end">
                        <div className="inline-flex items-center gap-2">
                          <Button variant="secondary" size="sm" onClick={() => openEdit(plan)}>
                            <Pencil className="me-1 h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => setDeleteTarget(plan)}
                            aria-label={`Delete ${plan.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onOpenChange={setModalOpen}
        width="max-w-3xl"
        title={form.id ? `Edit ${form.name}` : 'Create Subscription Plan'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={saveMutation.isPending}
              disabled={!form.name.trim() || !form.slug.trim()}
              onClick={() => saveMutation.mutate(form)}
            >
              Save Plan
            </Button>
          </>
        }
      >
        <div className="max-h-[70vh] space-y-5 overflow-y-auto pe-1">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Name">
              <Input
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Professional"
              />
            </Field>
            <Field label="Slug">
              <Input
                value={form.slug}
                onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                placeholder="professional"
              />
            </Field>
            <Field label="Monthly Price (USD)">
              <Input
                type="number"
                value={form.monthly_price}
                onChange={(e) => setForm((prev) => ({ ...prev, monthly_price: Number(e.target.value) }))}
              />
            </Field>
            <Field label="Yearly Price (USD)">
              <Input
                type="number"
                value={form.yearly_price}
                onChange={(e) => setForm((prev) => ({ ...prev, yearly_price: Number(e.target.value) }))}
              />
            </Field>
            <Field label="Trial Days">
              <Input
                type="number"
                value={form.trial_days}
                onChange={(e) => setForm((prev) => ({ ...prev, trial_days: Number(e.target.value) }))}
              />
            </Field>
            <Field label="Status">
              <Select
                value={form.status}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    status: e.target.value as 'active' | 'hidden' | 'archived',
                  }))
                }
              >
                <option value="active">Active</option>
                <option value="hidden">Hidden</option>
                <option value="archived">Archived</option>
              </Select>
            </Field>
            <Field label="Description (EN)">
              <Input
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              />
            </Field>
            <Field label="Description (AR)">
              <Input
                value={form.description_ar}
                onChange={(e) => setForm((prev) => ({ ...prev, description_ar: e.target.value }))}
              />
            </Field>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#1E293B] pt-4">
            <label className="flex items-center gap-2 text-sm text-[#E2E8F0]">
              <input
                type="checkbox"
                checked={form.is_popular}
                onChange={(e) => setForm((prev) => ({ ...prev, is_popular: e.target.checked }))}
              />
              Highlight as most popular plan
            </label>
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#94A3B8]">Sort order</span>
              <Input
                type="number"
                className="w-20"
                value={form.sort_order}
                onChange={(e) => setForm((prev) => ({ ...prev, sort_order: Number(e.target.value) }))}
              />
            </div>
          </div>

          <div className="border-t border-[#1E293B] pt-4">
            <p className="mb-1 text-sm font-semibold text-[#F1F5F9]">Clinic Quota Limits</p>
            <p className="mb-3 text-xs text-[#94A3B8]">
              Leave a field blank for unlimited usage. Clinics are blocked once a quota is reached.
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {LIMIT_FIELDS.map((field) => (
                <Field key={field.key} label={field.label}>
                  <Input
                    type="number"
                    min={0}
                    placeholder="Unlimited"
                    value={form.limits[field.key] ?? ''}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        limits: { ...prev.limits, [field.key]: e.target.value },
                      }))
                    }
                  />
                </Field>
              ))}
            </div>
          </div>

          <div className="border-t border-[#1E293B] pt-4">
            <p className="mb-3 text-sm font-semibold text-[#F1F5F9]">Enabled Features</p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {FEATURE_KEYS.map((feat) => (
                <label key={feat.key} className="flex items-center gap-2 text-sm text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={Boolean(form.features[feat.key])}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        features: { ...prev.features, [feat.key]: e.target.checked },
                      }))
                    }
                  />
                  <span>{feat.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={deleteTarget ? `Remove "${deleteTarget.name}"?` : 'Remove Plan'}
        description="Plans with active clinic subscriptions will be archived automatically so existing billing continues safely. Unused plans will be permanently deleted."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              Confirm Remove
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#CBD5E1]">
          Target plan slug: <span className="font-mono text-[#3FA7B6]">{deleteTarget?.slug}</span>
        </p>
      </Modal>
    </div>
  );
}
