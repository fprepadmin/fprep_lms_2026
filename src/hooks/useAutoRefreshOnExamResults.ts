'use client';

import { useCallback, useEffect, useRef, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

interface UseAutoRefreshOptions {
  /** Khoảng thời gian tự động làm mới nền (ms) khi tab đang hiển thị. Mặc định 20 giây. */
  intervalMs?: number;
  /** Thời gian tối thiểu giữa 2 lần refresh tự động (ms) để tránh gọi liên tục. */
  minThrottleMs?: number;
  /** Bật/tắt tự động làm mới. Mặc định true. */
  enabled?: boolean;
}

/**
 * Tự động đồng bộ dữ liệu Server Component khi có bài nộp mới (Supabase Realtime),
 * khi giáo viên quay lại tab trình duyệt, hoặc theo chu kỳ nền.
 */
export function useAutoRefreshOnExamResults(options: UseAutoRefreshOptions = {}) {
  const {
    intervalMs = 20000,
    minThrottleMs = 4000,
    enabled = true,
  } = options;

  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();
  const lastRefreshAtRef = useRef<number>(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshNow = useCallback((force = false) => {
    const now = Date.now();
    if (!force && now - lastRefreshAtRef.current < minThrottleMs) {
      return;
    }
    lastRefreshAtRef.current = now;
    startTransition(() => {
      router.refresh();
    });
  }, [minThrottleMs, router]);

  useEffect(() => {
    if (!enabled) return;

    const scheduleRefresh = () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        refreshNow(false);
      }, 600);
    };

    // 1. Lắng nghe Realtime từ Supabase khi bảng exam_results có thay đổi
    const channel = supabase
      .channel(`teacher-exam-results-${Math.random().toString(36).slice(2, 9)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'exam_results' },
        () => {
          scheduleRefresh();
        }
      )
      .subscribe();

    // 2. Làm mới khi giáo viên quay lại tab hoặc focus cửa sổ
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        refreshNow(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    // 3. Fallback polling khi tab đang mở (phòng trường hợp Realtime chưa bật trên bảng)
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshNow(false);
      }
    }, intervalMs);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      supabase.removeChannel(channel);
    };
  }, [enabled, intervalMs, refreshNow]);

  return { isRefreshing, refreshNow };
}
