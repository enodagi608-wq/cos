'use client';

import { useState, useEffect } from 'react';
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

  const loadData = async () => {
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
  };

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
          <div className="h-8 w-48 animate-pulse rounded bg-[#E2E8F0]" />
          <div className="mt-1 h-4 w-64 animate-pulse rounded bg-[#E2E8F0]" />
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
        <h2 className="text-lg font-semibold text-[#0F172A]">{t('services.categories') || 'Categories'}</h2>
        {canCreate && (
          <Button size="sm" onClick={openCreateCategory}>
            <Plus className="mr-1 h-4 w-4" />
            Add
          </Button>
        )}
      </div>

      {categories.length === 0 ? (
        <Card className="py-6 text-center">
          <Package className="mx-auto mb-2 h-8 w-8 text-[#64748B]" />
          <p className="text-sm text-[#64748B]">No categories yet</p>
        </Card>
      ) : (
        <div className="space-y-1">
          <button
            onClick={() => setSelectedCategoryId(null)}
            className={`w-full rounded-xl px-3 py-2 text-left text-sm transition-colors ${
              selectedCategoryId === null ? 'bg-[#2563EB]/10 text-[#2563EB] font-medium' : 'text-[#64748B] hover:bg-[#F8FAFC]'
            }`}
          >
            {t('common.all') || 'All'}
          </button>
          {categories.map((cat) => (
            <div
              key={cat.id}
              className={`group flex items-center justify-between rounded-xl transition-colors ${
                selectedCategoryId === cat.id ? 'bg-[#2563EB]/10' : 'hover:bg-[#F8FAFC]'
              }`}
            >
              <button
                onClick={() => setSelectedCategoryId(cat.id)}
                className="flex flex-1 items-center gap-2 px-3 py-2 text-left"
              >
                <Circle className="h-3 w-3 shrink-0" fill={cat.color} stroke="none" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[#0F172A]">{cat.name}</p>
                  <p className="truncate text-xs text-[#64748B]">{cat.name_ar}</p>
                </div>
                <span className="text-xs text-[#64748B]">{services.filter((s) => s.category_id === cat.id).length}</span>
              </button>
              {canEdit && (
                <div className="hidden shrink-0 items-center gap-0.5 pr-1 group-hover:flex">
                  <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); openEditCategory(cat); }}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  {canDelete && (
                    <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setDeleteConfirm({ type: 'category', id: cat.id, name: cat.name }); }}>
                      <Trash2 className="h-3.5 w-3.5 text-[#EF4444]" />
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
          <h2 className="text-lg font-semibold text-[#0F172A]">
            {selectedCategoryId
              ? categories.find((c) => c.id === selectedCategoryId)?.name || 'Services'
              : t('common.all') || 'All Services'}
          </h2>
          <p className="text-sm text-[#64748B]">{filteredServices.length} services</p>
        </div>
        {canCreate && (
          <Button onClick={() => router.push('/services/new')}>
            <Plus className="mr-2 h-4 w-4" />
            Add Service
          </Button>
        )}
      </div>

      {filteredServices.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Stethoscope className="h-10 w-10" />}
            title="No services found"
            description="Add your first service to start offering treatments."
            action={canCreate ? { label: 'Add Service', onClick: () => router.push('/services/new') } : undefined}
          />
        </Card>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0]">
          <table className="w-full">
            <thead>
              <tr className="bg-[#F8FAFC] text-left text-xs font-medium uppercase text-[#64748B]">
                <th className="px-4 py-3">{t('common.name') || 'Name'}</th>
                <th className="px-4 py-3">{t('common.duration') || 'Duration'}</th>
                <th className="px-4 py-3">{t('common.price') || 'Price'}</th>
                <th className="px-4 py-3">{t('common.status') || 'Status'}</th>
                <th className="px-4 py-3">{t('common.visibility') || 'Visibility'}</th>
                {(canEdit || canDelete) && <th className="px-4 py-3 text-right">{t('common.actions') || 'Actions'}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredServices.map((svc) => (
                <tr key={svc.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: svc.color || '#3B82F6' }} />
                      <div>
                        <p className="text-sm font-medium text-[#0F172A]">{svc.name}</p>
                        <p className="text-xs text-[#64748B]">{svc.name_ar}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-[#64748B]">{svc.duration_minutes} min</td>
                  <td className="px-4 py-3 text-sm font-medium text-[#0F172A]">${svc.price.toFixed(2)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={svc.is_active ? 'success' : 'warning'} size="sm">
                      {svc.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-sm text-[#64748B]">{svc.booking_visibility}</td>
                  {(canEdit || canDelete) && (
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1">
                        {canEdit && (
                          <Button variant="ghost" size="icon" onClick={() => router.push(`/services/${svc.id}/edit`)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {canDelete && (
                          <Button variant="ghost" size="icon" onClick={() => setDeleteConfirm({ type: 'service', id: svc.id, name: svc.name })}>
                            <Trash2 className="h-4 w-4 text-[#EF4444]" />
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
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">{t('nav.services') || 'Services'}</h1>
        <p className="text-sm text-[#64748B]">Manage your service catalog and categories</p>
      </div>

      {/* Mobile tabs */}
      <div className="flex gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1 lg:hidden">
        <button
          onClick={() => setMobileTab('categories')}
          className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
            mobileTab === 'categories' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B]'
          }`}
        >
          Categories
        </button>
        <button
          onClick={() => setMobileTab('services')}
          className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
            mobileTab === 'services' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B]'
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
            <label className="text-sm font-medium text-[#0F172A]">Description</label>
            <textarea
              value={categoryForm.description ?? ''}
              onChange={(e) => setCategoryForm((prev) => ({ ...prev, description: e.target.value }))}
              rows={2}
              className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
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
          {categoryErrors.description && <p className="text-sm text-[#EF4444]">{categoryErrors.description}</p>}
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
        <p className="text-sm text-[#64748B]">
          Are you sure you want to delete <strong className="text-[#0F172A]">{deleteConfirm?.name}</strong>? This action cannot be undone.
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
