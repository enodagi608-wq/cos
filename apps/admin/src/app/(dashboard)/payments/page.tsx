'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { formatCurrency, formatDate } from '@/lib/admin/metrics';
import { useAdminLanguage } from '@/app/AdminLanguageProvider';

interface ProviderAccount {
  id: string;
  provider: string;
  label: string;
  test_mode: boolean;
  is_active: boolean;
  config: Record<string, unknown>;
  updated_at: string | null;
}

interface PaymentAttempt {
  id: string;
  invoice_id: string;
  clinic_id: string;
  provider: string;
  amount: number;
  status: string;
  provider_payment_id: string | null;
  error_message: string | null;
  created_at: string;
}

interface InvoiceRow {
  id: string;
  invoice_number: string | null;
  clinic_id: string;
  amount: number;
  currency: string | null;
  status: string;
  payment_method: string | null;
  paid_via: string | null;
  paid_at: string | null;
  note: string | null;
  created_at: string;
  clinics: { id: string; name: string } | null;
}

interface BillingEvent {
  id: string;
  clinic_id: string | null;
  subscription_id: string | null;
  event_type: string;
  message: string | null;
  provider: string;
  status: string;
  created_at: string;
}

interface ClinicOption {
  id: string;
  name: string;
}

const ATTEMPT_VARIANT: Record<string, 'success' | 'danger' | 'warning' | 'primary'> = {
  succeeded: 'success',
  failed: 'danger',
  pending: 'warning',
  processing: 'primary',
};

const INVOICE_VARIANT: Record<string, 'success' | 'danger' | 'warning' | 'default'> = {
  paid: 'success',
  failed: 'danger',
  refunded: 'warning',
  pending: 'warning',
  void: 'default',
  draft: 'default',
};

export default function PaymentsPage() {
  const { locale } = useAdminLanguage();
  const rtl = locale === 'ar';
  const queryClient = useQueryClient();

  const [error, setError] = useState<string | null>(null);
  const [recordOpen, setRecordOpen] = useState(false);
  const [form, setForm] = useState({
    clinicId: '',
    amount: 49,
    currency: 'USD',
    paymentMethod: 'cash' as 'cash' | 'bank_transfer' | 'card' | 'manual',
    note: '',
    activateSubscription: true,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'payments'],
    queryFn: () =>
      adminFetch<{
        providers: ProviderAccount[];
        attempts: PaymentAttempt[];
        events: BillingEvent[];
        invoices: InvoiceRow[];
        clinics: ClinicOption[];
      }>('/api/admin/payments'),
  });

  const recordMutation = useMutation({
    mutationFn: () =>
      adminFetch('/api/admin/payments', {
        method: 'POST',
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      setRecordOpen(false);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'subscriptions'] });
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Failed to record payment'),
  });

  const patchMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      adminFetch('/api/admin/payments', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Update failed'),
  });

  if (isLoading || !data) {
    return <div className="text-sm text-[#64748B]">{rtl ? 'جاري تحميل المدفوعات…' : 'Loading payments…'}</div>;
  }

  return (
    <div>
      <PageHeader
        title={rtl ? 'المدفوعات والفواتير' : 'Payments & Invoices'}
        description={rtl ? 'بوابات الدفع، التحصيل اليدوي، الفواتير وسجل العمليات المالية' : 'Payment providers, invoices, manual billing, and audit trail'}
        actions={
          <Button
            onClick={() => {
              setError(null);
              const firstClinic = data.clinics[0];
              if (!form.clinicId && firstClinic) {
                setForm((prev) => ({ ...prev, clinicId: firstClinic.id }));
              }
              setRecordOpen(true);
            }}
          >
            <Plus className="me-1.5 h-4 w-4" />
            {rtl ? 'تسجيل دفعة يدوياً' : 'Record Payment'}
          </Button>
        }
      />

      {error && <p className="mb-4 text-sm text-[#F87171]">{error}</p>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card
          title={rtl ? 'مزودو الدفع' : 'Provider Accounts'}
          description={rtl ? 'المفاتيح السرية محفوظة في متغيرات البيئة' : 'Credentials stay in environment variables'}
        >
          {data.providers.length === 0 ? (
            <p className="text-sm text-[#64748B]">No provider accounts configured.</p>
          ) : (
            <ul className="space-y-3">
              {data.providers.map((p) => (
                <li key={p.id} className="rounded-lg border border-[#1E293B] bg-[#0B1526] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-[#F1F5F9]">{p.label}</p>
                      <p className="font-mono text-xs text-[#64748B]">{p.provider}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={p.test_mode ? 'warning' : 'primary'}>
                        {p.test_mode ? 'test' : 'live'}
                      </Badge>
                      <Badge variant={p.is_active ? 'success' : 'default'}>
                        {p.is_active ? 'active' : 'inactive'}
                      </Badge>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={patchMutation.isPending}
                      onClick={() =>
                        patchMutation.mutate({
                          type: 'provider_toggle',
                          providerId: p.id,
                          is_active: !p.is_active,
                        })
                      }
                    >
                      {p.is_active ? (rtl ? 'تعطيل' : 'Disable') : (rtl ? 'تفعيل' : 'Enable')}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={patchMutation.isPending}
                      onClick={() =>
                        patchMutation.mutate({
                          type: 'provider_toggle',
                          providerId: p.id,
                          test_mode: !p.test_mode,
                        })
                      }
                    >
                      {p.test_mode ? (rtl ? 'تحويل للوضع المباشر' : 'Switch Live') : (rtl ? 'وضع الاختبار' : 'Switch Test')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={rtl ? 'الفواتير' : 'Invoices'} className="lg:col-span-2">
          {data.invoices.length === 0 ? (
            <p className="text-sm text-[#64748B]">{rtl ? 'لا توجد فواتير بعد.' : 'No invoices yet.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-start text-sm">
                <thead>
                  <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                    <th className="pb-2 pe-4">{rtl ? 'الفاتورة' : 'Invoice'}</th>
                    <th className="pb-2 pe-4">{rtl ? 'العيادة' : 'Clinic'}</th>
                    <th className="pb-2 pe-4">{rtl ? 'المبلغ' : 'Amount'}</th>
                    <th className="pb-2 pe-4">{rtl ? 'الحالة' : 'Status'}</th>
                    <th className="pb-2 text-end">{rtl ? 'الإجراءات' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.invoices.map((inv) => (
                    <tr key={inv.id} className="border-b border-[#1E293B]/50 last:border-0">
                      <td className="py-2.5 pe-4">
                        <p className="font-mono text-xs text-[#F1F5F9]">{inv.invoice_number ?? inv.id.slice(0, 8)}</p>
                        <p className="text-xs text-[#64748B]">{inv.payment_method ?? inv.paid_via ?? 'provider'}</p>
                      </td>
                      <td className="py-2.5 pe-4 text-[#E2E8F0]">{inv.clinics?.name ?? inv.clinic_id.slice(0, 8)}</td>
                      <td className="py-2.5 pe-4 font-semibold tabular-nums text-[#F1F5F9]">
                        {formatCurrency(inv.amount)}
                      </td>
                      <td className="py-2.5 pe-4">
                        <Badge variant={INVOICE_VARIANT[inv.status] ?? 'default'}>{inv.status}</Badge>
                      </td>
                      <td className="py-2.5 text-end">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {inv.status !== 'paid' && inv.status !== 'void' && (
                            <Button
                              size="sm"
                              variant="success"
                              onClick={() => patchMutation.mutate({ type: 'invoice_status', invoiceId: inv.id, status: 'paid' })}
                            >
                              {rtl ? 'تأكيد الدفع' : 'Mark Paid'}
                            </Button>
                          )}
                          {inv.status === 'paid' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => patchMutation.mutate({ type: 'invoice_status', invoiceId: inv.id, status: 'refunded' })}
                            >
                              {rtl ? 'استرداد' : 'Refund'}
                            </Button>
                          )}
                          {inv.status !== 'void' && inv.status !== 'refunded' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => patchMutation.mutate({ type: 'invoice_status', invoiceId: inv.id, status: 'void' })}
                            >
                              {rtl ? 'إلغاء' : 'Void'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Card title={rtl ? 'محاولات الدفع الأخيرة' : 'Recent Payment Attempts'} className="mt-4">
        {data.attempts.length === 0 ? (
          <p className="text-sm text-[#64748B]">{rtl ? 'لا توجد محاولات دفع بعد.' : 'No payment attempts yet.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-start text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                  <th className="pb-2 pe-4">{rtl ? 'المبلغ' : 'Amount'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'المزود' : 'Provider'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'الحالة' : 'Status'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'المرجع' : 'Reference'}</th>
                  <th className="pb-2">{rtl ? 'التاريخ' : 'When'}</th>
                </tr>
              </thead>
              <tbody>
                {data.attempts.map((attempt) => (
                  <tr key={attempt.id} className="border-b border-[#1E293B]/50 last:border-0">
                    <td className="py-2.5 pe-4 font-semibold tabular-nums text-[#F1F5F9]">
                      {formatCurrency(attempt.amount)}
                    </td>
                    <td className="py-2.5 pe-4 font-mono text-xs text-[#94A3B8]">{attempt.provider}</td>
                    <td className="py-2.5 pe-4">
                      <Badge variant={ATTEMPT_VARIANT[attempt.status] ?? 'default'}>{attempt.status}</Badge>
                      {attempt.error_message && (
                        <p className="mt-1 text-xs text-[#F87171]">{attempt.error_message}</p>
                      )}
                    </td>
                    <td className="py-2.5 pe-4 font-mono text-xs text-[#64748B]">
                      {attempt.provider_payment_id ?? '—'}
                    </td>
                    <td className="py-2.5 text-xs tabular-nums text-[#64748B]">{formatDate(attempt.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title={rtl ? 'سجل الأحداث المالية' : 'Billing Event Audit Trail'}
        className="mt-4"
        description={rtl ? 'سجل غير قابل للتعديل لكل العمليات المالية' : 'Immutable log of every financial event'}
      >
        {data.events.length === 0 ? (
          <p className="text-sm text-[#64748B]">{rtl ? 'لا توجد أحداث مالية بعد.' : 'No billing events yet.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-start text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                  <th className="pb-2 pe-4">{rtl ? 'الحدث' : 'Event'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'الوصف' : 'Message'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'المزود' : 'Provider'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'الحالة' : 'Status'}</th>
                  <th className="pb-2">{rtl ? 'التاريخ' : 'When'}</th>
                </tr>
              </thead>
              <tbody>
                {data.events.map((event) => (
                  <tr key={event.id} className="border-b border-[#1E293B]/50 last:border-0">
                    <td className="py-2 pe-4 font-mono text-xs text-[#94A3B8]">{event.event_type}</td>
                    <td className="py-2 pe-4 text-[#E2E8F0]">{event.message ?? '—'}</td>
                    <td className="py-2 pe-4 font-mono text-xs text-[#64748B]">{event.provider}</td>
                    <td className="py-2 pe-4">
                      <Badge variant={event.status === 'failed' ? 'danger' : event.status === 'warning' ? 'warning' : 'success'}>
                        {event.status}
                      </Badge>
                    </td>
                    <td className="py-2 text-xs tabular-nums text-[#64748B]">{formatDate(event.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={recordOpen}
        onOpenChange={setRecordOpen}
        title={rtl ? 'تسجيل دفعة يدوية' : 'Record Manual Payment'}
        description={rtl ? 'إنشاء فاتورة مدفوعة وتفعيل اشتراك العيادة اختيارياً' : 'Log a cash, bank transfer, or manual payment and optionally activate the clinic subscription'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRecordOpen(false)}>{rtl ? 'إلغاء' : 'Cancel'}</Button>
            <Button
              loading={recordMutation.isPending}
              disabled={!form.clinicId || form.amount <= 0}
              onClick={() => recordMutation.mutate()}
            >
              {rtl ? 'حفظ الدفعة' : 'Save Payment'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={rtl ? 'العيادة' : 'Clinic'}>
            <Select value={form.clinicId} onChange={(e) => setForm({ ...form, clinicId: e.target.value })}>
              <option value="">{rtl ? 'اختر العيادة' : 'Select clinic'}</option>
              {data.clinics.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={rtl ? 'المبلغ (USD)' : 'Amount'}>
              <Input
                type="number"
                min={1}
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
              />
            </Field>
            <Field label={rtl ? 'طريقة الدفع' : 'Payment Method'}>
              <Select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as 'cash' | 'bank_transfer' | 'card' | 'manual' })}
              >
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card / POS</option>
                <option value="manual">Manual</option>
              </Select>
            </Field>
          </div>
          <Field label={rtl ? 'ملاحظات' : 'Note (optional)'}>
            <Input
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder={rtl ? 'مرجع التحويل البنكي أو رقم الإيصال' : 'Receipt # or transfer reference'}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-[#CBD5E1]">
            <input
              type="checkbox"
              checked={form.activateSubscription}
              onChange={(e) => setForm({ ...form, activateSubscription: e.target.checked })}
              className="h-4 w-4 accent-[#0E7A8B]"
            />
            {rtl ? 'تفعيل أو تجديد اشتراك العيادة تلقائياً لمدة ٣٠ يوماً' : 'Activate or extend clinic subscription for 30 days'}
          </label>
        </div>
      </Modal>
    </div>
  );
}
