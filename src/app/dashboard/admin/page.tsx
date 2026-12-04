import { getSupabaseServerClient, verifySessionToken, fetchAllRows } from '@/lib/supabase';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import AdminDashboardClient from './AdminDashboardClient';
import { Shield, Sparkles, Activity, CheckCircle2, Calendar } from 'lucide-react';
import { getExamMetadataStore } from '@/lib/examAssignmentsStore';
import { getOperatingAcademicYear } from '@/lib/schoolUtils';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('supabase-jwt')?.value || '';
  if (!token) {
    redirect('/');
  }

  const payload = verifySessionToken(token);
  if (!payload || !payload.sub) {
    redirect('/');
  }
  if (payload.role !== 'admin') {
    redirect('/dashboard');
  }
  const currentUserId = payload.sub;
  const adminEmail = payload.email || 'Admin';

  const supabase = await getSupabaseServerClient();

  // TỐI ƯU TRUY VẤN SONG SONG BẰNG PROMISE.ALL (VƯỢT GIỚI HẠN 1000 DÒNG MẶC ĐỊNH CỦA SUPABASE, CHỐNG TIMEOUT)
  const [
    profilesData,
    auditLogsRes,
    studentElectiveLogsData,
    studyLogsData,
    studyProgressData,
    studentDetailsData,
    lessonsRes,
    classesRes,
    subjectsRes,
    teacherClassesRes,
    examsRes,
    questionsData,
    examResultsData,
    metadataStore
  ] = await Promise.all([
    fetchAllRows(
      (from, to) =>
        supabase
          .from('profiles')
          .select('id, email, role, created_at', { count: 'exact' })
          .order('created_at', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to),
      1000,
      10000
    ),
    supabase.from('audit_logs').select('id, actor_id, action, target_table, target_id, new_values, created_at, actor:profiles(email)').order('created_at', { ascending: false }).limit(300),
    fetchAllRows(
      (from, to) =>
        supabase
          .from('audit_logs')
          .select('id, target_id, target_table, action, new_values, created_at', { count: 'exact' })
          .eq('target_table', 'student_details')
          .eq('action', 'UPDATE_STUDENT_PROFILE_SETTINGS')
          .order('created_at', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to),
      1000,
      10000
    ),
    fetchAllRows(
      (from, to) =>
        supabase
          .from('study_logs')
          .select('id, student_id, lesson_id, duration_seconds, created_at', { count: 'exact' })
          .order('created_at', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to),
      1000,
      6000
    ),
    fetchAllRows(
      (from, to) =>
        supabase
          .from('study_progress')
          .select('student_id, lesson_id, completed', { count: 'exact' })
          .order('student_id', { ascending: true })
          .order('lesson_id', { ascending: true })
          .range(from, to),
      1000,
      6000
    ),
    fetchAllRows(
      (from, to) =>
        supabase
          .from('student_details')
          .select('student_id, mshs, full_name, class_id', { count: 'exact' })
          .order('student_id', { ascending: true })
          .range(from, to),
      1000,
      10000
    ),
    supabase.from('lessons').select('id, title, chapter_id'),
    supabase.from('classes').select('id, name, group_type, academic_year').order('name', { ascending: true }),
    supabase.from('subjects').select('id, name, group_type').order('name', { ascending: true }),
    supabase.from('teacher_classes').select('id, teacher_id, class_id, subject_id'),
    supabase.from('exams').select('id, title, subject_id, exam_type, duration_minutes, created_at'),
    fetchAllRows(
      (from, to) =>
        supabase
          .from('questions')
          .select('id, exam_id, question_type, level', { count: 'exact' })
          .order('id', { ascending: true })
          .range(from, to),
      1000,
      15000
    ),
    fetchAllRows(
      (from, to) =>
        supabase
          .from('exam_results')
          .select('id, exam_id, student_id, score, created_at', { count: 'exact' })
          .order('created_at', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to),
      1000,
      20000
    ),
    getExamMetadataStore()
  ]);

  const operatingAcademicYear = getOperatingAcademicYear(classesRes.data);

  // Cắt gọn new_values trong auditLogs để tránh RSC payload vượt giới hạn 4.5MB trên Vercel
  const trimAuditLog = (log: any) => {
    const nv = log?.new_values;
    const compactNv =
      nv && typeof nv === 'object'
        ? {
            ...(nv.email !== undefined ? { email: nv.email } : {}),
            ...(nv.role !== undefined ? { role: nv.role } : {}),
            ...(nv.full_name !== undefined ? { full_name: nv.full_name } : {}),
            ...(nv.fpt_name !== undefined ? { fpt_name: nv.fpt_name } : {}),
            ...(nv.mshs !== undefined ? { mshs: nv.mshs } : {}),
            ...(nv.class_id !== undefined ? { class_id: nv.class_id } : {}),
            ...(nv.background_url !== undefined ? { background_url: nv.background_url } : {}),
            ...(nv.avatar_url !== undefined ? { avatar_url: nv.avatar_url } : {}),
            ...(nv.elective_subject_ids !== undefined ? { elective_subject_ids: nv.elective_subject_ids } : {}),
            ...(nv.title !== undefined ? { title: nv.title } : {}),
          }
        : nv;
    return {
      id: log.id,
      actor_id: log.actor_id,
      action: log.action,
      target_table: log.target_table,
      target_id: log.target_id,
      created_at: log.created_at,
      ...(log.actor ? { actor: log.actor } : {}),
      new_values: compactNv,
    };
  };

  // Hợp nhất auditLogs (300 log gần nhất + các log chọn tổ hợp học sinh, không trùng id)
  const auditLogMap = new Map<string, any>();
  (auditLogsRes.data || []).forEach((log: any) => {
    if (log?.id) auditLogMap.set(log.id, trimAuditLog(log));
  });
  (studentElectiveLogsData || []).forEach((log: any) => {
    if (log?.id && !auditLogMap.has(log.id)) {
      auditLogMap.set(log.id, trimAuditLog(log));
    }
  });
  const mergedAuditLogs = Array.from(auditLogMap.values()).sort(
    (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  );

  return (
    <div className="space-y-6 w-full animate-fade-in">
      {/* ==================================================== */}
      {/* WELCOME BANNER ADMIN - FUTURE BLUE 2.0 */}
      {/* ==================================================== */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1B55] via-[#1746D1] to-[#087CFF] p-6 sm:p-8 text-white shadow-xl shadow-blue-500/10 border border-[#00DFFF]/30">
        {/* Họa tiết công nghệ AI phát sáng nền */}
        <div className="absolute -right-12 -top-12 h-64 w-64 rounded-full bg-[#00DFFF]/15 blur-3xl pointer-events-none" />
        <div className="absolute right-1/4 -bottom-16 h-48 w-48 rounded-full bg-[#087CFF]/20 blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur-md px-3.5 py-1 text-xs font-bold text-[#00DFFF] border border-white/15">
              <Sparkles className="h-3.5 w-3.5 text-[#00DFFF] animate-pulse" />
              <span>TRƯỜNG THPT FPT CẦN THƠ</span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black font-heading tracking-tight text-white! m-0 uppercase">
              Bảng Điều Khiển Quản Trị Hệ Thống
            </h1>

            <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed m-0 font-medium max-w-2xl">
              Trung tâm giám sát vận hành toàn diện FPREP: Theo dõi thời gian thực lượt học tập, phân quyền người dùng, quản lý học thuật và kiểm soát dữ liệu khảo thí.
            </p>
          </div>

          {/* Cụm thông tin Meta Capsules */}
          <div className="flex flex-wrap sm:flex-col gap-2.5 shrink-0 self-start lg:self-center">
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-xs">
              <Shield className="h-4 w-4 text-[#00DFFF]" />
              <div>
                <span className="text-[10px] text-blue-200 block uppercase font-bold">Tài khoản quản trị</span>
                <span className="font-extrabold text-white truncate max-w-[200px] block">{adminEmail}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-xs">
              <Calendar className="h-4 w-4 text-emerald-300" />
              <div>
                <span className="text-[10px] text-blue-200 block uppercase font-bold">Năm học vận hành</span>
                <span className="font-extrabold text-white">Niên khóa {operatingAcademicYear}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-xs text-emerald-300 font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>Trạng thái: Máy chủ hoạt động 100%</span>
            </div>
          </div>
        </div>
      </div>

      <AdminDashboardClient
        initialProfiles={profilesData}
        auditLogs={mergedAuditLogs}
        studyLogs={studyLogsData}
        studyProgress={studyProgressData}
        studentDetails={studentDetailsData}
        lessons={lessonsRes.data || []}
        initialClasses={classesRes.data || []}
        subjects={subjectsRes.data || []}
        initialTeacherClasses={teacherClassesRes.data || []}
        exams={examsRes.data || []}
        questions={questionsData}
        examResults={examResultsData}
        examMetadataStore={metadataStore}
        token={token}
        currentUserId={currentUserId}
        viewMode="home"
      />
    </div>
  );
}
