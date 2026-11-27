'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

interface Plan {
  id: string;
  name: string;
  slug: string;
  status: string;
  trial_days: number;
  is_popular: boolean;
}

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/admin/plans')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.data)) setPlans(data.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-6">Loading...</div>;
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Plans & Pricing</h1>
          <p className="text-slate-500">Manage subscription plans</p>
        </div>
        <Button>Create Plan</Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className="text-left p-4">Name</th>
                <th className="text-left p-4">Slug</th>
                <th className="text-left p-4">Status</th>
                <th className="text-left p-4">Trial Days</th>
                <th className="text-left p-4">Popular</th>
                <th className="text-right p-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((plan) => (
                <tr key={plan.id} className="border-b">
                  <td className="p-4 font-medium">{plan.name}</td>
                  <td className="p-4 text-slate-500">{plan.slug}</td>
                  <td className="p-4">
                    <Badge variant={plan.status === 'active' ? 'success' : 'default'}>{plan.status}</Badge>
                  </td>
                  <td className="p-4">{plan.trial_days}</td>
                  <td className="p-4">{plan.is_popular ? 'Yes' : 'No'}</td>
                  <td className="p-4 text-right">
                    <Button variant="ghost" size="sm">Edit</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
