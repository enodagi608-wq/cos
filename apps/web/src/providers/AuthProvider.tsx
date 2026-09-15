'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type { UserRole } from '@/lib/permissions/roles';

interface UserProfile {
  id: string;
  email: string;
  display_name: string | null;
  role: UserRole;
  clinic_id: string | null;
  clinic_name: string | null;
  organization_id: string | null;
  avatar_url: string | null;
  is_owner: boolean;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  loading: true,
  error: null,
  signOut: async () => {},
  refreshProfile: async () => {},
});

async function fetchProfile(authUid: string): Promise<UserProfile | null> {
  try {
    const supabase = createClient();

    const { data: userRow } = await supabase
      .from('users')
      .select('*')
      .eq('auth_uid', authUid)
      .single();

    if (!userRow) return null;

    const { data: clinicUser } = await supabase
      .from('clinic_users')
      .select('role, is_owner, clinic_id')
      .eq('user_id', userRow.id)
      .maybeSingle();

    let clinicName: string | null = null;
    if (clinicUser?.clinic_id) {
      const { data: clinic } = await supabase
        .from('clinics')
        .select('name, organization_id')
        .eq('id', clinicUser.clinic_id)
        .single();
      clinicName = clinic?.name ?? null;
    }

    return {
      id: userRow.id,
      email: userRow.email,
      display_name: userRow.display_name,
      role: (clinicUser?.role as UserRole) || 'owner',
      clinic_id: clinicUser?.clinic_id ?? null,
      clinic_name: clinicName,
      organization_id: null,
      avatar_url: userRow.avatar,
      is_owner: clinicUser?.is_owner ?? false,
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const supabase = createClient();

  const refreshProfile = async () => {
    if (!user) {
      setProfile(null);
      return;
    }
    const fetched = await fetchProfile(user.id);
    setProfile(fetched);
  };

  useEffect(() => {
    const initialize = async () => {
      const { data: { session } } = await supabase.auth.getSession();

      if (session?.user) {
        setUser(session.user);
        const fetched = await fetchProfile(session.user.id);
        setProfile(fetched);
      }

      setLoading(false);
    };

    initialize();
  }, [supabase.auth]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setUser(session?.user ?? null);

      if (session?.user) {
        const fetched = await fetchProfile(session.user.id);
        setProfile(fetched);
      } else {
        setProfile(null);
      }

      setLoading(false);
    });

    return () => subscription.unsubscribe();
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
    <AuthContext.Provider value={{ user, profile, loading, error, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
