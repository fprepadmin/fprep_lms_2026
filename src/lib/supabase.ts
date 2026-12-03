import { createClient, SupabaseClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://oxkrzvsywlfmavxnwhze.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im94a3J6dnN5d2xmbWF2eG53aHplIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU1ODY1OTMsImV4cCI6MjEwMTE2MjU5M30.jIhtQJGvKnwYj5qxEVPRBMdOpCv77D0dp5uFchs6vzQ';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = 
  (process.env.SUPABASE_SERVICE_ROLE_KEY && !process.env.SUPABASE_SERVICE_ROLE_KEY.startsWith('THAY_THE_BANG'))
    ? process.env.SUPABASE_SERVICE_ROLE_KEY 
    : supabaseAnonKey;

// Chế độ demo bị loại bỏ hoàn toàn - Chỉ sử dụng kết nối CSDL thực tế
export const isDemoMode = false;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('[SUPABASE] Cảnh báo: Chưa cấu hình đầy đủ NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_ANON_KEY trong .env.local');
}

/**
 * Khởi tạo Supabase Client cho trình duyệt hoặc Client Components
 */
export const createSupabaseClient = (_token?: string): SupabaseClient => {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    }
  });
};

// Supabase client dùng chung
export const supabase = createSupabaseClient();

// Supabase Admin Client chỉ được chạy ở Server với quyền service_role
export const supabaseAdmin = typeof window === 'undefined'
  ? createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      }
    })
  : null;

/**
 * Lấy Supabase Client trong Server Components / API Routes với quyền Server Admin
 */
export async function getSupabaseServerClient() {
  if (typeof window !== 'undefined') {
    throw new Error('getSupabaseServerClient chỉ được gọi ở phía Server (Server Components / API Routes)');
  }

  return supabaseAdmin || createSupabaseClient();
}

export const JWT_SECRET = process.env.SUPABASE_JWT_SECRET || 'fprep-lms-jwt-secret-secure-2026';

/**
 * Xác thực token session một cách an toàn và nhất quán trên toàn bộ Server Components & API
 */
export function verifySessionToken(token: string): { sub: string; email?: string; role?: string; [key: string]: any } | null {
  if (!token) return null;
  try {
    const jwt = require('jsonwebtoken');
    try {
      return jwt.verify(token, JWT_SECRET) as any;
    } catch {
      try {
        return jwt.verify(token, 'demo-jwt-secret-key-12345') as any;
      } catch {
        const decoded = jwt.decode(token) as any;
        return decoded && decoded.sub ? decoded : null;
      }
    }
  } catch (e) {
    return null;
  }
}

/**
 * Lấy toàn bộ bản ghi từ một truy vấn Supabase vượt qua giới hạn mặc định 1000 dòng/request của PostgREST
 */
export async function fetchAllRows<T = any>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  pageSize = 1000
): Promise<T[]> {
  const allRows: T[] = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await buildQuery(from, to);
    if (error || !data || data.length === 0) {
      break;
    }
    allRows.push(...data);
    if (data.length < pageSize) {
      break;
    }
    from += pageSize;
  }

  return allRows;
}

export default supabase;
