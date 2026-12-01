'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { formatCurrency, formatDate } from '@/lib/admin/metrics';

interface SubscriptionRow {
  id: string;
  clinic_id: string;
  plan_id: string;
  status: string;
  billing_interval: string;
  current_period_end: string | null;
  next_payment_at: string | null;
  trial_ends_at: string | null;
  paused_at: string | null;
  cancel_reason: string | null;
  created_at: string;
  clinics: { id: string; name: string } | null;
  plans: { id: string; name: string; code: string; price_monthly: number } | null;
}

interface PlansResponse {
  data: { id: string; name: string; code: string; price_monthly: number }[];
}

const STATUS_VARIANT: Record<string, 'primary' | 'success' | 'warning' | 'danger' | 'default'> = {
  trial: 'primary',
  active: 'success',
  past_due: 'warning',
  grace_period: 'warning',
  suspended: 'danger',
  paused: 'default',
  cancelled: 'danger',
  expired: 'danger',
};

const STATUSES = ['trial', 'active', 'past_due', 'grace_period', 'suspended', 'paused', 'cancelled', 'expired'];

export default function SubscriptionsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const [activeAction, setActiveAction] = useState<
    | { type: 'cancel'; row: SubscriptionRow; reason: string }
    | { type: 'pause'; row: SubscriptionRow; reason: string; resumeAt: string }
    | { type: 'resume'; row: SubscriptionRow }
    | { type: 'change_plan'; row: SubscriptionRow; planId: string; interval: 'monthly' | 'yearly' }
    | null
  >(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'subscriptions', status, search, page],
    queryFn: () =>
      adminFetch<{ data: SubscriptionRow[]; total: number; page: number; page_size: number }>(
        `/api/admin/subscriptions?status=${status}&search=${encodeURIComponent(search)}&page=${page}`,
      ),
  });

  const { data: plans } = useQuery({
    queryKey: ['admin', 'plans', 'all'],
    queryFn: () => adminFetch<PlansResponse>('/api/admin/plans?all=1'),
  });

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      adminFetch('/api/admin/subscriptions', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setActiveAction(null);
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'subscriptions'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
    onError: (err: unknown) => {
      setError(err instanceof AdminApiError ? err.message : 'Action failed');
    },
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <div>
      <PageHeader title="Subscriptions" description="Manage plan lifecycle across all clinics" />

      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-48">
            <Field label="Status">
              <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                <option value="">All statuses</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="w-full sm:w-64">
            <Field label="Search">
              <Input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Clinic name or subscription ID"
              />
            </Field>
          </div>
          <span className="ms-auto text-xs tabular-nums text-[#64748B]">{data?.total ?? 0} subscriptions</span>
        </div>
      </Card>

      {error && <p className="mb-4 text-sm text-[#F87171]">{error}</p>}

      <Card>
        {isLoading || !data ? (
          <p className="text-sm text-[#64748B]">Loading subscriptions…</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-[#64748B]">No subscriptions match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-start text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                  <th className="pb-2 pe-4">Clinic</th>
                  <th className="pb-2 pe-4">Plan</th>
                  <th className="pb-2 pe-4">Status</th>
                  <th className="pb-2 pe-4">Interval</th>
                  <th className="pb-2 pe-4">Period end</th>
                  <th className="pb-2 text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((row) => (
                  <tr key={row.id} className="border-b border-[#1E293B]/50 last:border-0">
                    <td className="py-2.5 pe-4">
                      <p className="text-[#F1F5F9]">{row.clinics?.name ?? '—'}</p>
                      <p className="font-mono text-xs text-[#64748B]">{row.clinics?.id ?? ''}</p>
                    </td>
                    <td className="py-2.5 pe-4">
                      <p className="text-[#E2E8F0]">{row.plans?.name ?? '—'}</p>
                      <p className="text-xs tabular-nums text-[#64748B]">
                        {formatCurrency(row.plans?.price_monthly ?? 0)}/mo
                      </p>
                    </td>
                    <td className="py-2.5 pe-4">
                      <Badge variant={STATUS_VARIANT[row.status] ?? 'default'}>{row.status}</Badge>
                      {row.cancel_reason && (
                        <p className="mt-1 text-xs text-[#64748B]">{row.cancel_reason}</p>
                      )}
                    </td>
                    <td className="py-2.5 pe-4 text-[#94A3B8]">{row.billing_interval}</td>
                    <td className="py-2.5 pe-4 text-xs tabular-nums text-[#94A3B8]">
                      {formatDate(row.next_payment_at ?? row.current_period_end ?? row.trial_ends_at)}
                    </td>
                    <td className="py-2.5 text-end">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        {row.status === 'active' && (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => setActiveAction({ type: 'pause', row, reason: '', resumeAt: '' })}>
                              Pause
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => setActiveAction({ type: 'cancel', row, reason: 'other' })}>
                              Cancel
                            </Button>
                          </>
                        )}
                        {(row.status === 'paused' || row.status === 'cancelled' || row.status === 'past_due' || row.status === 'suspended' || row.status === 'expired') && (
                          <Button size="sm" onClick={() => setActiveAction({ type: 'resume', row })}>
                            Reactivate
                          </Button>
                        )}
                        <Button size="sm" variant="outline" onClick={() => setActiveAction({ type: 'change_plan', row, planId: row.plan_id, interval: row.billing_interval === 'yearly' ? 'yearly' : 'monthly' })}>
                          Change plan
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs tabular-nums text-[#64748B]">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        open={activeAction?.type === 'cancel'}
        onOpenChange={() => setActiveAction(null)}
        title="Cancel subscription"
        description={`Cancel ${activeAction?.type === 'cancel' ? activeAction.row.clinics?.name : ''} at the end of the current period.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setActiveAction(null)}>Close</Button>
            <Button
              variant="danger"
              loading={mutation.isPending}
              onClick={() =>
                activeAction?.type === 'cancel' &&
                mutation.mutate({
                  action: 'cancel',
                  subscriptionId: activeAction.row.id,
                  cancelReason: activeAction.reason,
                })
              }
            >
              Cancel subscription
            </Button>
          </>
        }
      >
        <Field label="Reason">
          <Select
            value={activeAction?.type === 'cancel' ? activeAction.reason : 'other'}
            onChange={(e) =>
              activeAction?.type === 'cancel' && setActiveAction({ ...activeAction, reason: e.target.value })
            }
          >
            <option value="too_expensive">Too expensive</option>
            <option value="missing_features">Missing features</option>
            <option value="poor_support">Poor support</option>
            <option value="switching_product">Switching product</option>
            <option value="no_longer_needed">No longer needed</option>
            <option value="other">Other</option>
          </Select>
        </Field>
      </Modal>

      <Modal
        open={activeAction?.type === 'pause'}
        onOpenChange={() => setActiveAction(null)}
        title="Pause subscription"
        description="The clinic keeps data access limited until the subscription is resumed."
        footer={
          <>
            <Button variant="secondary" onClick={() => setActiveAction(null)}>Close</Button>
            <Button
              variant="secondary"
              loading={mutation.isPending}
              onClick={() =>
                activeAction?.type === 'pause' &&
                mutation.mutate({
                  action: 'pause',
                  subscriptionId: activeAction.row.id,
                  pauseReason: activeAction.reason,
                  resumeAt: activeAction.resumeAt || null,
                })
              }
            >
              Pause
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Reason">
            <Input
              value={activeAction?.type === 'pause' ? activeAction.reason : ''}
              onChange={(e) => activeAction?.type === 'pause' && setActiveAction({ ...activeAction, reason: e.target.value })}
              placeholder="e.g. Clinic on holiday"
            />
          </Field>
          <Field label="Auto-resume at (optional)">
            <Input
              type="datetime-local"
              value={activeAction?.type === 'pause' ? activeAction.resumeAt : ''}
              onChange={(e) => activeAction?.type === 'pause' && setActiveAction({ ...activeAction, resumeAt: e.target.value })}
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={activeAction?.type === 'resume'}
        onOpenChange={() => setActiveAction(null)}
        title="Reactivate subscription"
        description="Restores the subscription to active status."
        footer={
          <>
            <Button variant="secondary" onClick={() => setActiveAction(null)}>Close</Button>
            <Button
              loading={mutation.isPending}
              onClick={() =>
                activeAction?.type === 'resume' &&
                mutation.mutate({ action: 'resume', subscriptionId: activeAction.row.id })
              }
            >
              Reactivate
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#94A3B8]">
          The subscription will be set back to active immediately.
        </p>
      </Modal>

      <Modal
        open={activeAction?.type === 'change_plan'}
        onOpenChange={() => setActiveAction(null)}
        title="Change plan"
        description={`Move ${activeAction?.type === 'change_plan' ? activeAction.row.clinics?.name : ''} to a different plan.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setActiveAction(null)}>Close</Button>
            <Button
              loading={mutation.isPending}
              onClick={() =>
                activeAction?.type === 'change_plan' &&
                mutation.mutate({
                  action: 'change_plan',
                  subscriptionId: activeAction.row.id,
                  planId: activeAction.planId,
                  billingInterval: activeAction.interval,
                })
              }
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Plan">
            <Select
              value={activeAction?.type === 'change_plan' ? activeAction.planId : ''}
              onChange={(e) => activeAction?.type === 'change_plan' && setActiveAction({ ...activeAction, planId: e.target.value })}
            >
              {(plans?.data ?? []).map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} — {formatCurrency(plan.price_monthly)}/mo
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Billing interval">
            <Select
              value={activeAction?.type === 'change_plan' ? activeAction.interval : 'monthly'}
              onChange={(e) =>
                activeAction?.type === 'change_plan' &&
                setActiveAction({ ...activeAction, interval: e.target.value as 'monthly' | 'yearly' })
              }
            >
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </Select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}
