import Link from 'next/link';

export default function ContactPage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link href="/" className="text-lg font-bold text-slate-900">COS</Link>
        <div className="flex items-center gap-6 text-sm text-slate-600">
          <Link href="/features">Features</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/login" className="font-medium text-[#2563EB]">Login</Link>
        </div>
      </nav>

      <section className="mx-auto max-w-3xl px-6 py-20">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#2563EB]">Contact</p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight">Talk to our team.</h1>
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-sm text-slate-600">Email</p>
          <a href="mailto:hello@cos.example" className="mt-2 block text-lg font-medium text-[#2563EB]">hello@cos.example</a>
          <p className="mt-6 text-sm text-slate-600">Sales and implementation support for clinics and healthcare groups.</p>
        </div>
      </section>
    </main>
  );
}
