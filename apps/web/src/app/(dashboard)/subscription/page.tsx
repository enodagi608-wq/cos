'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { can } from '@/lib/permissions/roles';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Toast } from '@/components/ui/Toast';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { CreditCard, Download, ShieldCheck, Pause, Play, Ban } from 'lucide-react';
import { CANCEL_REASONS } from '@/lib/billing/engine';

interface Plan {
  id: string;
  name: string;
  code: string;
  price_monthly: number;
  price_yearly: number | null;
  max_doctors: number | null;
  max_receptionists: number | null;
  max_storage_mb: number | null;
  monthly_whatsapp: number | null;
  monthly_sms: number | null;
  monthly_emails: number | null;
  api_access: boolean;
  priority_support: boolean;
}

interface Meter {
  counterType: string;
  limit: number | null;
  used: number;
  remaining: number | null;
  percent: number | null;
}

interface Invoice {
  id: string;
  invoice_number: string | null;
  created_at: string;
  amount: number;
  currency: string;
  status: string;
}

interface SubscriptionData {
  subscription: {
    id: string;
    status: string;
    billing_interval: string;
    current_period_start: string;
    current_period_end: string;
    trial_ends_at: string | null;
    cancel_reason: string | null;
    paused_at: string | null;
    next_payment_at: string | null;
    plan: {
      id: string;
      name: string;
      code: string;
      price_monthly: number;
      price_yearly: number | null;
    } | null;
  } | null;
  plans: Plan[];
  usage_meters: Meter[];
  payment: { provider: string; online_payments: boolean };
}

const STATUS_VARIANT: Record<string, 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'purple'> = {
  trial: 'purple',
  active: 'success',
  past_due: 'danger',
  grace_period: 'warning',
  suspended: 'danger',
  paused: 'warning',
  cancelled: 'default',
  expired: 'default',
};

export default function SubscriptionPage() {
  const t = useTranslations();
  const router = useRouter();
  const { profile } = useAuth();
  const permission = profile ? can(profile.role) : null;
  const canManage = permission?.manage('subscription') ?? false;

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<SubscriptionData | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });
  const [changingPlan, setChangingPlan] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState<string>(CANCEL_REASONS[0] ?? 'other');
  const [cancelAtEnd, setCancelAtEnd] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    Promise.all([fetch('/api/subscription'), fetch('/api/invoices')])
      .then(async ([subRes, invRes]) => {
        const subJson = await subRes.json();
        if (subJson.code === 'UNAUTHORIZED') {
          router.push('/login');
          return;
        }
        setData(subJson);
        const invJson = await invRes.json();
        if (Array.isArray(invJson.data)) setInvoices(invJson.data);
      })
      .catch(() => setToast({ open: true, title: t('billing.errors.loadFailed'), variant: 'error' }))
      .finally(() => setLoading(false));
  }, [router, t]);

  const changePlan = async (planId: string) => {
    setChangingPlan(planId);
    try {
      const res = await fetch('/api/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan_id: planId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('billing.errors.actionFailed'), variant: 'error' });
        return;
      }
      setToast({ open: true, title: t('billing.plans.changed'), variant: 'success' });
      setData((prev) => (prev ? { ...prev, subscription: json.subscription ?? prev.subscription } : prev));
      router.refresh();
    } finally {
      setChangingPlan(null);
    }
  };

  const openBillingPortal = async () => {
    setPortalLoading(true);
    try {
      const res = await fetch('/api/subscription/billing-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('billing.errors.actionFailed'), variant: 'error' });
        return;
      }
      if (json.checkout_url) {
        window.location.href = json.checkout_url;
      } else {
        setToast({ open: true, title: t('billing.invoices.statuses.paid'), variant: 'success' });
        router.refresh();
      }
    } finally {
      setPortalLoading(false);
    }
  };

  const performAction = async (url: string, successKey: string) => {
    setActionLoading(true);
    try {
      const res = await fetch(url, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('billing.errors.actionFailed'), variant: 'error' });
        return;
      }
      setToast({ open: true, title: t(successKey), variant: 'success' });
      setCancelOpen(false);
      router.refresh();
    } finally {
      setActionLoading(false);
    }
  };

  const confirmCancel = async () => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/subscription/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason, at_period_end: cancelAtEnd }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('billing.errors.actionFailed'), variant: 'error' });
        return;
      }
      setToast({ open: true, title: t('billing.actions.cancelled'), variant: 'success' });
      setCancelOpen(false);
      router.refresh();
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <CardSkeleton />;

  const sub = data?.subscription ?? null;
  const status = sub?.status ?? 'trial';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('billing.title')}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('billing.subtitle')}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={t('billing.currentPlan')}>
          {sub ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-500/10 text-primary-600 dark:bg-primary-500/20 dark:text-primary-400 shadow-xs">
                    <CreditCard className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-lg font-semibold text-slate-900 dark:text-white">{sub.plan?.name ?? '—'}</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      {sub.billing_interval === 'yearly' ? t('billing.billedYearly') : t('billing.billedMonthly')}
                    </p>
                  </div>
                </div>
                <Badge variant={STATUS_VARIANT[status] ?? 'default'}>{t(`billing.status.${status}`)}</Badge>
              </div>

              {sub.trial_ends_at && status === 'trial' && (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('billing.trialEnds', { date: sub.trial_ends_at.slice(0, 10) })}</p>
              )}
              {sub.next_payment_at && status !== 'trial' && status !== 'cancelled' && status !== 'expired' && (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('billing.nextPayment')}: {sub.next_payment_at.slice(0, 10)}</p>
              )}

              <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                {canManage && (
                  <Button variant="primary" loading={portalLoading} onClick={openBillingPortal} className="shadow-sm">
                    <ShieldCheck className="mr-1 h-4 w-4" />
                    {t('billing.actions.billingPortal')}
                  </Button>
                )}
                {canManage && status !== 'cancelled' && status !== 'expired' && (
                  <>
                    {status === 'paused' ? (
                      <Button variant="secondary" loading={actionLoading} onClick={() => performAction('/api/subscription/resume', 'billing.actions.resumed')}>
                        <Play className="mr-1 h-4 w-4" />
                        {t('billing.actions.resume')}
                      </Button>
                    ) : (
                      <Button variant="secondary" loading={actionLoading} onClick={() => performAction('/api/subscription/pause', 'billing.actions.paused')}>
                        <Pause className="mr-1 h-4 w-4" />
                        {t('billing.actions.pause')}
                      </Button>
                    )}
                    <Button variant="danger" onClick={() => setCancelOpen(true)}>
                      <Ban className="mr-1 h-4 w-4" />
                      {t('billing.actions.cancel')}
                    </Button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('common.noData')}</p>
          )}
        </Card>

        <Card title={t('billing.usage.title')}>
          <div className="space-y-4">
            {(data?.usage_meters ?? []).map((meter) => {
              if (meter.limit === null) return null;
              const isStorage = meter.counterType === 'storage_bytes';
              const used = isStorage ? Math.round(meter.used / (1024 * 1024)) : meter.used;
              const limit = isStorage ? Math.round((meter.limit ?? 0) / (1024 * 1024)) : meter.limit;
              const label = isStorage ? t('billing.usage.storage') : meter.counterType;
              return (
                <div key={meter.counterType}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-900 dark:text-white">{label}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {meter.percent !== null ? t('billing.usage.usedOf', { used, limit }) : t('billing.usage.unlimited')}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${(meter.percent ?? 0) >= 90 ? 'bg-red-500' : (meter.percent ?? 0) >= 70 ? 'bg-amber-500' : 'bg-primary-600'}`}
                      style={{ width: `${meter.percent ?? 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {(data?.usage_meters ?? []).filter((m) => m.limit === null).length > 0 && (
              <p className="text-sm text-slate-500 dark:text-slate-400">{t('billing.usage.unlimited')}</p>
            )}
          </div>
        </Card>
      </div>

      <Card title={t('billing.plans.title')} description={t('billing.plans.subtitle')}>
        {!canManage && <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">{t('billing.actions.ownerOnly')}</p>}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {(data?.plans ?? []).map((plan) => {
            const isCurrent = sub?.plan?.id === plan.id;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl border p-5 transition-all shadow-xs ${
                  isCurrent
                    ? 'border-primary-500 bg-primary-500/5 ring-1 ring-primary-500/20 dark:bg-primary-950/20 dark:border-primary-500'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <p className="font-semibold text-slate-900 dark:text-white">{plan.name}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  ${plan.price_monthly}
                  <span className="text-sm font-normal text-slate-500 dark:text-slate-400">{t('billing.plans.perMonth')}</span>
                </p>
                <ul className="mt-3 space-y-1.5 text-sm text-slate-500 dark:text-slate-400">
                  {plan.max_doctors !== null && <li>{t('billing.plans.feature_doctors', { count: plan.max_doctors })}</li>}
                  {plan.max_storage_mb !== null && <li>{t('billing.plans.feature_storage', { mb: plan.max_storage_mb })}</li>}
                  {plan.monthly_whatsapp !== null && <li>{t('billing.plans.feature_whatsapp', { count: plan.monthly_whatsapp })}</li>}
                  {plan.monthly_emails !== null && <li>{t('billing.plans.feature_emails', { count: plan.monthly_emails })}</li>}
                  {plan.api_access && <li>{t('billing.plans.feature_api')}</li>}
                  {plan.priority_support && <li>{t('billing.plans.feature_priority_support')}</li>}
                </ul>
                <div className="mt-4 pt-2">
                  {isCurrent ? (
                    <Badge variant="primary">{t('billing.plans.current')}</Badge>
                  ) : canManage ? (
                    <Button
                      variant={plan.price_monthly > (sub?.plan?.price_monthly ?? 0) ? 'primary' : 'secondary'}
                      loading={changingPlan === plan.id}
                      onClick={() => changePlan(plan.id)}
                      className="w-full"
                    >
                      {plan.price_monthly > (sub?.plan?.price_monthly ?? 0) ? t('billing.plans.upgrade') : t('billing.plans.downgrade')}
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card title={t('billing.invoices.title')}>
        {invoices.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('billing.invoices.empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-semibold">{t('billing.invoices.number')}</th>
                  <th className="py-2.5 pr-4 font-semibold">{t('billing.invoices.date')}</th>
                  <th className="py-2.5 pr-4 font-semibold">{t('billing.invoices.amount')}</th>
                  <th className="py-2.5 pr-4 font-semibold">{t('billing.invoices.status')}</th>
                  <th className="py-2.5 font-semibold" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">{inv.invoice_number ?? inv.id.slice(0, 8)}</td>
                    <td className="py-2.5 pr-4 text-slate-500 dark:text-slate-400">{inv.created_at.slice(0, 10)}</td>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-white">{inv.amount.toFixed(2)} {inv.currency}</td>
                    <td className="py-2.5 pr-4"><Badge variant="default">{t(`billing.invoices.statuses.${inv.status}`)}</Badge></td>
                    <td className="py-2.5 text-right">
                      <a
                        href={`/api/invoices/${inv.id}/download`}
                        download={`invoice-${inv.invoice_number ?? inv.id.slice(0, 8)}.pdf`}
                        aria-label={t('billing.invoices.download')}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t('billing.actions.cancelTitle')}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('billing.actions.cancelHint')}</p>
          <select
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          >
            {CANCEL_REASONS.map((reason) => (
              <option key={reason} value={reason}>{reason}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-900 dark:text-white">
            <input type="checkbox" checked={cancelAtEnd} onChange={(e) => setCancelAtEnd(e.target.checked)} className="rounded text-primary-600 focus:ring-primary-500" />
            {t('billing.actions.cancelAtEnd')}
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>{t('common.cancel')}</Button>
            <Button variant="danger" loading={actionLoading} onClick={confirmCancel}>
              {cancelAtEnd ? t('billing.actions.cancelAtEnd') : t('billing.actions.cancelNow')}
            </Button>
          </div>
        </div>
      </Modal>

      <Toast
        open={toast.open}
        title={toast.title}
        description={toast.description}
        variant={toast.variant}
        onOpenChange={(open) => setToast((prev) => ({ ...prev, open }))}
      />
    </div>
  );
}
