'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  auth,
  googleProvider,
  isIOSWebKit,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  browserPopupRedirectResolver,
} from './firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';

export interface AuthUser {
  id: string;
  email: string;
  role: 'student' | 'teacher' | 'admin' | 'head_of_department';
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  authError: null,
  clearAuthError: () => {},
  loginWithGoogle: async () => {},
  logout: async () => {}
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = () => setAuthError(null);

  // Đồng bộ hóa Firebase ID Token sang Custom Supabase JWT
  const syncSession = async (firebaseUser: FirebaseUser): Promise<AuthUser | null> => {
    try {
      const idToken = await firebaseUser.getIdToken(true);
      const res = await fetch('/api/auth/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ idToken }),
      }).catch((fetchErr) => {
        console.warn('[AUTH SYNC] Lỗi kết nối mạng:', fetchErr);
        return null;
      });

      if (res && res.ok) {
        const data = await res.json();
        setAuthError(null);
        setUser(data.user);
        return data.user;
      } else {
        const errData = res ? await res.json().catch(() => ({})) : {};
        const errMsg = errData?.error || 'Không thể đồng bộ phiên làm việc với máy chủ.';
        console.warn('[AUTH SYNC] Lỗi:', errMsg);
        setAuthError(errMsg);
        setUser(null);
        return null;
      }
    } catch (err: any) {
      console.warn('[AUTH SYNC] Ngoại lệ xác thực:', err);
      setAuthError(err?.message || 'Lỗi xác thực không xác định.');
      setUser(null);
      return null;
    }
  };

  useEffect(() => {
    let isMounted = true;

    const bootstrapAuth = async () => {
      // 1. Kiểm tra kết quả Redirect trước (nếu vừa quay về từ Google OAuth trên Safari/iOS)
      let syncedFromRedirect = false;
      try {
        const redirectResult = await getRedirectResult(auth, browserPopupRedirectResolver);
        if (redirectResult?.user && isMounted) {
          const syncedUser = await syncSession(redirectResult.user);
          if (syncedUser) syncedFromRedirect = true;
        }
      } catch (err: any) {
        if (err?.code !== 'auth/no-current-user') {
          console.warn('[AUTH REDIRECT] Lỗi xử lý redirect result:', err?.message || err);
        }
      }

      // 2. Kiểm tra phiên từ HttpOnly Cookie (luôn lấy role mới nhất từ DB qua GET /api/auth/sync)
      if (!syncedFromRedirect) {
        try {
          const res = await fetch('/api/auth/sync', { credentials: 'include', cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            if (data.user && isMounted) {
              setUser(data.user);
            }
          }
        } catch (err) {
          console.warn('Lỗi kiểm tra phiên từ cookie:', err);
        }
      }

      if (isMounted) {
        setLoading(false);
      }
    };

    bootstrapAuth();

    // 3. Lắng nghe trạng thái đăng nhập Firebase (chỉ đồng bộ khi có firebaseUser;
    // không tự xóa cookie session khi firebaseUser === null để tránh Safari ITP làm mất phiên)
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser || !isMounted) return;
      try {
        await syncSession(firebaseUser);
      } catch (err) {
        console.warn('onAuthStateChanged error:', err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const loginWithGoogle = async () => {
    setAuthError(null);
    setLoading(true);
    try {
      // Ưu tiên signInWithPopup trước cho tất cả trình duyệt Desktop (kể cả Safari trên MacBook!)
      // vì Safari macOS chặn third-party storage khi signInWithRedirect nhưng cho phép Popup từ thao tác click trực tiếp.
      try {
        const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
        if (result.user) {
          await syncSession(result.user);
        }
        return;
      } catch (popupErr: any) {
        const ignoredCodes = [
          'auth/popup-closed-by-user',
          'auth/cancelled-popup-request',
          'auth/user-cancelled',
        ];
        if (ignoredCodes.includes(popupErr?.code)) {
          return;
        }

        const msgLower = (popupErr?.message || '').toLowerCase();
        const shouldFallbackToRedirect =
          isIOSWebKit() ||
          popupErr?.code === 'auth/popup-blocked' ||
          popupErr?.code === 'auth/operation-not-supported-in-this-environment' ||
          msgLower.includes('blocked') ||
          msgLower.includes('database is closing') ||
          msgLower.includes('indexeddb');

        if (shouldFallbackToRedirect) {
          console.warn('[AUTH] Popup không khả dụng, chuyển sang Redirect flow...', popupErr?.code);
          await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
          return;
        }

        throw popupErr;
      }
    } catch (err: any) {
      console.error('Lỗi khi đăng nhập Google:', err);
      const errMsg = 'Không thể hoàn tất đăng nhập Google: ' + (err?.message || 'Lỗi kết nối');
      setAuthError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      await firebaseSignOut(auth).catch(() => {});
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
      setUser(null);
      setAuthError(null);
      window.location.href = '/';
    } catch (err) {
      console.error('Lỗi đăng xuất:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, authError, clearAuthError, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
export default AuthContext;
