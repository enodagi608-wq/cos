'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Check, AlertCircle } from 'lucide-react';

interface Plan {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  description_ar: string | null;
  is_popular: boolean;
  trial_days: number;
  prices: Array<{ billing_interval: string; amount: number; currency: string }>;
  features: Array<{ feature_key: string; enabled: boolean }>;
  limits: Array<{ resource_key: string; limit_value: number | null }>;
}

export default function SelectPlanPage() {
  const t = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState<string | null>(null);
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('monthly');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/plans')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.data)) setPlans(data.data);
      })
      .catch(() => {
        setError(t('common.error'));
      })
      .finally(() => setLoading(false));
  }, [t]);

  const selectPlan = async (planId: string) => {
    setError('');
    setSelecting(planId);
    try {
      const res = await fetch('/api/plans/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan_id: planId, billing_interval: interval }),
      });
      const json = (await res.json()) as { message?: string };
      if (!res.ok) {
        setError(json.message || t('common.error'));
        return;
      }
      router.push('/onboarding/clinic-info');
    } catch {
      setError(t('common.error'));
    } finally {
      setSelecting(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-6 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
          {isAr ? 'اختر خطتك' : 'Choose your plan'}
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
          {isAr ? 'ابدأ بتجربة مجانية لمدة ١٤ يوماً دون الحاجة لبطاقة دفع' : 'Start with a 14-day free trial — no upfront payment required'}
        </p>

        <div className="mt-6 inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setInterval('monthly')}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              interval === 'monthly'
                ? 'bg-[#0E7A8B] text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {t('billing.plans.monthly')}
          </button>
          <button
            type="button"
            onClick={() => setInterval('yearly')}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              interval === 'yearly'
                ? 'bg-[#0E7A8B] text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {t('billing.plans.yearly')}{' '}
            <span className="text-xs opacity-80">({isAr ? 'وفر ١٧٪' : 'Save ~17%'})</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          className="mx-auto mb-6 flex max-w-xl items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400"
          role="alert"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {plans.length === 0 ? (
        <Card className="mx-auto max-w-lg border border-slate-200 text-center dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-4 py-6">
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              {isAr ? 'الخطط غير متوفرة حالياً' : 'Plans are not available yet'}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isAr
                ? 'تأكد من تهيئة قاعدة البيانات وتشغيل ترحيل البذور الخاص بالخطط.'
                : 'Ensure your database is configured and plan seed migrations have been applied.'}
            </p>
            <Button type="button" onClick={() => router.push('/onboarding/clinic-info')}>
              {t('common.next')}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {plans.map((plan) => {
            const prices = plan.prices ?? [];
            const features = plan.features ?? [];
            const price = prices.find((p) => p.billing_interval === interval) ?? prices[0];
            const amount = price?.amount ?? 0;
            const isPopular = plan.is_popular;
            return (
              <Card
                key={plan.id}
                className={`relative border-2 dark:bg-slate-900 ${
                  isPopular
                    ? 'border-[#0E7A8B] shadow-lg shadow-[#0E7A8B]/10'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                {isPopular && (
                  <div className="absolute -top-3 inset-x-0 flex justify-center">
                    <Badge variant="primary">{isAr ? 'الأكثر شيوعاً' : 'Most popular'}</Badge>
                  </div>
                )}
                <div className="space-y-6">
                  <div>
                    <h3 className="text-xl font-semibold text-slate-900 dark:text-white">{plan.name}</h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      {isAr && plan.description_ar ? plan.description_ar : plan.description}
                    </p>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-4xl font-bold tabular-nums text-slate-900 dark:text-white">
                        ${amount}
                      </span>
                      <span className="text-sm text-slate-500 dark:text-slate-400">
                        /{interval === 'monthly' ? (isAr ? 'شهر' : 'mo') : isAr ? 'سنة' : 'yr'}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-medium text-emerald-600 dark:text-emerald-400">
                      {isAr
                        ? `تجربة مجانية ${plan.trial_days || 14} يوماً`
                        : `${plan.trial_days || 14}-day free trial`}
                    </p>
                  </div>

                  <Button
                    type="button"
                    onClick={() => void selectPlan(plan.id)}
                    loading={selecting === plan.id}
                    className="w-full"
                    variant={isPopular ? 'primary' : 'secondary'}
                  >
                    {isAr ? 'ابدأ التجربة المجانية' : 'Start free trial'}
                  </Button>

                  <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {isAr ? 'المميزات' : 'Included features'}
                    </p>
                    <ul className="space-y-2">
                      {features
                        .filter((f) => f.enabled)
                        .slice(0, 10)
                        .map((feature) => (
                          <li
                            key={feature.feature_key}
                            className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"
                          >
                            <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                            <span className="capitalize">{feature.feature_key.replace(/_/g, ' ')}</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
