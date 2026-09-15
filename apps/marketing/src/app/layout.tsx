import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'COS — Clinic Operating System',
  description: 'Smart appointment scheduling and clinic management platform for modern clinics.',
};

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-[#0F172A] antialiased">{children}</body>
    </html>
  );
}
