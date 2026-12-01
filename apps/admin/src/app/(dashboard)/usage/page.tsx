'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, StatCard } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Field';
import { adminFetch } from '@/lib/admin/api';
import { formatDate } from '@/lib/admin/metrics';

interface UsageRow {
  id: string;
  clinic_id: string;
  counter_type: string;
  counter_label: string;
  period_start: string;
  period_end: string;
  quantity: number;
  max_value: number | null;
}

export default function UsagePage() {
  const [clinicId, setClinicId] = useState('');
  const [type, setType] = useState('');
  const [days, setDays] = useState('30');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'usage', clinicId, type, days],
    queryFn: () =>
      adminFetch<{ data: UsageRow[]; types: string[] }>(
        `/api/admin/usage?clinic_id=${clinicId}&type=${type}&days=${days}`,
      ),
  });

  const totals: Record<string, { current: number; max: number | null }> = {};
  for (const row of data?.data ?? []) {
    const t = (totals[row.counter_type] ??= { current: 0, max: null });
    t.current += row.quantity;
    if (row.max_value != null) t.max = Math.max(t.max ?? 0, row.max_value);
  }

  const usageRatio = (row: UsageRow) =>
    row.max_value && row.max_value > 0 ? Math.min(100, (row.quantity / row.max_value) * 100) : null;

  return (
    <div>
      <PageHeader title="Usage" description="Quota consumption across clinics (rolling periods)" />

      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-64">
            <Field label="Clinic ID">
              <Input value={clinicId} onChange={(e) => setClinicId(e.target.value)} placeholder="UUID (optional)" />
            </Field>
          </div>
          <div className="w-full sm:w-48">
            <Field label="Counter type">
              <Select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">All types</option>
                {data?.types.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="w-full sm:w-40">
            <Field label="Window (days)">
              <Select value={days} onChange={(e) => setDays(e.target.value)}>
                {['7', '30', '90', '365'].map((d) => (
                  <option key={d} value={d}>{d} days</option>
                ))}
              </Select>
            </Field>
          </div>
        </div>
      </Card>

      <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {Object.entries(totals).map(([typeName, t]) => (
          <StatCard
            key={typeName}
            label={typeName}
            value={String(t.current)}
            hint={t.max != null ? `quota ${t.max}` : 'unlimited'}
          />
        ))}
      </div>

      <Card>
        {isLoading || !data ? (
          <p className="text-sm text-[#64748B]">Loading usage…</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-[#64748B]">No usage counters in this window.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-start text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                  <th className="pb-2 pe-4">Clinic</th>
                  <th className="pb-2 pe-4">Counter</th>
                  <th className="pb-2 pe-4">Value</th>
                  <th className="pb-2 pe-4">Quota</th>
                  <th className="pb-2 pe-4">Consumed</th>
                  <th className="pb-2">Period</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((row) => {
                  const ratio = usageRatio(row);
                  return (
                    <tr key={row.id} className="border-b border-[#1E293B]/50 last:border-0">
                      <td className="py-2.5 pe-4 font-mono text-xs text-[#94A3B8]">{row.clinic_id.slice(0, 8)}…</td>
                      <td className="py-2.5 pe-4 text-[#E2E8F0]">{row.counter_label}</td>
                      <td className="py-2.5 pe-4 font-semibold tabular-nums text-[#F1F5F9]">{row.quantity}</td>
                      <td className="py-2.5 pe-4 tabular-nums text-[#94A3B8]">{row.max_value ?? '∞'}</td>
                      <td className="py-2.5 pe-4">
                        {ratio == null ? (
                          <span className="text-xs text-[#64748B]">—</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#1E293B]">
                              <div
                                className={`h-full rounded-full ${ratio >= 90 ? 'bg-[#EF4444]' : ratio >= 70 ? 'bg-[#F59E0B]' : 'bg-[#0E7A8B]'}`}
                                style={{ width: `${ratio}%` }}
                              />
                            </div>
                            <span className="text-xs tabular-nums text-[#64748B]">{Math.round(ratio)}%</span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 text-xs tabular-nums text-[#64748B]">
                        {formatDate(row.period_start)} → {formatDate(row.period_end)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
