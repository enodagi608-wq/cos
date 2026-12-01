'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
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
import { useAdminLanguage } from '@/app/AdminLanguageProvider';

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
  const { locale } = useAdminLanguage();
  const rtl = locale === 'ar';

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => adminFetch<OverviewData>('/api/admin/overview'),
  });

  if (isLoading || !data) {
    return <div className="text-sm text-[#64748B]">{rtl ? 'جاري التحميل…' : 'Loading overview…'}</div>;
  }

  const severityVariant = (severity: string) => {
    if (severity === 'error' || severity === 'critical') return 'danger';
    if (severity === 'warning') return 'warning';
    if (severity === 'info') return 'primary';
    return 'default';
  };

  return (
    <div>
      <PageHeader
        title={rtl ? 'نظرة عامة على المنصة' : 'Platform Overview'}
        description={rtl ? 'ملخص الإيرادات وصحة الاشتراكات لجميع العيادات' : 'Revenue, billing health, and operations across all clinics'}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/clinics"
              className="inline-flex h-9 items-center rounded-lg bg-[#0E7A8B] px-3.5 text-xs font-medium text-white hover:bg-[#0B5E6B]"
            >
              {rtl ? 'إدارة العيادات' : 'Manage Clinics'}
            </Link>
            <Link
              href="/payments"
              className="inline-flex h-9 items-center rounded-lg border border-[#334155] bg-[#1E293B] px-3.5 text-xs font-medium text-[#E2E8F0] hover:bg-[#293548]"
            >
              {rtl ? 'المدفوعات' : 'Payments'}
            </Link>
            <Link
              href="/support"
              className="inline-flex h-9 items-center rounded-lg border border-[#334155] bg-[#1E293B] px-3.5 text-xs font-medium text-[#E2E8F0] hover:bg-[#293548]"
            >
              {rtl ? 'التذاكر' : 'Support Queue'}
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={rtl ? 'الإيراد الشهري المتكرر' : 'Monthly Recurring Revenue'}
          value={formatCurrency(data.revenue.mrr)}
          icon={<DollarSign className="h-4 w-4" />}
          hint={`ARR ${formatCurrency(data.revenue.arr)}`}
        />
        <StatCard
          label={rtl ? 'تحصيل هذا الشهر' : 'Collected This Month'}
          value={formatCurrency(data.revenue.collectedThisMonth)}
          icon={<Wallet className="h-4 w-4" />}
        />
        <StatCard
          label={rtl ? 'الاشتراكات النشطة' : 'Active Subscriptions'}
          value={String(data.counts.active)}
          icon={<TrendingUp className="h-4 w-4" />}
          hint={`${data.counts.clinics} ${rtl ? 'عيادة' : 'clinics total'}`}
        />
        <StatCard
          label={rtl ? 'الفترات التجريبية' : 'Trials Active'}
          value={String(data.counts.trial)}
          icon={<Timer className="h-4 w-4" />}
          hint={`${data.counts.trialsEndingNext7d} ${rtl ? 'تنتهي خلال ٧ أيام' : 'ending within 7 days'}`}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card
          title={rtl ? 'الإيرادات المحصلة' : 'Revenue Collected'}
          description={rtl ? 'الفواتير المدفوعة في آخر ٦ أشهر' : 'Paid invoices, last 6 months'}
          className="lg:col-span-2"
        >
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={data.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="revenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0E7A8B" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#0E7A8B" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
              <XAxis dataKey="label" stroke="#64748B" fontSize={12} />
              <YAxis stroke="#64748B" fontSize={12} tickFormatter={(v: number) => `$${v}`} />
              <Tooltip
                contentStyle={{ background: '#111B30', border: '1px solid #1E293B', borderRadius: 8 }}
                labelStyle={{ color: '#94A3B8' }}
                formatter={(value: number) => [formatCurrency(value), rtl ? 'المحصل' : 'Collected']}
              />
              <Area type="monotone" dataKey="collected" stroke="#3FA7B6" fill="url(#revenue)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        <div className="space-y-4">
          <Card title={rtl ? 'صحة المنصة' : 'Health'} description={rtl ? 'حالات تحتاج متابعة' : 'Attention required'}>
            <ul className="space-y-3 text-sm">
              <li className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#94A3B8]">
                  <AlertTriangle className="h-4 w-4 text-[#FBBF24]" /> {rtl ? 'متأخرة / معلقة' : 'Past due / suspended'}
                </span>
                <span className="font-semibold tabular-nums text-[#F1F5F9]">{data.counts.pastDue}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#94A3B8]">
                  <XCircle className="h-4 w-4 text-[#F87171]" /> {rtl ? 'ملغاة / منتهية' : 'Cancelled / expired'}
                </span>
                <span className="font-semibold tabular-nums text-[#F1F5F9]">{data.counts.cancelled}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#94A3B8]">
                  <CreditCard className="h-4 w-4 text-[#3FA7B6]" /> {rtl ? 'تجديدات خلال ٧ أيام' : 'Renewals next 7 days'}
                </span>
                <span className="font-semibold tabular-nums text-[#F1F5F9]">{data.counts.renewalsNext7d}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#94A3B8]">
                  <Building2 className="h-4 w-4 text-[#4ADE80]" /> {rtl ? 'مغادرة هذا الشهر' : 'Churned this month'}
                </span>
                <span className="font-semibold tabular-nums text-[#F1F5F9]">{data.counts.churnedThisMonth}</span>
              </li>
            </ul>
          </Card>
        </div>
      </div>

      <Card title={rtl ? 'أحدث أحداث المنصة' : 'Recent Platform Events'} className="mt-4">
        {data.recentEvents.length === 0 ? (
          <p className="text-sm text-[#64748B]">{rtl ? 'لا توجد أحداث مسجلة بعد.' : 'No platform events recorded yet.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-start text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                  <th className="pb-2 pe-4">{rtl ? 'النوع' : 'Type'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'الأهمية' : 'Severity'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'معرّف العيادة' : 'Clinic ID'}</th>
                  <th className="pb-2">{rtl ? 'التوقيت' : 'When'}</th>
                </tr>
              </thead>
              <tbody>
                {data.recentEvents.map((event) => (
                  <tr key={event.id} className="border-b border-[#1E293B]/50 last:border-0">
                    <td className="py-2 pe-4 font-mono text-xs text-[#94A3B8]">{event.event_type}</td>
                    <td className="py-2 pe-4">
                      <Badge variant={severityVariant(event.severity)}>{event.severity}</Badge>
                    </td>
                    <td className="py-2 pe-4 font-mono text-xs text-[#94A3B8]">{event.clinic_id ?? '—'}</td>
                    <td className="py-2 text-xs tabular-nums text-[#64748B]">{formatDate(event.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
