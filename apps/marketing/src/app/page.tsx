import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-[#E2E8F0] px-6 py-4">
        <nav className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-sm font-bold text-white">C</div>
            <span className="text-lg font-semibold">COS</span>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/features" className="text-sm text-[#64748B] hover:text-[#0F172A]">Features</Link>
            <Link href="/pricing" className="text-sm text-[#64748B] hover:text-[#0F172A]">Pricing</Link>
            <Link href="/login" className="text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8]">Login</Link>
            <Link href="/register" className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4ED8]">
              Start Free Trial
            </Link>
          </div>
        </nav>
      </header>
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-6 py-24 text-center">
          <h1 className="text-5xl font-bold tracking-tight text-[#0F172A]">
            Run Your Entire Clinic<br />From One Platform
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-[#64748B]">
            Smart appointments, intelligent scheduling, patient communication and clinic management.
          </p>
          <div className="mt-8 flex items-center justify-center gap-4">
            <Link
              href="/register"
              className="rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-medium text-white hover:bg-[#1D4ED8]"
            >
              Start Free Trial
            </Link>
            <Link
              href="/contact"
              className="rounded-xl border border-[#E2E8F0] px-6 py-3 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              Book Demo
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
