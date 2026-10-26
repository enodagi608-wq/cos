'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useLocale } from 'next-intl';
import { useAuth } from '@/providers/AuthProvider';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Link } from '@/lib/i18n/config';

type SupportRequestRow = {
  id: string;
  patient_id: string | null;
  support_ticket_id: string | null;
  reason: string;
  requested_categories: string[];
  status: string;
  expires_at: string;
};
type SupportGrantRow = { id: string; categories: string[]; expires_at: string; revoked_at: string | null };
type SupportHistoryRow = { id: string; event_type: string; categories: string[] | null; created_at: string };
type StaffRow = { user_id: string; role: string; is_owner: boolean; status: string };
type DeletionRequestRow = {
  id: string;
  status: string;
  requested_at: string;
  progress: { stage?: string } | null;
  retention_summary: { verified?: boolean; retained_categories?: string[] } | null;
};
type PrivacyState = {
  support?: { requests: SupportRequestRow[]; grants: SupportGrantRow[]; history: SupportHistoryRow[]; staff: StaffRow[] };
  deletion?: { requests: DeletionRequestRow[]; history: Array<{ id: string; event_type: string; created_at: string }> };
};

const en = {
  title: 'Privacy and data controls', subtitle: 'Control support access, export clinic records, and request account deletion.',
  loading: 'Loading privacy controls…', ownerOnly: 'Only the clinic owner can use these controls.', encryption: 'Encryption and recovery', notEnabled: 'Client-side encryption and clinic recovery keys are not configured.', serverReadable: 'Clinic and patient data stored by COS is server-readable. Platform role separation and RLS reduce ordinary access, but do not make the platform operator cryptographically unable to decrypt this data.',
  support: 'Temporary support access', staff: 'Clinic staff roles', staffEmpty: 'No active clinic memberships were returned.', noSupport: 'There are no support requests.', approve: 'Approve', reject: 'Reject', revoke: 'Revoke access', expires: 'Expires', scope: 'Requested categories', patientScope: 'Patient ID in scope', readOnly: 'Read only', ticket: 'Ticket', history: 'Access history', noHistory: 'No recorded access events.',
  export: 'Clinic data export', exportDesc: 'Downloads an owner-authorized snapshot as JSON or CSV. The manifest lists included tables, exclusions, and truncation. Original files, message bodies, operational logs, and backup copies are excluded.', format: 'Format', json: 'JSON', csv: 'CSV', download: 'Create and download export', exportNote: 'Reauthentication is required. Up to 1,000 rows per table are included; query failures and truncation are reported in the export manifest.',
  deletion: 'Request clinic deletion', deletionDesc: 'This request does not immediately delete data. It starts a legal and retention review. Existing bookings, staff and patient access, notifications, integrations, subscriptions, and legal retention obligations must be reviewed.', clinicName: 'Type the clinic name to confirm', reason: 'Reason', closure: 'Clinic closure', providerChange: 'Changing provider', other: 'Other', confirm: 'Submit deletion request', noDeletion: 'No deletion request has been submitted.', pending: 'Pending legal review', blocked: 'Blocked', processing: 'Processing', completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled', retry_wait: 'Retry scheduled', requestHistory: 'Deletion request status', progress: 'Progress', retained: 'Retention summary', noErase: 'COS backup and third-party purge schedules have not been verified. This page does not promise immediate or complete erasure from backups.',
  error: 'The request could not be completed. Please try again.', saved: 'Request submitted.', loadingError: 'Could not load privacy status.', denied: 'Owner access is required.', back: 'Back to settings',
};
const ar: typeof en = {
  title: 'الخصوصية والتحكم بالبيانات', subtitle: 'تحكّم بوصول الدعم، وصدّر سجلات العيادة، واطلب حذف الحساب.',
  loading: 'جارٍ تحميل إعدادات الخصوصية…', ownerOnly: 'هذه الإعدادات متاحة لمالك العيادة فقط.', encryption: 'التشفير والاسترداد', notEnabled: 'التشفير على جهاز المستخدم ومفاتيح استرداد العيادة غير مُعدّة.', serverReadable: 'البيانات المخزنة للعيادة والمرضى قابلة للقراءة على الخادم. فصل صلاحيات المنصة وسياسات RLS تحدّ من الوصول الاعتيادي، لكنها لا تجعل مشغّل المنصة عاجزاً تشفيرياً عن فك تشفير هذه البيانات.',
  support: 'وصول دعم مؤقت', staff: 'أدوار طاقم العيادة', staffEmpty: 'لم يتم العثور على عضويات نشطة.', noSupport: 'لا توجد طلبات دعم.', approve: 'موافقة', reject: 'رفض', revoke: 'إلغاء الوصول', expires: 'ينتهي', scope: 'الفئات المطلوبة', patientScope: 'معرّف المريض ضمن النطاق', readOnly: 'للقراءة فقط', ticket: 'التذكرة', history: 'سجل الوصول', noHistory: 'لا توجد أحداث وصول مسجلة.',
  export: 'تصدير بيانات العيادة', exportDesc: 'ينزّل نسخة يصرّح بها المالك بصيغة JSON أو CSV. يوضح البيان الجداول المشمولة والاستثناءات والاقتطاع. لا تُضمّن الملفات الأصلية أو الرسائل أو سجلات التشغيل أو النسخ الاحتياطية.', format: 'الصيغة', json: 'JSON', csv: 'CSV', download: 'إنشاء التصدير وتنزيله', exportNote: 'يتطلب الأمر إعادة المصادقة. يشمل التصدير حتى ١٬٠٠٠ صف لكل جدول، وتُذكر أخطاء الاستعلام والاقتطاع في البيان.',
  deletion: 'طلب حذف العيادة', deletionDesc: 'لا يحذف هذا الطلب البيانات فوراً، بل يبدأ مراجعة قانونية ومراجعة للاحتفاظ. يجب مراجعة الحجوزات الحالية ووصول الطاقم والمرضى والإشعارات والتكاملات والاشتراكات والالتزامات القانونية للاحتفاظ.', clinicName: 'اكتب اسم العيادة للتأكيد', reason: 'السبب', closure: 'إغلاق العيادة', providerChange: 'تغيير المزوّد', other: 'سبب آخر', confirm: 'إرسال طلب الحذف', noDeletion: 'لم يتم إرسال طلب حذف.', pending: 'بانتظار المراجعة القانونية', blocked: 'متوقف', processing: 'قيد المعالجة', completed: 'مكتمل', rejected: 'مرفوض', cancelled: 'ملغى', retry_wait: 'تمت جدولة إعادة المحاولة', requestHistory: 'حالة طلب الحذف', progress: 'التقدم', retained: 'ملخص البيانات المحتفظ بها', noErase: 'لم يتم التحقق من جداول حذف النسخ الاحتياطية والجهات الخارجية لدى COS. لا تَعِد هذه الصفحة بمحو فوري أو كامل من النسخ الاحتياطية.',
  error: 'تعذّر إكمال الطلب. حاول مرة أخرى.', saved: 'تم إرسال الطلب.', loadingError: 'تعذّر تحميل حالة الخصوصية.', denied: 'يتطلب ذلك صلاحية مالك العيادة.', back: 'العودة إلى الإعدادات',
};

function labelForStatus(status: string, rtl: boolean) {
  const text = rtl ? ar : en;
  return (text as Record<string, string>)[status] ?? status;
}

export default function ClinicPrivacyPage() {
  const locale = useLocale();
  const rtl = locale === 'ar';
  const t = rtl ? ar : en;
  const { profile } = useAuth();
  const [clinicName, setClinicName] = useState('');
  const [state, setState] = useState<PrivacyState>({});
  const [format, setFormat] = useState<'json' | 'csv'>('json');
  const [reason, setReason] = useState('clinic_closure');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    const [supportResponse, deletionResponse, clinicResponse] = await Promise.all([
      fetch('/api/privacy/support-access', { cache: 'no-store' }),
      fetch('/api/privacy/deletion', { cache: 'no-store' }),
      profile?.clinic_id ? fetch(`/api/clinics/${profile.clinic_id}`, { cache: 'no-store' }) : Promise.resolve(null),
    ]);
    if (!supportResponse.ok || !deletionResponse.ok || !clinicResponse?.ok) throw new Error('privacy-load');
    const [support, deletion, clinic] = await Promise.all([
      supportResponse.json() as Promise<NonNullable<PrivacyState['support']>>,
      deletionResponse.json() as Promise<NonNullable<PrivacyState['deletion']>>,
      clinicResponse.json() as Promise<{ name?: string }>,
    ]);
    setState({ support, deletion });
    setClinicName(clinic.name ?? '');
  }, [profile?.clinic_id]);

  useEffect(() => {
    if (!profile) return;
    refresh().catch(() => setNotice(t.loadingError)).finally(() => setLoading(false));
  }, [profile, refresh, t.loadingError]);

  const decideSupport = async (requestId: string, approve: boolean) => {
    setBusy(true); setNotice('');
    try {
      const response = await fetch('/api/privacy/support-access', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request_id: requestId, approve }),
      });
      if (!response.ok) throw new Error('support-decision');
      await refresh();
    } catch { setNotice(t.error); } finally { setBusy(false); }
  };

  const revokeGrant = async (grantId: string) => {
    setBusy(true); setNotice('');
    try {
      const response = await fetch(`/api/privacy/support-access/grants/${grantId}`, {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
      });
      if (!response.ok) throw new Error('grant-revoke');
      await refresh();
    } catch { setNotice(t.error); } finally { setBusy(false); }
  };

  const exportData = async () => {
    setBusy(true); setNotice('');
    try {
      const response = await fetch('/api/privacy/export', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ format }),
      });
      if (!response.ok) throw new Error('export');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `cos-clinic-export.${format}`;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
    } catch { setNotice(t.error); } finally { setBusy(false); }
  };

  const submitDeletion = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setNotice('');
    try {
      const response = await fetch('/api/privacy/deletion', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clinic_name_confirmation: confirmation, reason_code: reason }),
      });
      if (!response.ok) throw new Error('deletion-request');
      setConfirmation(''); setNotice(t.saved); await refresh();
    } catch { setNotice(t.error); } finally { setBusy(false); }
  };

  if (loading) return <main dir={rtl ? 'rtl' : 'ltr'} className="mx-auto max-w-5xl space-y-4 p-4"><p role="status">{t.loading}</p></main>;
  if (profile?.role !== 'owner') return <main dir={rtl ? 'rtl' : 'ltr'} className="mx-auto max-w-5xl p-4"><Card><p>{t.ownerOnly}</p></Card></main>;

  const requests = state.support?.requests ?? [];
  const grants = state.support?.grants ?? [];
  const deletionRequests = state.deletion?.requests ?? [];
  const openDeletion = deletionRequests.some((item) => ['pending_legal_review', 'blocked', 'processing', 'retry_wait'].includes(item.status));

  return (
    <main dir={rtl ? 'rtl' : 'ltr'} className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.title}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.subtitle}</p>
        <Link href="/settings" className="mt-2 inline-block text-sm text-primary-700 underline dark:text-primary-300">{t.back}</Link>
      </header>
      {notice && <p role="status" aria-live="polite" className="rounded-lg border border-slate-300 p-3 text-sm dark:border-slate-700">{notice}</p>}

      <Card>
        <h2 className="text-lg font-semibold">{t.encryption}</h2>
        <p className="mt-2 text-sm font-medium text-amber-800 dark:text-amber-200">{t.notEnabled}</p>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t.serverReadable}</p>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">{t.support}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.readOnly}</p>
        <h3 className="mt-4 font-medium">{t.staff}</h3>
        <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">
          {(state.support?.staff ?? []).map((member) => <li key={member.user_id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
            <span>{member.user_id}</span><span>{member.role}{member.is_owner ? ` · ${t.ownerOnly}` : ''}</span><span>{member.status}</span>
          </li>)}
        </ul>
        {!(state.support?.staff?.length) && <p className="mt-2 text-sm text-slate-500">{t.staffEmpty}</p>}
        <div className="mt-5 space-y-3">
          {requests.length === 0 && <p className="text-sm text-slate-500">{t.noSupport}</p>}
          {requests.map((item) => <section key={item.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{item.status}</strong><span className="text-sm">{t.ticket}: {item.support_ticket_id ?? '—'}</span>
            </div>
            <p className="mt-2 text-sm">{t.patientScope}: {item.patient_id ?? '—'}</p>
            <p className="mt-2 text-sm">{t.scope}: {item.requested_categories?.join(', ')}</p>
            <p className="mt-1 text-sm">{t.expires}: {new Date(item.expires_at).toLocaleString(locale)}</p>
            <p className="mt-1 text-sm">{item.reason}</p>
            {item.status === 'pending' && <div className="mt-3 flex gap-2">
              <Button type="button" loading={busy} onClick={() => decideSupport(item.id, true)}>{t.approve}</Button>
              <Button type="button" variant="secondary" loading={busy} onClick={() => decideSupport(item.id, false)}>{t.reject}</Button>
            </div>}
          </section>)}
          {grants.filter((grant) => !grant.revoked_at && new Date(grant.expires_at).getTime() > Date.now()).map((grant) => <div key={grant.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-300 p-3 dark:border-emerald-800">
            <span className="text-sm">{grant.categories?.join(', ')} · {new Date(grant.expires_at).toLocaleString(locale)}</span>
            <Button type="button" variant="secondary" loading={busy} onClick={() => revokeGrant(grant.id)}>{t.revoke}</Button>
          </div>)}
        </div>
        <h3 className="mt-5 font-medium">{t.history}</h3>
        {(state.support?.history ?? []).length === 0 ? <p className="mt-2 text-sm text-slate-500">{t.noHistory}</p> : <ul className="mt-2 max-h-72 space-y-2 overflow-auto text-sm">
          {state.support?.history.map((entry) => <li key={entry.id} className="border-b border-slate-200 py-2 dark:border-slate-700">
            <span className="font-medium">{entry.event_type}</span> · {entry.categories?.join(', ') || '—'} · {new Date(entry.created_at).toLocaleString(locale)}
          </li>)}
        </ul>}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">{t.export}</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t.exportDesc}</p>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.exportNote}</p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">{t.format}<select value={format} onChange={(event) => setFormat(event.target.value as 'json' | 'csv')} className="h-10 rounded-lg border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-900">
            <option value="json">{t.json}</option><option value="csv">{t.csv}</option>
          </select></label>
          <Button type="button" loading={busy} onClick={exportData}>{t.download}</Button>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold text-red-700 dark:text-red-300">{t.deletion}</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t.deletionDesc}</p>
        <p className="mt-2 text-sm font-medium text-amber-800 dark:text-amber-200">{t.noErase}</p>
        {deletionRequests.length > 0 && <div className="mt-4 space-y-3">
          <h3 className="font-medium">{t.requestHistory}</h3>
          {deletionRequests.map((item) => <div key={item.id} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
            <p className="font-medium">{labelForStatus(item.status, rtl)} · {new Date(item.requested_at).toLocaleString(locale)}</p>
            <p className="mt-1">{t.progress}: {item.progress?.stage ?? item.status}</p>
            <p className="mt-1">{t.retained}: {item.retention_summary?.verified ? JSON.stringify(item.retention_summary.retained_categories) : (rtl ? 'لم يتم التحقق بعد' : 'Not verified yet')}</p>
          </div>)}
        </div>}
        {!openDeletion && <form className="mt-4 grid max-w-xl gap-3" onSubmit={submitDeletion}>
          <label className="grid gap-1 text-sm">{t.reason}<select value={reason} onChange={(event) => setReason(event.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-900">
            <option value="clinic_closure">{t.closure}</option><option value="provider_change">{t.providerChange}</option><option value="other">{t.other}</option>
          </select></label>
          <label className="grid gap-1 text-sm">{t.clinicName}<input required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder={clinicName} autoComplete="off" className="h-10 rounded-lg border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-900" /></label>
          <Button type="submit" variant="danger" loading={busy}>{t.confirm}</Button>
        </form>}
        {deletionRequests.length === 0 && <p className="mt-3 text-sm text-slate-500">{t.noDeletion}</p>}
      </Card>
    </main>
  );
}
