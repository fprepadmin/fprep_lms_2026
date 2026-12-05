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
 * Khởi tạo Supabase Client cho trình duyệt hoặc Client Components (dùng singleton trên globalThis để tránh tạo nhiều GoTrueClient giữa các chunk/HMR)
 */
const globalForSupabase = globalThis as unknown as {
  __fprepBrowserSupabase?: SupabaseClient;
};

export const createSupabaseClient = (_token?: string): SupabaseClient => {
  if (typeof window !== 'undefined' && globalForSupabase.__fprepBrowserSupabase) {
    return globalForSupabase.__fprepBrowserSupabase;
  }
  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    }
  });
  if (typeof window !== 'undefined') {
    globalForSupabase.__fprepBrowserSupabase = client;
  }
  return client;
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
 * Xác thực token session một cách an toàn và nhất quán trên toàn bộ Server Components & API.
 * Luôn yêu cầu chữ ký JWT hợp lệ — tuyệt đối không fallback sang jwt.decode() không kiểm chứng.
 */
export function verifySessionToken(token: string): { sub: string; email?: string; role?: string; [key: string]: any } | null {
  if (!token) return null;
  try {
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    return decoded && decoded.sub ? decoded : null;
  } catch {
    return null;
  }
}

/**
 * Lấy toàn bộ bản ghi từ một truy vấn Supabase vượt qua giới hạn mặc định 1000 dòng/request của PostgREST.
 * Nếu truyền `totalCount` hoặc truy vấn có `count`, tự động chạy song song các trang còn lại để tránh timeout.
 */
export async function fetchAllRows<T = any>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; count?: number | null; error: any }>,
  pageSize = 1000,
  maxRows = 15000
): Promise<T[]> {
  try {
    const firstRes = await buildQuery(0, pageSize - 1);
    if (firstRes.error || !firstRes.data || firstRes.data.length === 0) {
      return [];
    }

    const firstBatch = firstRes.data;
    if (firstBatch.length < pageSize) {
      return firstBatch;
    }

    // Nếu có exact count, chạy song song tất cả các trang còn lại
    if (typeof firstRes.count === 'number' && firstRes.count > pageSize) {
      const cappedTotal = Math.min(firstRes.count, maxRows);
      const promises: PromiseLike<{ data: T[] | null; count?: number | null; error: any }>[] = [];
      for (let from = pageSize; from < cappedTotal; from += pageSize) {
        const to = Math.min(from + pageSize - 1, cappedTotal - 1);
        promises.push(buildQuery(from, to));
      }
      const results = await Promise.all(promises);
      const allRows = [...firstBatch];
      for (const r of results) {
        if (!r.error && r.data && r.data.length > 0) {
          allRows.push(...r.data);
        }
      }
      return allRows;
    }

    // Fallback tuần tự có giới hạn an toàn nếu không có count
    const allRows: T[] = [...firstBatch];
    let from = pageSize;
    while (allRows.length < maxRows) {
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
  } catch (err) {
    console.warn('[fetchAllRows] Lỗi truy vấn phân trang:', err);
    return [];
  }
}

/**
 * Truy vấn toàn bộ bản ghi theo danh sách ID lớn: tự động chia nhỏ mảng ID (tránh lỗi URL quá dài)
 * và phân trang từng chunk để vượt qua giới hạn 1000 dòng/request của PostgREST.
 */
export async function fetchAllRowsByIds<T = any>(
  ids: string[],
  buildQuery: (chunk: string[], from: number, to: number) => PromiseLike<{ data: T[] | null; count?: number | null; error: any }>,
  chunkSize = 150,
  pageSize = 1000,
  maxRowsPerChunk = 15000
): Promise<T[]> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  const chunks: string[][] = [];
  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    chunks.push(uniqueIds.slice(i, i + chunkSize));
  }

  const results = await Promise.all(
    chunks.map((chunk) =>
      fetchAllRows<T>((from, to) => buildQuery(chunk, from, to), pageSize, maxRowsPerChunk)
    )
  );

  return results.flat();
}

export default supabase;
