'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { adminFetch } from '@/lib/admin/api';
import { formatCurrency, formatDate } from '@/lib/admin/metrics';

interface ClinicRow {
  id: string;
  name: string;
  name_ar: string | null;
  created_at: string;
  subscriptions: {
    id: string;
    status: string;
    billing_interval: string;
    current_period_end: string | null;
    trial_ends_at: string | null;
    next_payment_at: string | null;
    plans: { name: string; code: string; price_monthly: number } | null;
  }[];
}

export default function ClinicsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'clinics', search, page],
    queryFn: () =>
      adminFetch<{ data: ClinicRow[]; total: number; page: number; page_size: number }>(
        `/api/admin/clinics?search=${encodeURIComponent(search)}&page=${page}`,
      ),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <div>
      <PageHeader title="Clinics" description="All tenant clinics and their subscription state" />

      <Card className="mb-4">
        <div className="flex items-end gap-3">
          <div className="w-72">
            <Field label="Search">
              <Input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Clinic name"
              />
            </Field>
          </div>
          <span className="ml-auto text-xs text-[#64748B]">{data?.total ?? 0} clinics</span>
        </div>
      </Card>

      <Card>
        {isLoading || !data ? (
          <p className="text-sm text-[#64748B]">Loading clinics…</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-[#64748B]">No clinics found.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                <th className="pb-2 pr-4">Clinic</th>
                <th className="pb-2 pr-4">Subscription</th>
                <th className="pb-2 pr-4">Status</th>
                <th className="pb-2 pr-4">Price</th>
                <th className="pb-2">Period end</th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((clinic) => {
                const subscription = clinic.subscriptions[0];
                return (
                  <tr key={clinic.id} className="border-b border-[#1E293B]/50 last:border-0">
                    <td className="py-2.5 pr-4">
                      <p className="text-[#F1F5F9]">{clinic.name}</p>
                      <p className="text-xs text-[#64748B]">{clinic.name_ar ?? clinic.id}</p>
                    </td>
                    <td className="py-2.5 pr-4 text-[#E2E8F0]">
                      {subscription?.plans?.name ?? 'No plan'}
                      <p className="text-xs text-[#64748B]">
                        {subscription?.billing_interval ?? '—'}
                      </p>
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge variant={subscription?.status === 'active' ? 'success' : 'default'}>
                        {subscription?.status ?? 'no subscription'}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-4 text-[#E2E8F0]">
                      {formatCurrency(subscription?.plans?.price_monthly ?? 0)}/mo
                    </td>
                    <td className="py-2.5 text-xs text-[#94A3B8]">
                      {formatDate(
                        subscription?.next_payment_at ?? subscription?.current_period_end ?? subscription?.trial_ends_at,
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-[#64748B]">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
