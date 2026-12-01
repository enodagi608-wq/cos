'use client';

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type { UserRole } from '@/lib/permissions/roles';

export interface ClinicMembership {
  clinic_id: string;
  name: string;
  role: UserRole;
  is_owner: boolean;
}

interface UserProfile {
  id: string;
  email: string;
  display_name: string | null;
  role: UserRole;
  clinic_id: string | null;
  clinic_name: string | null;
  organization_id: string | null;
  avatar_url: string | null;
  preferred_language: 'ar' | 'en' | null;
  is_owner: boolean;
  clinics: ClinicMembership[];
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  switchClinic: (clinicId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  loading: true,
  error: null,
  signOut: async () => {},
  refreshProfile: async () => {},
  switchClinic: async () => {},
});

function readActiveClinicCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)cos-active-clinic=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

async function fetchProfile(authUid: string): Promise<UserProfile | null> {
  const supabase = createClient();

  const { data: userRow, error: userError } = await supabase
    .from('users')
    .select('*')
    .eq('auth_uid', authUid)
    .single();

  if (userError?.code === 'PGRST116') return null;
  if (userError) throw userError;
  if (!userRow) return null;

  const { data: clinicUsers, error: clinicUserError } = await supabase
    .from('clinic_users')
    .select('role, is_owner, clinic_id, clinics:clinic_id(id, name, organization_id)')
    .eq('user_id', userRow.id)
    .eq('status', 'active');
  if (clinicUserError) throw clinicUserError;

  const memberships: ClinicMembership[] = (clinicUsers ?? []).map((row: Record<string, unknown>) => {
    const clinicObj = Array.isArray(row.clinics) ? row.clinics[0] : row.clinics;
    const c = (clinicObj as { id?: string; name?: string } | null) ?? null;
    return {
      clinic_id: row.clinic_id as string,
      name: c?.name ?? 'Clinic',
      role: (row.role as UserRole) || 'owner',
      is_owner: Boolean(row.is_owner),
    };
  });

  const cookieClinicId = readActiveClinicCookie();
  const activeMembership =
    memberships.find((m) => m.clinic_id === cookieClinicId) ?? memberships[0] ?? null;

  return {
    id: userRow.id,
    email: userRow.email,
    display_name: userRow.display_name,
    role: activeMembership?.role || 'owner',
    clinic_id: activeMembership?.clinic_id ?? null,
    clinic_name: activeMembership?.name ?? null,
    organization_id: null,
    avatar_url: userRow.avatar,
    preferred_language:
      userRow.preferred_language === 'ar' || userRow.preferred_language === 'en'
        ? userRow.preferred_language
        : null,
    is_owner: activeMembership?.is_owner ?? false,
    clinics: memberships,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const supabase = createClient();

  const refreshProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      return;
    }
    const fetched = await fetchProfile(user.id);
    setProfile(fetched);
  }, [user]);

  const switchClinic = useCallback(
    async (clinicId: string) => {
      const res = await fetch('/api/clinics/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clinic_id: clinicId }),
      });
      if (!res.ok) throw new Error('Failed to switch clinic');
      await refreshProfile();
    },
    [refreshProfile],
  );

  useEffect(() => {
    let active = true;
    let profileRequest = 0;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const requestId = ++profileRequest;
      setUser(session?.user ?? null);

      if (!session?.user) {
        setProfile(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      window.setTimeout(() => {
        void fetchProfile(session.user.id)
          .then((fetched) => {
            if (active && requestId === profileRequest) setProfile(fetched);
          })
          .catch((profileError: unknown) => {
            console.error('[auth-provider] Failed to load the signed-in user profile.', profileError);
            if (active && requestId === profileRequest) {
              setError('Failed to load user profile');
              setProfile(null);
            }
          })
          .finally(() => {
            if (active && requestId === profileRequest) setLoading(false);
          });
      }, 0);
    });

    return () => {
      active = false;
      profileRequest += 1;
      subscription.unsubscribe();
    };
  }, [supabase.auth]);

  const signOut = async () => {
    const { error: signOutError } = await supabase.auth.signOut();

    if (signOutError) {
      setError('Failed to sign out');
      return;
    }

    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, error, signOut, refreshProfile, switchClinic }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
