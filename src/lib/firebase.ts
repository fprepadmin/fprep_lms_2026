import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBLk2Nv67CdWx0z9M_w_Ou96Fm7OyZzjoc',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'fprep-fschool.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'fprep-fschool',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'fprep-fschool.firebasestorage.app',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '42295130021',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:42295130021:web:7b2348af415010ce1c9a4c',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || undefined
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Yêu cầu chọn tài khoản mỗi lần bấm đăng nhập
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

/**
 * Phát hiện Safari / WebKit (bao gồm macOS Safari, iOS Safari, Chrome-on-iOS)
 * vì các trình duyệt này chặn IndexedDB trong popup cross-origin → dùng Redirect flow thay thế
 */
export function isSafariBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent;
  // Safari thuần: có "Safari" nhưng không có "Chrome" hay "CriOS" hay "FxiOS"
  const isSafariUA = /Safari/.test(ua) && !/Chrome/.test(ua) && !/CriOS/.test(ua) && !/FxiOS/.test(ua);
  // Chrome trên iOS cũng dùng WebKit nên cũng bị giới hạn tương tự
  const isChromeOnIOS = /CriOS/.test(ua);
  // Firefox trên iOS cũng dùng WebKit
  const isFirefoxOnIOS = /FxiOS/.test(ua);
  return isSafariUA || isChromeOnIOS || isFirefoxOnIOS;
}

export { signInWithPopup, signInWithRedirect, getRedirectResult, signOut };
export default app;
