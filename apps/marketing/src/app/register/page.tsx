import Link from 'next/link';

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#2563EB]">Register</p>
        <h1 className="mt-4 text-3xl font-bold text-slate-900">Get started</h1>
        <div className="mt-6 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">Clinic name</div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">Work email</div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">Password</div>
          <button className="w-full rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-medium text-white">Create account</button>
        </div>
        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account? <Link href="/login" className="font-medium text-[#2563EB]">Login</Link>
        </p>
      </div>
    </main>
  );
}
