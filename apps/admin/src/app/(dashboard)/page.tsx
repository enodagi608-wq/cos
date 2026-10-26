'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  CreditCard,
  Timer,
  AlertTriangle,
  TrendingUp,
  DollarSign,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, StatCard } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { adminFetch } from '@/lib/admin/api';
import { formatCurrency, formatDate } from '@/lib/admin/metrics';

interface OverviewData {
  counts: {
    clinics: number;
    active: number;
    trial: number;
    pastDue: number;
    cancelled: number;
    churnedThisMonth: number;
    renewalsNext7d: number;
    trialsEndingNext7d: number;
  };
  revenue: { mrr: number; arr: number; collectedThisMonth: number };
  series: { month: string; label: string; collected: number }[];
  recentEvents: {
    id: string;
    event_type: string;
    severity: string;
    clinic_id: string | null;
    created_at: string;
  }[];
}

export default function OverviewPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => adminFetch<OverviewData>('/api/admin/overview'),
  });

  if (isLoading || !data) {
    return <div className="text-sm text-[#64748B]">Loading overview…</div>;
  }

  const severityVariant = (severity: string) => {
    if (severity === 'error' || severity === 'critical') return 'danger';
    if (severity === 'warning') return 'warning';
    if (severity === 'info') return 'primary';
    return 'default';
  };

  return (
    <div>
      <PageHeader title="Platform Overview" description="Revenue and subscription health across all clinics" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Monthly Recurring Revenue" value={formatCurrency(data.revenue.mrr)} icon={<DollarSign className="h-4 w-4" />} hint={`ARR ${formatCurrency(data.revenue.arr)}`} />
        <StatCard label="Collected This Month" value={formatCurrency(data.revenue.collectedThisMonth)} icon={<Wallet className="h-4 w-4" />} />
        <StatCard label="Active Subscriptions" value={String(data.counts.active)} icon={<TrendingUp className="h-4 w-4" />} hint={`${data.counts.clinics} clinics total`} />
        <StatCard label="Trials Active" value={String(data.counts.trial)} icon={<Timer className="h-4 w-4" />} hint={`${data.counts.trialsEndingNext7d} ending within 7 days`} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Revenue Collected" description="Paid invoices, last 6 months" className="lg:col-span-2">
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={data.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="revenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
              <XAxis dataKey="label" stroke="#64748B" fontSize={12} />
              <YAxis stroke="#64748B" fontSize={12} tickFormatter={(v: number) => `$${v}`} />
              <Tooltip
                contentStyle={{ background: '#111B30', border: '1px solid #1E293B', borderRadius: 8 }}
                labelStyle={{ color: '#94A3B8' }}
                formatter={(value: number) => [formatCurrency(value), 'Collected']}
              />
              <Area type="monotone" dataKey="collected" stroke="#3B82F6" fill="url(#revenue)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        <div className="space-y-4">
          <Card title="Health" description="Attention required">
            <ul className="space-y-3 text-sm">
              <li className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#94A3B8]">
                  <AlertTriangle className="h-4 w-4 text-[#FBBF24]" /> Past due / suspended
                </span>
                <span className="font-semibold text-[#F1F5F9]">{data.counts.pastDue}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#94A3B8]">
                  <XCircle className="h-4 w-4 text-[#F87171]" /> Cancelled / expired
                </span>
                <span className="font-semibold text-[#F1F5F9]">{data.counts.cancelled}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#94A3B8]">
                  <CreditCard className="h-4 w-4 text-[#60A5FA]" /> Renewals next 7 days
                </span>
                <span className="font-semibold text-[#F1F5F9]">{data.counts.renewalsNext7d}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#94A3B8]">
                  <Building2 className="h-4 w-4 text-[#4ADE80]" /> Churned this month
                </span>
                <span className="font-semibold text-[#F1F5F9]">{data.counts.churnedThisMonth}</span>
              </li>
            </ul>
          </Card>
        </div>
      </div>

      <Card title="Recent Platform Events" className="mt-4">
        {data.recentEvents.length === 0 ? (
          <p className="text-sm text-[#64748B]">No platform events recorded yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                <th className="pb-2 pr-4">Type</th>
                <th className="pb-2 pr-4">Severity</th>
                <th className="pb-2 pr-4">Clinic ID</th>
                <th className="pb-2">When</th>
              </tr>
            </thead>
            <tbody>
              {data.recentEvents.map((event) => (
                <tr key={event.id} className="border-b border-[#1E293B]/50 last:border-0">
                  <td className="py-2 pr-4 font-mono text-xs text-[#94A3B8]">{event.event_type}</td>
                  <td className="py-2 pr-4">
                    <Badge variant={severityVariant(event.severity)}>{event.severity}</Badge>
                  </td>
                  <td className="py-2 pr-4 font-mono text-xs text-[#94A3B8]">{event.clinic_id ?? '—'}</td>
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
