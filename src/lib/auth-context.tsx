'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  auth,
  googleProvider,
  isSafariBrowser,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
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
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  loginWithGoogle: async () => {},
  logout: async () => {}
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Đồng bộ hóa Firebase ID Token sang Custom Supabase JWT
  const syncSession = async (firebaseUser: FirebaseUser) => {
    try {
      const idToken = await firebaseUser.getIdToken(true);
      const res = await fetch('/api/auth/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }).catch((fetchErr) => {
        console.warn('[AUTH SYNC] Lỗi kết nối mạng:', fetchErr);
        return null;
      });
      
      if (res && res.ok) {
        const data = await res.json();
        setUser(data.user);
      } else {
        console.warn('[AUTH SYNC] Không thể đồng bộ phiên làm việc.');
        setUser(null);
      }
    } catch (err) {
      console.warn('[AUTH SYNC] Ngoại lệ xác thực:', err);
      setUser(null);
    }
  };

  useEffect(() => {
    let isMounted = true;

    // 1. Khởi tạo ngay từ Cookie qua API /api/auth/sync
    const initSessionFromCookie = async () => {
      try {
        const res = await fetch('/api/auth/sync');
        if (res.ok) {
          const data = await res.json();
          if (data.user && isMounted) {
            setUser(data.user);
            setLoading(false);
          }
        }
      } catch (err) {
        console.warn('Lỗi kiểm tra phiên từ cookie:', err);
      }
    };

    initSessionFromCookie();

    // 2. Xử lý kết quả Redirect (Safari/iOS) sau khi trang tải lại
    const handleRedirectResult = async () => {
      try {
        const result = await getRedirectResult(auth);
        if (result?.user) {
          await syncSession(result.user);
        }
      } catch (err: any) {
        // Bỏ qua nếu không có redirect result đang chờ
        if (err?.code !== 'auth/no-current-user') {
          console.warn('[AUTH REDIRECT] Lỗi xử lý redirect result:', err?.message || err);
        }
      }
    };

    handleRedirectResult();

    // 3. Lắng nghe trạng thái đăng nhập Firebase
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          await syncSession(firebaseUser);
        } else {
          setUser(null);
        }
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
    setLoading(true);
    try {
      if (isSafariBrowser()) {
        // Safari / iOS WebKit: chặn IndexedDB trong popup → dùng Redirect thay thế
        await signInWithRedirect(auth, googleProvider);
        // Trình duyệt sẽ chuyển hướng ra ngoài → kết quả được xử lý ở handleRedirectResult() khi trang tải lại
        return;
      }

      // Các trình duyệt khác (Chrome, Firefox, Edge trên desktop): dùng Popup
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        await syncSession(result.user);
      }
    } catch (err: any) {
      console.error('Lỗi khi đăng nhập Google:', err);
      const ignoredCodes = [
        'auth/popup-closed-by-user',
        'auth/cancelled-popup-request',
        'auth/user-cancelled',
      ];
      if (!ignoredCodes.includes(err?.code)) {
        // Thử fallback sang Redirect nếu Popup bị chặn (ví dụ: trình duyệt chặn popup)
        const isPopupBlocked =
          err?.code === 'auth/popup-blocked' ||
          (err?.message || '').toLowerCase().includes('blocked') ||
          (err?.message || '').toLowerCase().includes('database is closing') ||
          (err?.message || '').toLowerCase().includes('indexeddb');

        if (isPopupBlocked) {
          console.warn('[AUTH] Popup bị chặn hoặc IndexedDB lỗi, chuyển sang Redirect flow...');
          try {
            await signInWithRedirect(auth, googleProvider);
            return;
          } catch (redirectErr: any) {
            console.error('[AUTH] Redirect flow cũng thất bại:', redirectErr);
          }
        }

        alert('Không thể hoàn tất đăng nhập Google: ' + (err.message || 'Lỗi kết nối'));
      }
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      await firebaseSignOut(auth).catch(() => {});
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      setUser(null);
      window.location.href = '/';
    } catch (err) {
      console.error('Lỗi đăng xuất:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
export default AuthContext;
