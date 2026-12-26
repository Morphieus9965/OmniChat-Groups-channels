import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import supabase from '../lib/supabase';
import type { Session, User } from '@supabase/supabase-js';
import type { Profile } from '../lib/types';
import { api } from '../lib/api';

interface AuthState {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({ user: null, session: null, profile: null, loading: true, refreshProfile: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const boot = async (sess: Session | null) => {
    setSession(sess);
    setUser(sess?.user ?? null);
    if (!sess) {
      setProfile(null);
      setLoading(false);
      return;
    }
    try {
      await api('/api/me', { method: 'POST', body: JSON.stringify({}) });
      const me = await api<Profile>('/api/me');
      setProfile(me);
    } catch (err) {
      console.error('profile boot', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'TOKEN_REFRESHED') {
        setSession(s);
        setUser(s?.user ?? null);
        return;
      }
      boot(s);
    });
    return () => subscription.unsubscribe();
  }, []);

  const refreshProfile = async () => {
    try {
      const me = await api<Profile>('/api/me');
      setProfile(me);
    } catch { /* ignore */ }
  };

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
