'use client';

import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { adminFetch } from '@/lib/admin/api';
import { formatCurrency, formatDate } from '@/lib/admin/metrics';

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

const ATTEMPT_VARIANT: Record<string, 'success' | 'danger' | 'warning' | 'primary'> = {
  succeeded: 'success',
  failed: 'danger',
  pending: 'warning',
  processing: 'primary',
};

export default function PaymentsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'payments'],
    queryFn: () =>
      adminFetch<{ providers: ProviderAccount[]; attempts: PaymentAttempt[]; events: BillingEvent[] }>(
        '/api/admin/payments',
      ),
  });

  if (isLoading || !data) {
    return <div className="text-sm text-[#64748B]">Loading payments…</div>;
  }

  return (
    <div>
      <PageHeader
        title="Payments"
        description="Provider accounts, payment attempts and the billing event audit trail"
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Provider Accounts" description="Credentials stay in environment variables — never stored">
          {data.providers.length === 0 ? (
            <p className="text-sm text-[#64748B]">No provider accounts configured.</p>
          ) : (
            <ul className="space-y-3">
              {data.providers.map((p) => (
                <li key={p.id} className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#0B1526] p-3">
                  <div>
                    <p className="text-sm font-medium text-[#F1F5F9]">{p.label}</p>
                    <p className="font-mono text-xs text-[#64748B]">{p.provider}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {p.test_mode && <Badge variant="warning">test</Badge>}
                    <Badge variant={p.is_active ? 'success' : 'default'}>
                      {p.is_active ? 'active' : 'inactive'}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent Payment Attempts" className="lg:col-span-2">
          {data.attempts.length === 0 ? (
            <p className="text-sm text-[#64748B]">No payment attempts yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                  <th className="pb-2 pr-4">Amount</th>
                  <th className="pb-2 pr-4">Provider</th>
                  <th className="pb-2 pr-4">Status</th>
                  <th className="pb-2 pr-4">Reference</th>
                  <th className="pb-2">When</th>
                </tr>
              </thead>
              <tbody>
                {data.attempts.map((attempt) => (
                  <tr key={attempt.id} className="border-b border-[#1E293B]/50 last:border-0">
                    <td className="py-2.5 pr-4 font-semibold text-[#F1F5F9]">
                      {formatCurrency(attempt.amount)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-[#94A3B8]">{attempt.provider}</td>
                    <td className="py-2.5 pr-4">
                      <Badge variant={ATTEMPT_VARIANT[attempt.status] ?? 'default'}>{attempt.status}</Badge>
                      {attempt.error_message && (
                        <p className="mt-1 text-xs text-[#F87171]">{attempt.error_message}</p>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-[#64748B]">
                      {attempt.provider_payment_id ?? '—'}
                    </td>
                    <td className="py-2.5 text-xs text-[#64748B]">{formatDate(attempt.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <Card title="Billing Event Audit Trail" className="mt-4" description="Immutable log of every financial event">
        {data.events.length === 0 ? (
          <p className="text-sm text-[#64748B]">No billing events yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                <th className="pb-2 pr-4">Event</th>
                <th className="pb-2 pr-4">Message</th>
                <th className="pb-2 pr-4">Provider</th>
                <th className="pb-2 pr-4">Status</th>
                <th className="pb-2">When</th>
              </tr>
            </thead>
            <tbody>
              {data.events.map((event) => (
                <tr key={event.id} className="border-b border-[#1E293B]/50 last:border-0">
                  <td className="py-2 pr-4 font-mono text-xs text-[#94A3B8]">{event.event_type}</td>
                  <td className="py-2 pr-4 text-[#E2E8F0]">{event.message ?? '—'}</td>
                  <td className="py-2 pr-4 font-mono text-xs text-[#64748B]">{event.provider}</td>
                  <td className="py-2 pr-4">
                    <Badge variant={event.status === 'failed' ? 'danger' : event.status === 'warning' ? 'warning' : 'success'}>
                      {event.status}
                    </Badge>
                  </td>
                  <td className="py-2 text-xs text-[#64748B]">{formatDate(event.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
