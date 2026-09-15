'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { useState } from 'react';

interface FeatureFlag {
  id: string;
  key: string;
  label: string;
  description: string | null;
  enabled: boolean;
  rollout_percent: number;
  updated_at: string | null;
}

export default function FlagsPage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'flags'],
    queryFn: () => adminFetch<{ data: FeatureFlag[] }>('/api/admin/flags'),
  });

  const mutation = useMutation({
    mutationFn: (payload: { id: string; rollout_percent: number; is_enabled?: boolean }) =>
      adminFetch('/api/admin/flags', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'flags'] });
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Update failed'),
  });

  return (
    <div>
      <PageHeader title="Feature Flags" description="Roll out features gradually with percentage-based release" />

      {error && <p className="mb-4 text-sm text-[#F87171]">{error}</p>}

      <Card>
        {isLoading || !data ? (
          <p className="text-sm text-[#64748B]">Loading flags…</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-[#64748B]">No feature flags.</p>
        ) : (
          <div className="space-y-3">
            {data.data.map((flag) => (
              <div key={flag.id} className="flex items-center gap-4 rounded-lg border border-[#1E293B] bg-[#0B1526] p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-sm text-[#F1F5F9]">{flag.key}</p>
                  {flag.description && <p className="mt-0.5 text-xs text-[#64748B]">{flag.description}</p>}
                </div>
                <Badge variant={flag.enabled ? 'success' : 'default'}>
                  {flag.enabled ? 'enabled' : 'disabled'}
                </Badge>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={flag.rollout_percent}
                    disabled={!flag.enabled}
                    onChange={(e) =>
                      mutation.mutate({ id: flag.id, rollout_percent: Number(e.target.value) })
                    }
                    className="w-32 accent-[#3B82F6]"
                  />
                  <span className="w-10 text-xs text-[#94A3B8]">{flag.rollout_percent}%</span>
                </div>
                <button
                  onClick={() =>
                    mutation.mutate({ id: flag.id, rollout_percent: flag.rollout_percent, is_enabled: !flag.enabled })
                  }
                  className={`relative h-6 w-11 rounded-full transition-colors ${flag.enabled ? 'bg-[#22C55E]' : 'bg-[#334155]'}`}
                  aria-label={`Toggle ${flag.key}`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${flag.enabled ? 'translate-x-[22px]' : 'translate-x-0.5'}`}
                  />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
