import React from 'react';
import { getSupabaseServerClient, verifySessionToken } from '@/lib/supabase';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import TeacherSupportManager from '../TeacherSupportManager';
import { MessageSquare } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function TeacherSupportPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('supabase-jwt')?.value || '';
  if (!token) {
    redirect('/');
  }

  const payload = verifySessionToken(token);
  if (!payload || !payload.sub) {
    redirect('/');
  }
  const teacherId = payload.sub;

  const supabase = await getSupabaseServerClient();

  // TỐI ƯU TRUY VẤN SONG SONG PROMISE.ALL
  const [subjectsRes, supportRequestsRes] = await Promise.all([
    supabase.from('subjects').select('*'),
    supabase.from('support_requests').select('*').order('created_at', { ascending: false })
  ]);

  return (
    <div className="space-y-6 w-full animate-fade-in">
      {/* HEADER HỎI ĐÁP (FUTURE BLUE 2.0 ĐỒNG BỘ) */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1B55] via-[#1746D1] to-[#087CFF] p-6 sm:p-8 text-white shadow-xl shadow-blue-500/10 border border-[#00DFFF]/30">
        <div className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-[#00DFFF]/15 blur-3xl pointer-events-none" />
        <div className="relative z-10 space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur-md px-3.5 py-1 text-xs font-bold text-[#00DFFF] border border-white/15">
            <MessageSquare className="h-3.5 w-3.5 text-[#00DFFF]" />
            <span>Giải đáp thắc mắc học thuật</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black font-heading text-white uppercase tracking-tight m-0">
            Hỏi Đáp Hỗ Trợ Học Sinh
          </h1>
          <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed font-medium m-0">
            Xem và trả lời các thắc mắc chuyên môn do học sinh gửi lên hệ thống LMS.
          </p>
        </div>
      </div>

      <TeacherSupportManager
        initialRequests={supportRequestsRes.data || []}
        teacherId={teacherId || ''}
        token={token}
        subjects={subjectsRes.data || []}
      />
    </div>
  );
}
