'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { LEBANON_AREAS, LEBANON_COUNTRY_NAME, LEBANON_GOVERNORATES, LEBANON_TIMEZONE } from '@/lib/admin/lebanon';
import { formatCurrency, formatDate } from '@/lib/admin/metrics';
import { useAdminLanguage } from '@/app/AdminLanguageProvider';

interface ClinicRow {
  id: string;
  name: string;
  slug?: string | null;
  phone?: string | null;
  email?: string | null;
  governorate?: string | null;
  area?: string | null;
  city?: string | null;
  country?: string | null;
  timezone?: string | null;
  status?: string;
  is_published?: boolean;
  created_at: string;
  subscriptions: {
    id: string;
    status: string;
    billing_interval: string;
    current_period_end: string | null;
    trial_ends_at: string | null;
    next_payment_at: string | null;
    plans: { name: string; code?: string; price_monthly?: number } | null;
  }[];
}

interface PlanOption {
  id: string;
  name: string;
  price_monthly: number;
}

const EMPTY_CREATE = {
  name: '',
  slug: '',
  email: '',
  phone: '',
  governorate: 'beirut',
  area: 'Hamra',
  city: 'Hamra',
  country: LEBANON_COUNTRY_NAME,
  timezone: LEBANON_TIMEZONE,
  status: 'active' as 'trial' | 'active' | 'suspended' | 'expired',
  is_published: true,
  planId: '',
};

export default function ClinicsPage() {
  const { locale } = useAdminLanguage();
  const rtl = locale === 'ar';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE);
  const [editing, setEditing] = useState<{
    clinic: ClinicRow;
    name: string;
    email: string;
    phone: string;
    governorate: string;
    area: string;
    city: string;
    timezone: string;
    status: 'trial' | 'active' | 'suspended' | 'expired';
    is_published: boolean;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'clinics', search, page],
    queryFn: () =>
      adminFetch<{ data: ClinicRow[]; total: number; page: number; page_size: number }>(
        `/api/admin/clinics?search=${encodeURIComponent(search)}&page=${page}`,
      ),
  });

  const { data: plansData } = useQuery({
    queryKey: ['admin', 'plans', 'all'],
    queryFn: () => adminFetch<{ data: PlanOption[] }>('/api/admin/plans?all=1'),
  });

  const createMutation = useMutation({
    mutationFn: () => adminFetch('/api/admin/clinics', { method: 'POST', body: JSON.stringify(createForm) }),
    onSuccess: () => {
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'clinics'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Failed to create clinic'),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      adminFetch('/api/admin/clinics', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setEditing(null);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'clinics'] });
    },
    onError: (err: unknown) => setError(err instanceof AdminApiError ? err.message : 'Failed to update clinic'),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  const openManage = (clinic: ClinicRow) => {
    setError(null);
    const st = clinic.status;
    const validStatus =
      st === 'trial' || st === 'suspended' || st === 'expired' ? st : 'active';
    setEditing({
      clinic,
      name: clinic.name,
      email: clinic.email ?? '',
      phone: clinic.phone ?? '',
      governorate: clinic.governorate ?? 'beirut',
      area: clinic.area ?? clinic.city ?? 'Hamra',
      city: clinic.city ?? clinic.area ?? 'Hamra',
      timezone: clinic.timezone ?? LEBANON_TIMEZONE,
      status: validStatus,
      is_published: Boolean(clinic.is_published),
    });
  };

  const createVisibleAreas = createForm.governorate
    ? LEBANON_AREAS.filter((a) => a.governorateId === createForm.governorate)
    : LEBANON_AREAS;

  const editVisibleAreas = editing?.governorate
    ? LEBANON_AREAS.filter((a) => a.governorateId === editing.governorate)
    : LEBANON_AREAS;

  return (
    <div>
      <PageHeader
        title={rtl ? 'العيادات' : 'Clinics'}
        description={
          rtl
            ? 'إدارة حسابات العيادات في لبنان والنشر والاشتراكات'
            : 'Create, edit, publish, suspend, and inspect tenant clinics across Lebanon'
        }
        actions={
          <Button onClick={() => { setError(null); setCreateForm(EMPTY_CREATE); setCreateOpen(true); }}>
            <Plus className="me-1.5 h-4 w-4" />
            {rtl ? 'عيادة جديدة' : 'New Clinic'}
          </Button>
        }
      />

      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-72">
            <Field label={rtl ? 'بحث' : 'Search'}>
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={rtl ? 'اسم العيادة أو المنطقة أو البريد' : 'Clinic name, area, slug, or email'}
              />
            </Field>
          </div>
          <span className="ms-auto text-xs tabular-nums text-[#64748B]">
            {data?.total ?? 0} {rtl ? 'عيادة' : 'clinics'} · {rtl ? 'لبنان فقط' : 'Lebanon only'}
          </span>
        </div>
      </Card>

      {error && <p className="mb-4 text-sm text-[#F87171]">{error}</p>}

      <Card>
        {isLoading || !data ? (
          <p className="text-sm text-[#64748B]">{rtl ? 'جاري التحميل…' : 'Loading clinics…'}</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-[#64748B]">{rtl ? 'لا توجد عيادات.' : 'No clinics found.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-start text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs uppercase tracking-wide text-[#64748B]">
                  <th className="pb-2 pe-4">{rtl ? 'العيادة' : 'Clinic'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'الحالة' : 'Clinic Status'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'الاشتراك' : 'Subscription'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'السعر' : 'Price'}</th>
                  <th className="pb-2 pe-4">{rtl ? 'نهاية الفترة' : 'Period end'}</th>
                  <th className="pb-2 text-end">{rtl ? 'الإدارة' : 'Manage'}</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((clinic) => {
                  const subscription = clinic.subscriptions?.[0];
                  return (
                    <tr key={clinic.id} className="border-b border-[#1E293B]/50 last:border-0">
                      <td className="py-2.5 pe-4">
                        <p className="font-medium text-[#F1F5F9]">{clinic.name}</p>
                        <p className="text-xs text-[#64748B]">
                          {clinic.slug ?? clinic.id.slice(0, 8)}
                          {(clinic.area || clinic.city) ? ` · ${clinic.area || clinic.city}, Lebanon` : ''}
                          {clinic.is_published ? ' · Published' : ' · Hidden'}
                        </p>
                      </td>
                      <td className="py-2.5 pe-4">
                        <Badge variant={clinic.status === 'active' ? 'success' : clinic.status === 'suspended' || clinic.status === 'expired' ? 'danger' : 'primary'}>
                          {clinic.status ?? 'active'}
                        </Badge>
                      </td>
                      <td className="py-2.5 pe-4 text-[#E2E8F0]">
                        <span>{subscription?.plans?.name ?? (rtl ? 'بدون خطة' : 'No plan')}</span>
                        <p className="text-xs text-[#64748B]">
                          {subscription ? `${subscription.status} · ${subscription.billing_interval}` : '—'}
                        </p>
                      </td>
                      <td className="py-2.5 pe-4 tabular-nums text-[#E2E8F0]">
                        {formatCurrency(subscription?.plans?.price_monthly ?? 0)}/mo
                      </td>
                      <td className="py-2.5 pe-4 text-xs tabular-nums text-[#94A3B8]">
                        {formatDate(
                          subscription?.next_payment_at ??
                            subscription?.current_period_end ??
                            subscription?.trial_ends_at,
                        )}
                      </td>
                      <td className="py-2.5 text-end">
                        <Button size="sm" variant="secondary" onClick={() => openManage(clinic)}>
                          {rtl ? 'إدارة' : 'Manage'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs tabular-nums text-[#64748B]">
            {rtl ? `صفحة ${page} من ${totalPages}` : `Page ${page} of ${totalPages}`}
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              {rtl ? 'السابق' : 'Previous'}
            </Button>
            <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              {rtl ? 'التالي' : 'Next'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Create Clinic Modal */}
      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={rtl ? 'إنشاء عيادة جديدة' : 'Create New Clinic'}
        description={rtl ? 'أضف عيادة جديدة في لبنان مع خطة اشتراك اختيارية' : 'Provision a new Lebanon tenant clinic and optionally assign an initial subscription plan'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>{rtl ? 'إلغاء' : 'Cancel'}</Button>
            <Button
              loading={createMutation.isPending}
              disabled={createForm.name.trim().length < 2}
              onClick={() => createMutation.mutate()}
            >
              {rtl ? 'إنشاء العيادة' : 'Create Clinic'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={rtl ? 'اسم العيادة *' : 'Clinic Name *'}>
              <Input value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} placeholder="Beirut Care Clinic" />
            </Field>
            <Field label={rtl ? 'المعرف المختصر (Slug)' : 'Slug (optional)'}>
              <Input value={createForm.slug} onChange={(e) => setCreateForm({ ...createForm, slug: e.target.value })} placeholder="beirut-care-clinic" />
            </Field>
            <Field label={rtl ? 'البريد الإلكتروني' : 'Email'}>
              <Input type="email" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} placeholder="contact@clinic.lb" />
            </Field>
            <Field label={rtl ? 'الهاتف' : 'Phone'}>
              <Input value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} placeholder="+961 3 000 000" />
            </Field>
            <Field label={rtl ? 'المحافظة' : 'Governorate'}>
              <Select
                value={createForm.governorate}
                onChange={(e) => {
                  const gov = e.target.value;
                  const firstArea = LEBANON_AREAS.find((a) => a.governorateId === gov);
                  setCreateForm({
                    ...createForm,
                    governorate: gov,
                    area: firstArea?.nameEn ?? '',
                    city: firstArea?.nameEn ?? '',
                  });
                }}
              >
                {LEBANON_GOVERNORATES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {rtl ? g.nameAr : g.nameEn}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={rtl ? 'المنطقة' : 'Area'}>
              <Select
                value={createForm.area}
                onChange={(e) => setCreateForm({ ...createForm, area: e.target.value, city: e.target.value })}
              >
                {createVisibleAreas.map((a) => (
                  <option key={a.id} value={a.nameEn}>
                    {rtl ? a.nameAr : a.nameEn}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={rtl ? 'المنطقة الزمنية' : 'Timezone'}>
              <Input value={createForm.timezone} onChange={(e) => setCreateForm({ ...createForm, timezone: e.target.value })} />
            </Field>
            <Field label={rtl ? 'الحالة' : 'Status'}>
              <Select
                value={createForm.status}
                onChange={(e) => setCreateForm({ ...createForm, status: e.target.value as 'trial' | 'active' | 'suspended' | 'expired' })}
              >
                <option value="active">Active</option>
                <option value="trial">Trial</option>
                <option value="suspended">Suspended</option>
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <Field label={rtl ? 'خطة الاشتراك الأولية' : 'Initial Plan'}>
                <Select value={createForm.planId} onChange={(e) => setCreateForm({ ...createForm, planId: e.target.value })}>
                  <option value="">{rtl ? 'بدون خطة' : 'None'}</option>
                  {(plansData?.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({formatCurrency(p.price_monthly)}/mo)</option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-[#CBD5E1]">
            <input
              type="checkbox"
              checked={createForm.is_published}
              onChange={(e) => setCreateForm({ ...createForm, is_published: e.target.checked })}
              className="h-4 w-4 accent-[#0E7A8B]"
            />
            {rtl ? 'نشر العيادة في الدليل العام فوراً' : 'Publish clinic to public directory immediately'}
          </label>
        </div>
      </Modal>

      {/* Manage Clinic Modal */}
      <Modal
        open={editing !== null}
        onOpenChange={() => setEditing(null)}
        title={editing?.clinic.name ?? 'Clinic Details'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>{rtl ? 'إغلاق' : 'Close'}</Button>
            <Button
              loading={updateMutation.isPending}
              disabled={!editing || editing.name.trim().length < 2}
              onClick={() =>
                editing &&
                updateMutation.mutate({
                  id: editing.clinic.id,
                  name: editing.name,
                  email: editing.email || null,
                  phone: editing.phone || null,
                  governorate: editing.governorate || null,
                  area: editing.area || null,
                  city: editing.area || editing.city || null,
                  country: LEBANON_COUNTRY_NAME,
                  timezone: editing.timezone,
                  status: editing.status,
                  is_published: editing.is_published,
                })
              }
            >
              {rtl ? 'حفظ التغييرات' : 'Save Changes'}
            </Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border border-[#1E293B] bg-[#0B1526] p-3 text-xs text-[#94A3B8]">
              <p><span className="text-[#64748B]">ID: </span><span className="font-mono">{editing.clinic.id}</span></p>
              <p className="mt-1"><span className="text-[#64748B]">Created: </span>{formatDate(editing.clinic.created_at)}</p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={rtl ? 'الاسم' : 'Clinic Name'}>
                <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </Field>
              <Field label={rtl ? 'الحالة' : 'Status'}>
                <Select
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as 'trial' | 'active' | 'suspended' | 'expired' })}
                >
                  <option value="active">Active</option>
                  <option value="trial">Trial</option>
                  <option value="suspended">Suspended</option>
                  <option value="expired">Expired</option>
                </Select>
              </Field>
              <Field label={rtl ? 'البريد الإلكتروني' : 'Email'}>
                <Input type="email" value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} />
              </Field>
              <Field label={rtl ? 'الهاتف' : 'Phone'}>
                <Input value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} />
              </Field>
              <Field label={rtl ? 'المحافظة' : 'Governorate'}>
                <Select
                  value={editing.governorate}
                  onChange={(e) => {
                    const gov = e.target.value;
                    const firstArea = LEBANON_AREAS.find((a) => a.governorateId === gov);
                    setEditing({
                      ...editing,
                      governorate: gov,
                      area: firstArea?.nameEn ?? editing.area,
                      city: firstArea?.nameEn ?? editing.city,
                    });
                  }}
                >
                  {LEBANON_GOVERNORATES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {rtl ? g.nameAr : g.nameEn}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={rtl ? 'المنطقة' : 'Area'}>
                <Select
                  value={editing.area}
                  onChange={(e) => setEditing({ ...editing, area: e.target.value, city: e.target.value })}
                >
                  {editVisibleAreas.map((a) => (
                    <option key={a.id} value={a.nameEn}>
                      {rtl ? a.nameAr : a.nameEn}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={rtl ? 'المنطقة الزمنية' : 'Timezone'}>
                <Input value={editing.timezone} onChange={(e) => setEditing({ ...editing, timezone: e.target.value })} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-[#CBD5E1]">
              <input
                type="checkbox"
                checked={editing.is_published}
                onChange={(e) => setEditing({ ...editing, is_published: e.target.checked })}
                className="h-4 w-4 accent-[#0E7A8B]"
              />
              {rtl ? 'منشورة في البحث والحجز العام' : 'Published in public directory & booking'}
            </label>
            <div className="flex flex-wrap gap-2 pt-2">
              <Link
                href="/subscriptions"
                className="inline-flex h-8 items-center rounded-lg border border-[#334155] px-3 text-xs font-medium text-[#E2E8F0] hover:bg-[#1E293B]"
              >
                {rtl ? 'إدارة الاشتراك' : 'Manage Subscription'}
              </Link>
              <Link
                href="/payments"
                className="inline-flex h-8 items-center rounded-lg border border-[#334155] px-3 text-xs font-medium text-[#E2E8F0] hover:bg-[#1E293B]"
              >
                {rtl ? 'تسجيل دفعة' : 'Record Payment'}
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
