import Link from 'next/link';

const plans = [
  { name: 'Starter', price: '$49', description: 'For smaller clinics launching digital operations.' },
  { name: 'Growth', price: '$99', description: 'For busy clinics that need more automation and workflow coverage.' },
  { name: 'Scale', price: '$199', description: 'For multi-location groups with deeper reporting and support.' },
];

export default function PricingPage() {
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
        <p className="text-center text-sm font-semibold uppercase tracking-[0.2em] text-[#2563EB]">Pricing</p>
        <h1 className="mt-4 text-center text-4xl font-bold tracking-tight">Simple pricing for growing clinics.</h1>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {plans.map((plan) => (
            <div key={plan.name} className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
              <h2 className="text-xl font-semibold text-slate-900">{plan.name}</h2>
              <p className="mt-4 text-4xl font-bold">{plan.price}<span className="text-lg font-medium text-slate-500">/mo</span></p>
              <p className="mt-3 text-sm text-slate-600">{plan.description}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
