import Link from 'next/link';

export default function FeaturesPage() {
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

      <section className="mx-auto max-w-6xl px-6 py-20">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#2563EB]">Features</p>
        <h1 className="mt-4 max-w-xl text-4xl font-bold tracking-tight sm:text-5xl">Everything clinics need to run smarter.</h1>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            ['Smart Scheduling', 'Reduce no-shows and optimize clinic utilization with rules-based scheduling.'],
            ['Patient Journey', 'Deliver self-service booking, reminders, and follow-up communication in one place.'],
            ['Operations Analytics', 'Track performance, capacity, and service mix with clear operational reporting.'],
          ].map(([title, description]) => (
            <div key={title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
