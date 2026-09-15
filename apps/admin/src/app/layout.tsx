import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'COS Admin — Clinic Operating System',
  description: 'SaaS administration panel for COS platform management.',
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0F172A] text-white antialiased">{children}</body>
    </html>
  );
}
