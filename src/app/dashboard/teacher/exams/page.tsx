import React from 'react';
import { getSupabaseServerClient, verifySessionToken } from '@/lib/supabase';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import TeacherExamsClient from './TeacherExamsClient';
import { ClipboardList } from 'lucide-react';
import { getExamMetadataStore } from '@/lib/examAssignmentsStore';

export const dynamic = 'force-dynamic';

export default async function TeacherExamsPage() {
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

  // 1. Lấy thông tin vai trò, danh sách lớp và môn học phụ trách
  const [
    profileRes,
    assignmentsRes,
    allSubjectsRes,
    allClassesRes
  ] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', teacherId).single(),
    supabase.from('teacher_classes').select('*, classes(*), subjects(*)').eq('teacher_id', teacherId),
    supabase.from('subjects').select('*'),
    supabase.from('classes').select('*')
  ]);

  const userRole = profileRes.data?.role || payload.role || 'teacher';
  const isSystemAdmin = userRole === 'admin';
  const assignments = assignmentsRes.data || [];
  const allSubjects = allSubjectsRes.data || [];
  const allClasses = allClassesRes.data || [];

  // Lọc các môn học được phân công cho Giáo viên
  const assignedSubjectsMap = new Map<string, any>();
  assignments.forEach((a: any) => {
    if (a.subject_id && a.subjects) {
      assignedSubjectsMap.set(a.subject_id, a.subjects);
    }
  });

  const assignedSubjects = Array.from(assignedSubjectsMap.values());

  // NGUYÊN TẮC: Giáo viên môn nào thì CHỈ ĐƯỢC soạn đề và quản lý đề thi môn đó!
  // Chỉ tài khoản System Admin mới được quản lý tất cả các môn.
  const allowedSubjects = isSystemAdmin
    ? allSubjects
    : assignedSubjects;

  const subjectIds = allowedSubjects.map((s: any) => s.id);
  const teacherClassIds = assignments.map((a: any) => a.class_id).filter(Boolean);
  const allowedClasses = teacherClassIds.length > 0
    ? allClasses.filter((c: any) => teacherClassIds.includes(c.id))
    : (isSystemAdmin ? allClasses : []);

  // 2. Lấy toàn bộ đề thi, chương học của ĐÚNG CÁC MÔN ĐƯỢC PHÂN CÔNG
  const [
    examsRes,
    allChaptersRes,
    studentsRes
  ] = await Promise.all([
    supabase.from('exams').select('*, subjects(*)').in('subject_id', subjectIds.length > 0 ? subjectIds : [crypto.randomUUID()]).order('created_at', { ascending: false }),
    supabase.from('chapters').select('*, lessons(*)').in('subject_id', subjectIds.length > 0 ? subjectIds : [crypto.randomUUID()]),
    supabase.from('student_details').select('*, classes(*)').in('class_id', teacherClassIds.length > 0 ? teacherClassIds : (isSystemAdmin && allClasses.length > 0 ? allClasses.map((c: any) => c.id) : [crypto.randomUUID()]))
  ]);

  const exams = examsRes.data || [];
  const chapters = allChaptersRes.data || [];
  const students = studentsRes.data || [];
  const examIds = exams.map((e: any) => e.id);

  // 3. Lấy câu hỏi, kết quả thi và phân công giao bài (kết hợp store bền vững và DB)
  const [
    questionsRes,
    examResultsRes,
    examAssignmentsRes,
    metadataStore
  ] = await Promise.all([
    supabase.from('questions').select('*').in('exam_id', examIds.length > 0 ? examIds : [crypto.randomUUID()]),
    supabase.from('exam_results').select('*').in('exam_id', examIds.length > 0 ? examIds : [crypto.randomUUID()]),
    supabase.from('exam_assignments').select('*, classes(*)').in('exam_id', examIds.length > 0 ? examIds : [crypto.randomUUID()]),
    getExamMetadataStore()
  ]);

  // Hợp nhất phân công từ Store bền vững Supabase Cloud
  const dbAssignments = examAssignmentsRes.data || [];
  const storedAssignments = metadataStore.assignments.map(a => {
    const matchedClass = allClasses.find((c: any) => c.id === a.class_id);
    return {
      ...a,
      classes: matchedClass || { id: a.class_id, name: 'Lớp học' }
    };
  });

  // Hợp nhất tránh trùng lặp
  const mergedAssignmentsMap = new Map<string, any>();
  dbAssignments.forEach((item: any) => {
    mergedAssignmentsMap.set(`${item.exam_id}_${item.class_id}`, item);
  });
  storedAssignments.forEach((item: any) => {
    mergedAssignmentsMap.set(`${item.exam_id}_${item.class_id}`, item);
  });
  const finalExamAssignments = Array.from(mergedAssignmentsMap.values());

  return (
    <div className="space-y-6 w-full animate-fade-in">
      {/* HEADER QUẢN LÝ & SOẠN ĐỀ THI (FUTURE BLUE 2.0 ĐỒNG BỘ) */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1B55] via-[#1746D1] to-[#087CFF] p-6 sm:p-8 text-white shadow-xl shadow-blue-500/10 border border-[#00DFFF]/30">
        <div className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-[#00DFFF]/15 blur-3xl pointer-events-none" />
        <div className="absolute right-1/4 -bottom-16 h-48 w-48 rounded-full bg-[#087CFF]/20 blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur-md px-3.5 py-1 text-xs font-bold text-[#00DFFF] border border-white/15">
              <ClipboardList className="h-3.5 w-3.5 text-[#00DFFF]" />
              <span>
                {allowedSubjects.length > 0
                  ? `Ngân Hàng Đề Thi Môn: ${allowedSubjects.map(s => s.name).join(', ')}`
                  : 'Ngân Hàng Đề Thi & Khảo Thí'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black font-heading text-white uppercase tracking-tight m-0">
              Biên Soạn &amp; Quản Lý Đề Thi
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed font-medium m-0">
              {allowedSubjects.length > 0
                ? `Soạn đề kiểm tra định kỳ (15p, 45p, giữa kỳ), đề thi thử THPT Quốc Gia & V-SAT cho môn: ${allowedSubjects.map(s => s.name).join(', ')}.`
                : 'Soạn đề kiểm tra định kỳ (15p, 45p, giữa kỳ), đề thi thử THPT Quốc Gia & V-SAT, giao bài cho lớp và theo dõi nộp bài chuẩn LMS.'}
            </p>
          </div>
        </div>
      </div>

      {allowedSubjects.length === 0 ? (
        <div className="bg-card border border-amber-500/30 rounded-2xl p-8 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <ClipboardList className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-foreground">Chưa có phân công môn học</h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
            Tài khoản của Thầy/Cô chưa được phân công môn học giảng dạy nào trên hệ thống. 
            Theo quy định, Thầy/Cô chỉ được biên soạn và quản lý đề thi cho môn học được phân công. 
            Vui lòng liên hệ Quản trị viên để được gán môn học trước khi bắt đầu tạo đề thi.
          </p>
        </div>
      ) : (
        <TeacherExamsClient
          exams={exams}
          questions={questionsRes.data || []}
          examResults={examResultsRes.data || []}
          examAssignments={finalExamAssignments}
          assignments={assignments}
          allSubjects={allowedSubjects}
          allClasses={allowedClasses}
          students={students}
          chapters={chapters}
          token={token}
          teacherId={teacherId}
        />
      )}
    </div>
  );
}
