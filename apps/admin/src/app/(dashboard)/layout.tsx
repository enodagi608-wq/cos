import { redirect } from 'next/navigation';
import { getAdminUser } from '@/lib/admin/auth';
import AdminShell from '@/components/AdminShell';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getAdminUser();
  if (!session) redirect('/login');

  return (
    <AdminShell email={session.user.email ?? 'platform staff'} role={session.role}>
      {children}
    </AdminShell>
  );
}
