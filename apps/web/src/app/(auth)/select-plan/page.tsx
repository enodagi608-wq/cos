'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Check } from 'lucide-react';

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
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState<string | null>(null);
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('monthly');

  useEffect(() => {
    fetch('/api/plans')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.data)) setPlans(data.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const selectPlan = async (planId: string) => {
    setSelecting(planId);
    try {
      const res = await fetch('/api/plans/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan_id: planId, billing_interval: interval }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.message || t('common.error'));
        return;
      }
      router.push('/onboarding/clinic-info');
    } catch {
      alert(t('common.error'));
    } finally {
      setSelecting(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="text-center text-slate-500 dark:text-slate-400">Loading...</div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <div className="text-center mb-10">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
          Choose your plan
        </h1>
        <p className="mt-3 text-lg text-slate-600 dark:text-slate-400">
          Start with a 14-day free trial, no payment needed
        </p>
        <div className="mt-6 inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            onClick={() => setInterval('monthly')}
            className={`px-4 py-2 text-sm rounded-lg ${interval === 'monthly' ? 'bg-primary-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
          >
            Monthly
          </button>
          <button
            onClick={() => setInterval('yearly')}
            className={`px-4 py-2 text-sm rounded-lg ${interval === 'yearly' ? 'bg-primary-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
          >
            Yearly <span className="text-xs opacity-80">(Save ~17%)</span>
          </button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {plans.map((plan) => {
          const price = plan.prices.find((p) => p.billing_interval === interval);
          const amount = price?.amount ?? 0;
          const isPopular = plan.is_popular;
          return (
            <Card
              key={plan.id}
              className={`relative border-2 ${
                isPopular
                  ? 'border-primary-500 shadow-lg shadow-primary-500/10 dark:border-primary-400'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              {isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge variant="primary">Most popular</Badge>
                </div>
              )}
              <div className="space-y-6">
                <div>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white">{plan.name}</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{plan.description}</p>
                  <div className="mt-4">
                    <span className="text-4xl font-bold text-slate-900 dark:text-white">${amount}</span>
                    <span className="text-slate-600 dark:text-slate-400">/{interval === 'monthly' ? 'mo' : 'yr'}</span>
                  </div>
                  <p className="mt-2 text-sm text-emerald-600 dark:text-emerald-400">14-day free trial</p>
                </div>

                <Button
                  onClick={() => selectPlan(plan.id)}
                  loading={selecting === plan.id}
                  className="w-full"
                  variant={isPopular ? 'primary' : 'secondary'}
                >
                  Start free trial
                </Button>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">Features</p>
                  <ul className="space-y-2">
                    {plan.features
                      .filter((f) => f.enabled)
                      .slice(0, 10)
                      .map((feature) => (
                        <li key={feature.feature_key} className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                          <Check className="h-4 w-4 text-emerald-500" />
                          <span>{feature.feature_key.replace(/_/g, ' ')}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
