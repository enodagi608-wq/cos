'use client';

import { useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { Search, AlertTriangle } from 'lucide-react';

interface PatientSummary {
  id: string;
  name: string;
  phone: string | null;
  gender: string | null;
  birth_date: string | null;
}

interface SearchResponse {
  data: PatientSummary[];
}

interface PatientMergeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourcePatientId: string;
  onMerged: (targetId: string) => void;
}

export function PatientMergeModal({ open, onOpenChange, sourcePatientId, onMerged }: PatientMergeModalProps) {
  const t = useTranslations();

  const [search, setSearch] = useState('');
  const [results, setResults] = useState<PatientSummary[]>([]);
  const [selectedTarget, setSelectedTarget] = useState<PatientSummary | null>(null);
  const [searching, setSearching] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const handleSearch = useCallback(async (q: string) => {
    setSearch(q);
    if (q.length < 2) {
      setResults([]);
      return;
    }

    setSearching(true);
    try {
      const res = await fetch(`/api/patients/search?q=${encodeURIComponent(q)}`);
      const data: SearchResponse = await res.json();
      setResults(data.data.filter((p) => p.id !== sourcePatientId));
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSearching(false);
    }
  }, [sourcePatientId, t]);

  const handleConfirm = async () => {
    if (!selectedTarget) return;

    setConfirming(true);
    try {
      const res = await fetch(`/api/patients/${sourcePatientId}/merge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source_id: sourcePatientId, target_id: selectedTarget.id }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to merge patients');
      }

      setSelectedTarget(null);
      setSearch('');
      setResults([]);
      onOpenChange(false);
      onMerged(selectedTarget.id);
    } catch (err) {
      setToast({ open: true, title: err instanceof Error ? err.message : 'Failed to merge patients', variant: 'error' });
    } finally {
      setConfirming(false);
    }
  };

  const handleClose = () => {
    setSelectedTarget(null);
    setSearch('');
    setResults([]);
    onOpenChange(false);
  };

  return (
    <>
      <Modal
        open={open}
        onOpenChange={(open) => { if (!open) handleClose(); }}
        title="Merge Patients"
        description="Combine two patient records into one. The source patient will be marked as inactive."
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-[#F59E0B] bg-[#F59E0B]/5 p-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
              <div>
                <p className="text-sm font-medium text-[#D97706]">Warning</p>
                <p className="text-xs text-[#64748B]">This action cannot be undone. All appointments, medical records, and related data will be transferred to the target patient.</p>
              </div>
            </div>
          </div>

          {!selectedTarget ? (
            <>
              <div className="relative">
                <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search for a patient to merge into..."
                  value={search}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white ps-10 pe-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              {searching && (
                <p className="text-sm text-slate-500 text-center py-4">Searching...</p>
              )}

              {!searching && results.length > 0 && (
                <div className="max-h-60 space-y-1 overflow-y-auto">
                  {results.map((patient) => (
                    <button
                      key={patient.id}
                      onClick={() => setSelectedTarget(patient)}
                      className="w-full rounded-xl border border-slate-200 p-3 text-start transition-colors hover:border-[#0E7A8B] hover:bg-[#0E7A8B]/5 dark:border-slate-700 dark:hover:border-[#3FA7B6]"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{patient.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {patient.phone || ''}
                        {patient.gender && patient.gender !== 'unspecified' ? ` · ${patient.gender}` : ''}
                        {patient.birth_date ? ` · ${calculateAge(patient.birth_date)} yrs` : ''}
                      </p>
                    </button>
                  ))}
                </div>
              )}

              {!searching && search.length >= 2 && results.length === 0 && (
                <p className="text-sm text-slate-500 text-center py-4">No patients found.</p>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Merge Preview</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#EF4444] bg-[#EF4444]/5 p-3">
                  <Badge variant="danger" size="sm" className="mb-2">Source (will be inactivated)</Badge>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{sourcePatientId.slice(0, 8)}...</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Current patient</p>
                </div>
                <div className="rounded-xl border border-[#22C55E] bg-[#22C55E]/5 p-3">
                  <Badge variant="success" size="sm" className="mb-2">Target (will be kept)</Badge>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{selectedTarget.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{selectedTarget.phone || ''}</p>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Empty fields in the target record will be filled with data from the source. All related records (appointments, medical records, etc.) will be transferred.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-3">
            <Button variant="secondary" type="button" onClick={handleClose}>
              Cancel
            </Button>
            {selectedTarget && (
              <Button
                variant="danger"
                loading={confirming}
                onClick={handleConfirm}
              >
                Confirm Merge
              </Button>
            )}
          </div>
        </div>
      </Modal>

      <Toast
        open={toast.open}
        onOpenChange={(open) => setToast((prev) => ({ ...prev, open }))}
        title={toast.title}
        variant={toast.variant}
      />
    </>
  );
}

function calculateAge(birthDate: string): number {
  const birth = new Date(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}
