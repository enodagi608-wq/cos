'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Card } from '@/components/ui/Card';
import { EXAMPLE_TEST_ACCOUNTS } from '@cos/shared';

const IS_DEMO_MODE = process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';
const PLATFORM_TEST_ACCOUNTS = EXAMPLE_TEST_ACCOUNTS.filter(
  (account) => account.scope === 'platform',
);

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const payload = (await response.json().catch(() => null)) as { message?: string } | null;

      if (!response.ok) {
        setError(payload?.message ?? 'Invalid email or password.');
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setError('Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm" title="COS Admin" description="Platform staff sign in">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Email">
            <Input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@cos.app"
            />
          </Field>
          <Field label="Password">
            <Input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error && <p className="text-sm text-[#F87171]">{error}</p>}
          <Button type="submit" loading={loading} className="w-full">
            Sign in
          </Button>
        </form>
        {IS_DEMO_MODE && PLATFORM_TEST_ACCOUNTS.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-slate-800 pt-3">
            <p className="text-xs font-medium text-slate-300">Example platform accounts</p>
            <div className="grid grid-cols-1 gap-1.5">
              {PLATFORM_TEST_ACCOUNTS.map((account) => (
                <button
                  key={account.role}
                  type="button"
                  onClick={() => setEmail(account.email)}
                  className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1.5 text-left text-xs text-slate-200 hover:border-teal-500"
                >
                  <span className="font-semibold">{account.role}</span>
                  <span className="font-mono text-[11px] text-slate-400">{account.email}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
