'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { formatDate } from '@/lib/admin/metrics';
import { useAdminLanguage } from '@/app/AdminLanguageProvider';
import { useAdminRole } from '@/components/AdminShell';

interface Ticket {
  id: string;
  clinic_id: string;
  priority: string;
  status: string;
  created_at: string;
  updated_at: string;
  clinic_name: string | null;
}

interface SupportAccessRequest {
  id: string;
  clinic_id: string;
  patient_id: string;
  status: string;
  requested_categories: string[];
  expires_at: string;
  grant: { id: string; revoked_at: string | null; expires_at: string } | null;
}

const STATUS_VARIANT: Record<string, 'primary' | 'success' | 'warning' | 'danger' | 'default'> = {
  open: 'primary',
  pending: 'warning',
  resolved: 'success',
  closed: 'default',
};

export default function SupportPage() {
  const { locale } = useAdminLanguage();
  const role = useAdminRole();
  const isSupportRole = role === 'support';
  const rtl = locale === 'ar';
  const queryClient = useQueryClient();

  const [status, setStatus] = useState('');
  const [replyingTo, setReplyingTo] = useState<Ticket | null>(null);
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [targetClinic, setTargetClinic] = useState('');
  const [targetPatient, setTargetPatient] = useState('');
  const [supportReason, setSupportReason] = useState('');
  const [targetTicket, setTargetTicket] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [categories, setCategories] = useState<string[]>(['patient_demographics']);
  const [caseView, setCaseView] = useState<{ grantId: string; value: unknown } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'support', status],
    queryFn: () => adminFetch<{ data: Ticket[]; total: number }>(`/api/admin/support?status=${status}`),
  });

  const accessQuery = useQuery({
    queryKey: ['admin', 'support-access'],
    enabled: isSupportRole,
    queryFn: () => adminFetch<{
      data: SupportAccessRequest[];
      clinics: Array<{ id: string; name: string; status: string }>;
    }>('/api/admin/support-access'),
  });

  useEffect(() => {
    if (isSupportRole && !targetClinic && accessQuery.data?.clinics[0]) {
      setTargetClinic(accessQuery.data.clinics[0].id);
    }
  }, [isSupportRole, targetClinic, accessQuery.data]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin', 'support'] });

  const statusMutation = useMutation({
    mutationFn: (payload: { ticketId: string; status: string }) =>
      adminFetch('/api/admin/support', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: invalidate,
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Update failed'),
  });

  const replyMutation = useMutation({
    mutationFn: (payload: { ticketId: string; message: string }) =>
      adminFetch('/api/admin/support', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setReplyingTo(null);
      setReply('');
      setError(null);
      invalidate();
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Reply failed'),
  });

  const createAccessRequest = useMutation({
    mutationFn: () => adminFetch('/api/admin/support-access', {
      method: 'POST',
      body: JSON.stringify({
        clinic_id: targetClinic,
        patient_id: targetPatient.trim(),
        support_ticket_id: targetTicket || null,
        reason: supportReason.trim(),
        categories,
        starts_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + durationMinutes * 60_000).toISOString(),
      }),
    }),
    onSuccess: () => {
      setSupportReason('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'support-access'] });
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : (rtl ? 'تعذر إرسال طلب الوصول' : 'Could not submit access request')),
  });

  const showAuthorizedCase = async (grantId: string, patientId: string) => {
    try {
      const result = await adminFetch<{ data: unknown }>(`/api/admin/support-access/${grantId}/patients/${patientId}`);
      setCaseView({ grantId, value: result.data });
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof AdminApiError ? err.message : (rtl ? 'لا يوجد تصريح وصول نشط' : 'No active access grant'));
    }
  };

  return (
    <div>
      <PageHeader
        title={rtl ? 'الدعم الفني' : 'Support'}
        description={rtl ? 'قائمة تذاكر الدعم لجميع العيادات' : 'Ticket queue and customer assistance across all clinics'}
      />

      {error && <p className="mb-4 text-sm text-[#F87171]">{error}</p>}

      {isSupportRole && (
        <Card className="mb-4">
          <h2 className="text-base font-semibold text-[#F1F5F9]">{rtl ? 'طلب وصول دعم مؤقت' : 'Request temporary clinic support access'}</h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            {rtl
              ? 'يلزم إدخال معرّف مريض واحد. لا يتيح الطلب المعلّق أي بيانات؛ يجب أن يوافق مالك العيادة. لا تضع معلومات سريرية في سبب الطلب.'
              : 'Enter one patient ID. A pending request exposes no record data and requires clinic-owner approval. Do not include clinical details in the reason.'}
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <Field label={rtl ? 'العيادة' : 'Clinic'}>
              <Select value={targetClinic} onChange={(event) => { setTargetClinic(event.target.value); setTargetTicket(''); }}>
                <option value="">{rtl ? 'اختر عيادة' : 'Choose a clinic'}</option>
                {(accessQuery.data?.clinics ?? []).map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name} · {clinic.status}</option>)}
              </Select>
            </Field>
            <Field label={rtl ? 'تذكرة الدعم (اختياري)' : 'Support ticket (optional)'}>
              <Select value={targetTicket} onChange={(event) => setTargetTicket(event.target.value)}>
                <option value="">{rtl ? 'بدون تذكرة' : 'No ticket'} </option>
                {(data?.data ?? []).filter((ticket) => ticket.clinic_id === targetClinic).map((ticket) => (
                  <option key={ticket.id} value={ticket.id}>{ticket.id.slice(0, 8)} · {ticket.status}</option>
                ))}
              </Select>
            </Field>
            <Field label={rtl ? 'معرّف المريض' : 'Patient ID'}>
              <input value={targetPatient} onChange={(event) => setTargetPatient(event.target.value)} required className="h-10 w-full rounded-lg border border-[#334155] bg-[#0F172A] px-3 text-sm text-[#E2E8F0]" />
            </Field>
            <Field label={rtl ? 'مدة الوصول بعد الموافقة' : 'Access duration after approval'}>
              <Select value={durationMinutes} onChange={(event) => setDurationMinutes(Number(event.target.value))}>
                <option value={15}>15 {rtl ? 'دقيقة' : 'minutes'}</option>
                <option value={30}>30 {rtl ? 'دقيقة' : 'minutes'}</option>
                <option value={60}>60 {rtl ? 'دقيقة' : 'minutes'}</option>
              </Select>
            </Field>
            <div className="md:col-span-2">
              <Field label={rtl ? 'سبب الدعم' : 'Support reason'}>
                <Textarea value={supportReason} onChange={(event) => setSupportReason(event.target.value)} maxLength={500} placeholder={rtl ? 'استخدم ملخصاً تقنياً مختصراً دون بيانات مريض.' : 'Use a brief technical summary without patient data.'} />
              </Field>
            </div>
            <fieldset className="md:col-span-2">
              <legend className="mb-2 text-sm font-medium">{rtl ? 'فئات القراءة المطلوبة' : 'Requested read categories'}</legend>
              <div className="flex flex-wrap gap-3">
                {([
                  ['patient_demographics', rtl ? 'بيانات تعريفية' : 'Demographics'],
                  ['clinical_profile', rtl ? 'الملف السريري' : 'Clinical profile'],
                  ['appointments', rtl ? 'المواعيد' : 'Appointments'],
                  ['clinical_notes', rtl ? 'الملاحظات السريرية' : 'Clinical notes'],
                  ['document_metadata', rtl ? 'بيانات المستندات' : 'Document metadata'],
                ] as const).map(([value, label]) => <label key={value} className="flex items-center gap-2 text-sm text-[#CBD5E1]">
                  <input type="checkbox" checked={categories.includes(value)} onChange={(event) => setCategories((current) => event.target.checked ? [...current, value] : current.filter((item) => item !== value))} />{label}
                </label>)}
              </div>
            </fieldset>
            <div className="md:col-span-2">
              <Button
                loading={createAccessRequest.isPending}
                disabled={!targetClinic || !targetPatient.trim() || !supportReason.trim() || categories.length === 0}
                onClick={() => createAccessRequest.mutate()}
              >{rtl ? 'إرسال طلب للعيادة' : 'Send request to clinic'}</Button>
            </div>
          </div>
          {accessQuery.isLoading ? <p className="mt-4 text-sm text-[#64748B]">{rtl ? 'جارٍ التحميل…' : 'Loading…'}</p> : accessQuery.isError ? <p role="alert" className="mt-4 text-sm text-[#F87171]">{rtl ? 'تعذر تحميل طلبات الوصول' : 'Could not load access requests'}</p> : (
            <div className="mt-5 space-y-2">
              <h3 className="font-medium">{rtl ? 'طلباتك وسجلّها' : 'Your requests and status'}</h3>
              {(accessQuery.data?.data ?? []).map((item) => {
                const grant = item.grant;
                return <div key={item.id} className="rounded-lg border border-[#334155] p-3 text-sm">
                <p className="font-medium">{item.status} · {item.clinic_id} · patient {item.patient_id}</p>
                <p className="mt-1 text-[#94A3B8]">{item.requested_categories.join(', ')} · expires {formatDate(item.expires_at)}</p>
                {grant && !grant.revoked_at && new Date(grant.expires_at).getTime() > Date.now() && (
                  <Button size="sm" className="mt-2" onClick={() => showAuthorizedCase(grant.id, item.patient_id)}>
                    {rtl ? 'عرض الحالة بتصريح نشط' : 'View case under active grant'}
                  </Button>
                )}
              </div>;
              })}
            </div>
          )}
          {caseView && <section className="mt-4 rounded-lg border border-amber-700 p-3" aria-live="polite">
            <h3 className="font-medium">{rtl ? 'بيانات الحالة المصرح بها' : 'Authorized case data'}</h3>
            <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(caseView.value, null, 2)}</pre>
            <Button variant="secondary" size="sm" className="mt-2" onClick={() => setCaseView(null)}>{rtl ? 'إخفاء البيانات' : 'Hide case data'}</Button>
          </section>}
        </Card>
      )}

      <Card className="mb-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="w-full sm:w-56">
            <Field label={rtl ? 'تصفية حسب الحالة' : 'Filter by status'}>
              <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">{rtl ? 'الكل' : 'All'}</option>
                <option value="open">{rtl ? 'مفتوحة' : 'Open'}</option>
                <option value="pending">{rtl ? 'قيد الانتظار' : 'Pending'}</option>
                <option value="resolved">{rtl ? 'تم الحل' : 'Resolved'}</option>
                <option value="closed">{rtl ? 'مغلقة' : 'Closed'}</option>
              </Select>
            </Field>
          </div>
          <span className="text-xs tabular-nums text-[#64748B]">
            {data?.total ?? 0} {rtl ? 'تذكرة' : 'tickets'}
          </span>
        </div>
      </Card>

      <Card>
        {isLoading || !data ? (
          <p className="text-sm text-[#64748B]">{rtl ? 'جاري تحميل التذاكر…' : 'Loading tickets…'}</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-[#64748B]">{rtl ? 'لا توجد تذاكر.' : 'No tickets.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-start text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                  <th className="pb-2 pe-4">{rtl ? 'التذكرة' : 'Ticket'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'العيادة' : 'Clinic'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'الأولوية' : 'Priority'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'الحالة' : 'Status'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'التحديث' : 'Updated'}</th>
                  <th className="pb-2 text-end">{rtl ? 'الإجراءات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((ticket) => (
                  <tr key={ticket.id} className="border-b border-[#1E293B]/50 last:border-0">
                    <td className="py-2.5 pe-4">
                      <p className="font-mono text-xs text-[#F1F5F9]">#{ticket.id.slice(0, 8)}</p>
                    </td>
                    <td className="py-2.5 pe-4 text-[#E2E8F0]">{ticket.clinic_name ?? '—'}</td>
                    <td className="py-2.5 pe-4">
                      <Badge variant={ticket.priority === 'urgent' ? 'danger' : ticket.priority === 'high' ? 'warning' : 'default'}>
                        {ticket.priority}
                      </Badge>
                    </td>
                    <td className="py-2.5 pe-4">
                      <Badge variant={STATUS_VARIANT[ticket.status] ?? 'default'}>{ticket.status}</Badge>
                    </td>
                    <td className="py-2.5 pe-4 text-xs tabular-nums text-[#64748B]">{formatDate(ticket.updated_at)}</td>
                    <td className="py-2.5 text-end">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => { setReplyingTo(ticket); setReply(''); }}>
                          {rtl ? 'رد' : 'Reply'}
                        </Button>
                        {ticket.status !== 'resolved' ? (
                          <Button size="sm" variant="outline" onClick={() => statusMutation.mutate({ ticketId: ticket.id, status: 'resolved' })}>
                            {rtl ? 'حل' : 'Resolve'}
                          </Button>
                        ) : (
                          <Button size="sm" variant="ghost" onClick={() => statusMutation.mutate({ ticketId: ticket.id, status: 'closed' })}>
                            {rtl ? 'إغلاق' : 'Close'}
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

      <Modal
        open={replyingTo !== null}
        onOpenChange={() => setReplyingTo(null)}
        title={replyingTo ? `${rtl ? 'تذكرة' : 'Ticket'} #${replyingTo.id.slice(0, 8)}` : (rtl ? 'رد' : 'Reply')}
        description={`${rtl ? 'الرد كفريق المنصة — ' : 'Replying as platform staff — '}${replyingTo?.clinic_name ?? ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReplyingTo(null)}>{rtl ? 'إغلاق' : 'Close'}</Button>
            <Button
              loading={replyMutation.isPending}
              disabled={reply.trim().length === 0}
              onClick={() => replyingTo && replyMutation.mutate({ ticketId: replyingTo.id, message: reply })}
            >
              {rtl ? 'إرسال الرد' : 'Send reply'}
            </Button>
          </>
        }
      >
        <Field label={rtl ? 'الرسالة' : 'Message'}>
          <Textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder={rtl ? 'اكتب ردك هنا…' : 'Type your reply…'} />
        </Field>
      </Modal>
    </div>
  );
}
