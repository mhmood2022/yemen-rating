'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { UserProfile, UserRole } from '../types/auth';
import { hasRolePermission } from '../constants/permissions';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  loading: boolean;
  isLoading: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  isSuperAdmin: boolean;
  isVisitor: boolean;
  can: (permission: string) => boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  logout: () => Promise<void>;
  loginAdmin: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async (userId: string) => {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (data) {
        setProfile(data as UserProfile);
      } else {
        setProfile(null);
      }
    } catch (err) {
      console.error('Error fetching profile:', err);
    }
  }, []);

  const refreshProfile = async () => {
    if (user) await fetchProfile(user.id);
  };

  useEffect(() => {
    let alive = true;

    const init = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();

        if (session?.user) {
          void supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', session.user.id);
          if (alive) setUser(session.user);
          await fetchProfile(session.user.id);
        }
      } finally {
        if (alive) setLoading(false);
      }
    };

    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        const uid = session.user.id;
        setUser(session.user);
        setTimeout(() => {
          fetchProfile(uid);
        }, 0);
      } else {
        setUser(null);
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  // تحديث last_seen دورياً (كل 5 دقائق عند نشاط الصفحة)
  useEffect(() => {
    const interval = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (currentUser) {
        await supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', currentUser.id);
      }
    }, 300000);
    return () => clearInterval(interval);
  }, []);

  const signInWithGoogle = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/account` },
    });
  };

  const signOut = async () => {
    try { await supabase.auth.signOut({ scope: 'local' }); } catch {}
    setUser(null);
    setProfile(null);
  };

  const loginAdmin = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) return { success: false, error: error.message };

      if (data.user) {
        const { data: adminProfile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        const pRole = adminProfile?.role;
        const pActive = String(adminProfile?.status || '').toLowerCase() === 'active' && !adminProfile?.is_blocked;
        const allowed = pActive && ['staff', 'admin', 'super_admin'].includes(pRole);

        if (!adminProfile || !allowed) {
          await supabase.auth.signOut();
          return { success: false, error: 'هذا الحساب لا يملك صلاحيات إدارية أو أنه غير نشط' };
        }

        setUser(data.user);
        setProfile(adminProfile as UserProfile);
      }

      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'فشل تسجيل الدخول' };
    }
  };

  const role: UserRole = (profile?.role as UserRole) || 'visitor';
  const isProfileActive = String(profile?.status || '').toLowerCase() === 'active' && !profile?.is_blocked;
  const isStaff = isProfileActive && ['staff', 'admin', 'super_admin'].includes(role);
  const isAdmin = isProfileActive && (role === 'admin' || role === 'super_admin');
  const isSuperAdmin = isProfileActive && role === 'super_admin';

  const can = useCallback(
    (permission: string) => isProfileActive && hasRolePermission(role, permission),
    [isProfileActive, role]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role,
        loading,
        isLoading: loading,
        isOwner: role === 'owner' && isProfileActive,
        isAdmin,
        isStaff,
        isSuperAdmin,
        isVisitor: role === 'visitor' || !profile?.role,
        can,
        signInWithGoogle,
        signOut,
        logout: signOut,
        loginAdmin,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
