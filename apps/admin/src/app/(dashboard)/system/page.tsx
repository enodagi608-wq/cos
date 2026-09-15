'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { formatDate } from '@/lib/admin/metrics';

interface SystemComponent {
  id: string;
  component: string;
  status: string;
  message: string | null;
  ends_at: string | null;
  updated_at: string;
}

interface PlatformEvent {
  id: string;
  event_type: string;
  severity: string;
  message: string | null;
  created_at: string;
}

interface ImpersonationSession {
  id: string;
  admin_user_id: string;
  target_user_id: string;
  clinic_id: string | null;
  reason: string | null;
  started_at: string;
  ended_at: string | null;
}

const STATUS_VARIANT: Record<string, 'success' | 'warning' | 'danger' | 'primary'> = {
  operational: 'success',
  degraded: 'warning',
  maintenance: 'primary',
  outage: 'danger',
};

export default function SystemPage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [maintenance, setMaintenance] = useState(false);
  const [impersonateOpen, setImpersonateOpen] = useState(false);
  const [componentForm, setComponentForm] = useState({ component: 'core', status: 'maintenance', message: '', expected_resolution: '' });
  const [targetUserId, setTargetUserId] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'system'],
    queryFn: () =>
      adminFetch<{ components: SystemComponent[]; events: PlatformEvent[]; sessions: ImpersonationSession[] }>(
        '/api/admin/system',
      ),
  });

  const maintenanceMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      adminFetch('/api/admin/system', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setMaintenance(false);
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'system'] });
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Update failed'),
  });

  const impersonateMutation = useMutation({
    mutationFn: (payload: { targetUserId: string; action: 'start' | 'end' }) =>
      adminFetch('/api/admin/system', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setImpersonateOpen(false);
      setTargetUserId('');
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'system'] });
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Impersonation failed'),
  });

  const activeSession = data?.sessions.find((s) => !s.ended_at);

  return (
    <div>
      <PageHeader
        title="System"
        description="Component status, maintenance windows, impersonation and platform events"
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setMaintenance(true)}>Set maintenance</Button>
            <Button onClick={() => setImpersonateOpen(true)}>
              <ShieldAlert className="mr-2 h-4 w-4" /> Impersonate
            </Button>
          </div>
        }
      />

      {error && <p className="mb-4 text-sm text-[#F87171]">{error}</p>}

      <Card title="Component Status">
        {isLoading || !data ? (
          <p className="text-sm text-[#64748B]">Loading system status…</p>
        ) : data.components.length === 0 ? (
          <p className="text-sm text-[#64748B]">No components tracked.</p>
        ) : (
          <ul className="space-y-3">
            {data.components.map((component) => (
              <li key={component.id} className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#0B1526] p-3">
                <div>
                  <p className="font-mono text-sm text-[#F1F5F9]">{component.component}</p>
                  {component.message && <p className="text-xs text-[#94A3B8]">{component.message}</p>}
                  {component.ends_at && (
                    <p className="text-xs text-[#64748B]">Expected resolution: {formatDate(component.ends_at)}</p>
                  )}
                </div>
                <Badge variant={STATUS_VARIANT[component.status] ?? 'default'}>{component.status}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Impersonation Sessions" description="Fully audited in data_access_logs">
          {isLoading || !data || data.sessions.length === 0 ? (
            <p className="text-sm text-[#64748B]">No impersonation sessions.</p>
          ) : (
            <ul className="space-y-2">
              {data.sessions.slice(0, 10).map((session) => (
                <li key={session.id} className="flex items-center justify-between text-sm">
                  <span className="font-mono text-xs text-[#94A3B8]">
                    {session.target_user_id.slice(0, 8)}…
                  </span>
                  <Badge variant={session.ended_at ? 'default' : 'danger'}>
                    {session.ended_at ? 'ended' : 'active'}
                  </Badge>
                  <span className="text-xs text-[#64748B]">{formatDate(session.started_at)}</span>
                </li>
              ))}
            </ul>
          )}
          {activeSession && (
            <Button
              size="sm"
              variant="danger"
              className="mt-4"
              onClick={() => impersonateMutation.mutate({ targetUserId: activeSession.target_user_id, action: 'end' })}
            >
              End active session
            </Button>
          )}
        </Card>

        <Card title="Platform Events" description="Observability log">
          {isLoading || !data || data.events.length === 0 ? (
            <p className="text-sm text-[#64748B]">No platform events.</p>
          ) : (
            <ul className="max-h-80 space-y-2 overflow-y-auto">
              {data.events.map((event) => (
                <li key={event.id} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-[#94A3B8]">{event.event_type}</p>
                    <p className="truncate text-xs text-[#E2E8F0]">{event.message ?? '—'}</p>
                  </div>
                  <Badge
                    variant={
                      event.severity === 'critical' || event.severity === 'error'
                        ? 'danger'
                        : event.severity === 'warning'
                          ? 'warning'
                          : 'primary'
                    }
                  >
                    {event.severity}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Modal
        open={maintenance}
        onOpenChange={setMaintenance}
        title="Maintenance window"
        description="Set a component into maintenance or back to operational."
        footer={
          <>
            <Button variant="secondary" onClick={() => setMaintenance(false)}>Close</Button>
            <Button
              loading={maintenanceMutation.isPending}
              onClick={() =>
                maintenanceMutation.mutate({
                  ...componentForm,
                  status: componentForm.status,
                  expected_resolution: componentForm.expected_resolution || null,
                })
              }
            >
              Apply
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Component">
            <Select value={componentForm.component} onChange={(e) => setComponentForm({ ...componentForm, component: e.target.value })}>
              <option value="core">core</option>
              <option value="billing">billing</option>
              <option value="whatsapp">whatsapp</option>
              <option value="email">email</option>
              <option value="sms">sms</option>
              <option value="storage">storage</option>
              <option value="ai">ai</option>
            </Select>
          </Field>
          <Field label="Status">
            <Select value={componentForm.status} onChange={(e) => setComponentForm({ ...componentForm, status: e.target.value })}>
              <option value="operational">Operational</option>
              <option value="degraded">Degraded</option>
              <option value="maintenance">Maintenance</option>
              <option value="outage">Outage</option>
            </Select>
          </Field>
          <Field label="Message">
            <Input value={componentForm.message} onChange={(e) => setComponentForm({ ...componentForm, message: e.target.value })} />
          </Field>
          <Field label="Expected resolution (optional)">
            <Input
              type="datetime-local"
              value={componentForm.expected_resolution}
              onChange={(e) => setComponentForm({ ...componentForm, expected_resolution: e.target.value })}
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={impersonateOpen}
        onOpenChange={setImpersonateOpen}
        title="Impersonate user"
        description="Starts a fully audited impersonation session. All access is written to data_access_logs."
        footer={
          <>
            <Button variant="secondary" onClick={() => setImpersonateOpen(false)}>Close</Button>
            <Button
              variant="danger"
              loading={impersonateMutation.isPending}
              disabled={targetUserId.trim().length === 0}
              onClick={() => impersonateMutation.mutate({ targetUserId: targetUserId.trim(), action: 'start' })}
            >
              Start impersonation
            </Button>
          </>
        }
      >
        <Field label="Target user ID">
          <Input value={targetUserId} onChange={(e) => setTargetUserId(e.target.value)} placeholder="UUID" />
        </Field>
      </Modal>
    </div>
  );
}
