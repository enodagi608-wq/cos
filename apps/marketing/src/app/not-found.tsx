import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-6 py-16 text-center">
      <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2563EB] text-2xl font-bold text-white">C</div>
      <h1 className="text-4xl font-bold text-[#0F172A]">Page not found</h1>
      <p className="mt-3 max-w-md text-[#64748B]">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-medium text-white hover:bg-[#1D4ED8]"
      >
        Back to home
      </Link>
    </main>
  );
}