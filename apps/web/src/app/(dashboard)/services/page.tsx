'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Toast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { serviceCategorySchema, type ServiceCategoryInput } from '@/lib/validators/service';
import { Plus, Pencil, Trash2, Stethoscope, Package, Circle } from 'lucide-react';

interface Category {
  id: string;
  name: string;
  name_ar: string;
  description: string | null;
  color: string;
  sort_order: number;
}

interface ServiceItem {
  id: string;
  name: string;
  name_ar: string;
  description: string | null;
  duration_minutes: number;
  price: number;
  color: string;
  is_active: boolean;
  booking_visibility: string;
  category_id: string | null;
  category: { name: string; name_ar: string; color: string } | null;
}

export default function ServicesPage() {
  const t = useTranslations();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();

  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'categories' | 'services'>('categories');
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [categoryForm, setCategoryForm] = useState<ServiceCategoryInput>({ name: '', name_ar: '', description: '', color: '#6B7280', sort_order: 0 });
  const [categoryErrors, setCategoryErrors] = useState<Record<string, string>>({});
  const [savingCategory, setSavingCategory] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{ type: 'category' | 'service'; id: string; name: string } | null>(null);

  const canCreate = can.manage('service');
  const canEdit = can.manage('service');
  const canDelete = can.manage('service');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, svcRes] = await Promise.all([
        fetch('/api/services/categories'),
        fetch('/api/services?page_size=500'),
      ]);

      if (catRes.ok) {
        const catData = await catRes.json();
        setCategories(Array.isArray(catData) ? catData : []);
      }
      if (svcRes.ok) {
        const svcData = await svcRes.json();
        setServices(Array.isArray(svcData.data) ? svcData.data : []);
      }
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (profile?.clinic_id) loadData();
  }, [loadData, profile?.clinic_id]);

  const filteredServices = selectedCategoryId
    ? services.filter((s) => s.category_id === selectedCategoryId)
    : services;

  const openCreateCategory = () => {
    setEditingCategory(null);
    setCategoryForm({ name: '', name_ar: '', description: '', color: '#6B7280', sort_order: categories.length });
    setCategoryErrors({});
    setCategoryModalOpen(true);
  };

  const openEditCategory = (cat: Category) => {
    setEditingCategory(cat);
    setCategoryForm({ name: cat.name, name_ar: cat.name_ar, description: cat.description ?? '', color: cat.color, sort_order: cat.sort_order });
    setCategoryErrors({});
    setCategoryModalOpen(true);
  };

  const handleCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = serviceCategorySchema.safeParse(categoryForm);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.errors) {
        fieldErrors[issue.path[0] as string] = issue.message;
      }
      setCategoryErrors(fieldErrors);
      return;
    }

    setSavingCategory(true);
    try {
      const res = editingCategory
        ? await fetch('/api/services/categories', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: editingCategory.id, ...parsed.data }),
          })
        : await fetch('/api/services/categories', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(parsed.data),
          });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message);
      }

      setToast({ open: true, title: editingCategory ? 'Category updated' : 'Category created', variant: 'success' });
      setCategoryModalOpen(false);
      loadData();
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSavingCategory(false);
    }
  };

  const deleteCategory = async () => {
    if (!deleteConfirm || deleteConfirm.type !== 'category') return;
    try {
      const res = await fetch(`/api/services/categories/${deleteConfirm.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete');
      setToast({ open: true, title: 'Category deleted', variant: 'success' });
      setDeleteConfirm(null);
      if (selectedCategoryId === deleteConfirm.id) setSelectedCategoryId(null);
      loadData();
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    }
  };

  const deleteService = async () => {
    if (!deleteConfirm || deleteConfirm.type !== 'service') return;
    try {
      const res = await fetch(`/api/services/${deleteConfirm.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete');
      setToast({ open: true, title: 'Service deleted', variant: 'success' });
      setDeleteConfirm(null);
      loadData();
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <div className="h-8 w-48 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="mt-2 h-4 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        </div>
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <TableSkeleton rows={4} />
          <TableSkeleton rows={6} />
        </div>
      </div>
    );
  }

  const categorySidebar = (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('services.categories') || 'Categories'}</h2>
        {canCreate && (
          <Button size="sm" onClick={openCreateCategory}>
            <Plus className="me-1 h-4 w-4" />
            Add
          </Button>
        )}
      </div>

      {categories.length === 0 ? (
        <Card className="py-6 text-center">
          <Package className="mx-auto mb-2 h-8 w-8 text-slate-400 dark:text-slate-500" />
          <p className="text-sm text-slate-500 dark:text-slate-400">No categories yet</p>
        </Card>
      ) : (
        <div className="space-y-1">
          <button
            onClick={() => setSelectedCategoryId(null)}
            className={`w-full rounded-xl px-3 py-2 text-start text-sm transition-colors ${
              selectedCategoryId === null
                ? 'bg-[#0E7A8B]/10 font-semibold text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
            }`}
          >
            {t('common.all') || 'All'}
          </button>
          {categories.map((cat) => (
            <div
              key={cat.id}
              className={`group flex items-center justify-between rounded-xl transition-colors ${
                selectedCategoryId === cat.id
                  ? 'bg-[#0E7A8B]/10 dark:bg-[#0E7A8B]/20'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <button
                onClick={() => setSelectedCategoryId(cat.id)}
                className="flex flex-1 items-center gap-2.5 px-3 py-2 text-start"
              >
                <Circle className="h-3 w-3 shrink-0" fill={cat.color} stroke="none" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{cat.name}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{cat.name_ar}</p>
                </div>
                <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">{services.filter((s) => s.category_id === cat.id).length}</span>
              </button>
              {canEdit && (
                <div className="hidden shrink-0 items-center gap-0.5 pe-1 group-hover:flex">
                  <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); openEditCategory(cat); }}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  {canDelete && (
                    <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setDeleteConfirm({ type: 'category', id: cat.id, name: cat.name }); }}>
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const servicesPanel = (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {selectedCategoryId
              ? categories.find((c) => c.id === selectedCategoryId)?.name || 'Services'
              : t('common.all') || 'All Services'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{filteredServices.length} services</p>
        </div>
        {canCreate && (
          <Button onClick={() => router.push('/services/new')} className="shadow-sm">
            <Plus className="me-2 h-4 w-4" />
            Add Service
          </Button>
        )}
      </div>

      {filteredServices.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Stethoscope className="h-10 w-10 text-slate-400 dark:text-slate-500" />}
            title="No services found"
            description="Add your first service to start offering treatments."
            action={canCreate ? { label: 'Add Service', onClick: () => router.push('/services/new') } : undefined}
          />
        </Card>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-start text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                  <th className="px-4 py-3.5">{t('common.name') || 'Name'}</th>
                  <th className="px-4 py-3.5">{t('common.duration') || 'Duration'}</th>
                  <th className="px-4 py-3.5">{t('common.price') || 'Price'}</th>
                  <th className="px-4 py-3.5">{t('common.status') || 'Status'}</th>
                  <th className="px-4 py-3.5">{t('common.visibility') || 'Visibility'}</th>
                  {(canEdit || canDelete) && <th className="px-4 py-3.5 text-end">{t('common.actions') || 'Actions'}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredServices.map((svc) => (
                  <tr key={svc.id} className="transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: svc.color || '#0E7A8B' }} />
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{svc.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{svc.name_ar}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-sm text-slate-500 tabular-nums dark:text-slate-400">{svc.duration_minutes} min</td>
                    <td className="px-4 py-3.5 text-sm font-semibold text-slate-900 tabular-nums dark:text-white">${svc.price.toFixed(2)}</td>
                    <td className="px-4 py-3.5">
                      <Badge variant={svc.is_active ? 'success' : 'warning'} size="sm">
                        {svc.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-sm capitalize text-slate-500 dark:text-slate-400">{svc.booking_visibility}</td>
                    {(canEdit || canDelete) && (
                      <td className="px-4 py-3.5 text-end">
                        <div className="flex justify-end gap-1">
                          {canEdit && (
                            <Button variant="ghost" size="icon" onClick={() => router.push(`/services/${svc.id}/edit`)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button variant="ghost" size="icon" onClick={() => setDeleteConfirm({ type: 'service', id: svc.id, name: svc.name })}>
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('nav.services') || 'Services'}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Manage your service catalog and categories</p>
      </div>

      {/* Mobile tabs */}
      <div className="flex gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900 lg:hidden">
        <button
          onClick={() => setMobileTab('categories')}
          className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
            mobileTab === 'categories'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          Categories
        </button>
        <button
          onClick={() => setMobileTab('services')}
          className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
            mobileTab === 'services'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          Services
        </button>
      </div>

      {/* Desktop: side by side */}
      <div className="hidden lg:grid lg:grid-cols-[320px_1fr] lg:gap-6">
        {categorySidebar}
        {servicesPanel}
      </div>

      {/* Mobile: tabbed */}
      <div className="lg:hidden">
        {mobileTab === 'categories' ? categorySidebar : servicesPanel}
      </div>

      {/* Category Modal */}
      <Modal
        open={categoryModalOpen}
        onOpenChange={setCategoryModalOpen}
        title={editingCategory ? 'Edit Category' : 'Add Category'}
      >
        <form onSubmit={handleCategorySubmit} className="space-y-4">
          <Input
            label="Name (English)"
            value={categoryForm.name}
            onChange={(e) => setCategoryForm((prev) => ({ ...prev, name: e.target.value }))}
            error={categoryErrors.name}
            required
          />
          <Input
            label="Name (العربية)"
            value={categoryForm.name_ar}
            onChange={(e) => setCategoryForm((prev) => ({ ...prev, name_ar: e.target.value }))}
            error={categoryErrors.name_ar}
            required
          />
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-900 dark:text-slate-100">Description</label>
            <textarea
              value={categoryForm.description ?? ''}
              onChange={(e) => setCategoryForm((prev) => ({ ...prev, description: e.target.value }))}
              rows={2}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Color"
              type="color"
              value={categoryForm.color}
              onChange={(e) => setCategoryForm((prev) => ({ ...prev, color: e.target.value }))}
              className="h-10"
            />
            <Input
              label="Sort Order"
              type="number"
              value={categoryForm.sort_order}
              onChange={(e) => setCategoryForm((prev) => ({ ...prev, sort_order: parseInt(e.target.value, 10) || 0 }))}
            />
          </div>
          {categoryErrors.description && <p className="text-sm text-red-500">{categoryErrors.description}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setCategoryModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingCategory}>
              {editingCategory ? 'Save' : 'Create'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        open={!!deleteConfirm}
        onOpenChange={(open) => { if (!open) setDeleteConfirm(null); }}
        title={`Delete ${deleteConfirm?.type === 'category' ? 'Category' : 'Service'}`}
      >
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Are you sure you want to delete <strong className="text-slate-900 dark:text-white">{deleteConfirm?.name}</strong>? This action cannot be undone.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setDeleteConfirm(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={deleteConfirm?.type === 'category' ? deleteCategory : deleteService}>
            Delete
          </Button>
        </div>
      </Modal>

      <Toast
        open={toast.open}
        onOpenChange={(open) => setToast((prev) => ({ ...prev, open }))}
        title={toast.title}
        description={toast.description}
        variant={toast.variant}
      />
    </div>
  );
}
