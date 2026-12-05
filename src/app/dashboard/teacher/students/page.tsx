import React from 'react';
import { getSupabaseServerClient, verifySessionToken, fetchAllRowsByIds } from '@/lib/supabase';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import TeacherStudentsClient from './TeacherStudentsClient';
import { Users } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function TeacherStudentsPage() {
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

  // 0. Lấy profile của giáo viên hiện tại để kiểm tra vai trò
  const { data: teacherProfile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', teacherId)
    .single();

  const userRole = teacherProfile?.role || 'teacher';
  const isHOD = userRole === 'head_of_department';

  // 1. Xác định môn học phụ trách của Giáo viên / Trưởng bộ môn
  const { data: myTeaching } = await supabase
    .from('teacher_classes')
    .select('subject_id, subjects(*)')
    .eq('teacher_id', teacherId);

  const mySubjectId = myTeaching?.[0]?.subject_id || '';

  // 2. Phân công & Lớp học: HOD thấy toàn bộ lớp của môn mình, GVBM chỉ thấy lớp của mình
  let assignmentQuery = supabase.from('teacher_classes').select('*, classes(*), subjects(*)');
  if (isHOD && mySubjectId) {
    assignmentQuery = assignmentQuery.eq('subject_id', mySubjectId);
  } else {
    assignmentQuery = assignmentQuery.eq('teacher_id', teacherId);
  }

  const [
    assignmentsRes,
    allClassesRes,
    allTeachersRes,
    chaptersRes,
    allExamsRes,
    examAssignmentsRes
  ] = await Promise.all([
    assignmentQuery,
    supabase.from('classes').select('id, name, group_type, academic_year').order('name'),
    supabase.from('profiles').select('id, email, role').in('role', ['teacher', 'head_of_department']),
    supabase.from('chapters').select('id, title, subject_id, order_index, lessons(id, title, chapter_id, order_index)'),
    supabase.from('exams').select('id, title, subject_id, exam_type, duration_minutes, created_at, subjects(id, name)').order('created_at', { ascending: false }),
    supabase.from('exam_assignments').select('id, exam_id, class_id, teacher_id, due_date, start_date, note, score_weight, created_at, classes(id, name)')
  ]);

  const assignments = assignmentsRes.data || [];
  const allClasses = allClassesRes.data || [];
  const allTeachers = allTeachersRes.data || [];
  const chapters = chaptersRes.data || [];
  const allExams = allExamsRes.data || [];
  const examAssignments = examAssignmentsRes.data || [];

  const classIds = assignments.map((a: any) => a.class_id).filter(Boolean);
  const studentList = await fetchAllRowsByIds(
    classIds,
    (chunk, from, to) =>
      supabase
        .from('student_details')
        .select('student_id, mshs, full_name, class_id, classes(id, name, group_type, academic_year)', { count: 'exact' })
        .in('class_id', chunk)
        .order('student_id', { ascending: true })
        .range(from, to)
  );
  const studentUserIds = studentList.map((s: any) => s.student_id);

  // 2. TỐI ƯU TRUY VẤN SONG SONG CHO CÁC DỮ LIỆU CÒN LẠI (CHỈ SELECT CÁC CỘT CẦN THIẾT ĐỂ TRÁNH VƯỢT GIỚI HẠN PAYLOAD SERVER COMPONENT)
  const [
    studentProfilesData,
    progressData,
    logsData,
    examResultsData
  ] = await Promise.all([
    fetchAllRowsByIds(
      studentUserIds,
      (chunk, from, to) =>
        supabase
          .from('profiles')
          .select('id, email, role', { count: 'exact' })
          .in('id', chunk)
          .order('id', { ascending: true })
          .range(from, to)
    ),
    fetchAllRowsByIds(
      studentUserIds,
      (chunk, from, to) =>
        supabase
          .from('study_progress')
          .select('id, student_id, lesson_id, completed, last_accessed_at', { count: 'exact' })
          .in('student_id', chunk)
          .order('id', { ascending: true })
          .range(from, to)
    ),
    fetchAllRowsByIds(
      studentUserIds,
      (chunk, from, to) =>
        supabase
          .from('study_logs')
          .select('id, student_id, lesson_id, duration_seconds, created_at', { count: 'exact' })
          .in('student_id', chunk)
          .order('created_at', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to)
    ),
    fetchAllRowsByIds(
      studentUserIds,
      (chunk, from, to) =>
        supabase
          .from('exam_results')
          .select('id, exam_id, student_id, score, correct_answers, total_questions, time_spent_seconds, created_at, exams(id, title, subject_id, exam_type, duration_minutes, subjects(id, name))', { count: 'exact' })
          .in('student_id', chunk)
          .order('created_at', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to)
    )
  ]);

  return (
    <div className="space-y-6 w-full animate-fade-in">
      {/* HEADER QUẢN LÝ HỌC SINH (CHUẨN FPREP BANNER) */}
      <div className="flat-card flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative overflow-hidden">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#e7f1ff] dark:bg-primary/20 px-3 py-0.5 text-xs font-bold text-primary border border-[#b6d4fe] dark:border-primary/30">
            <Users className="h-3.5 w-3.5" /> Theo dõi & Giám sát Tự học Khối 12
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-secondary dark:text-foreground tracking-tight m-0">
            Theo Dõi Tiến Trình Học Sinh
          </h1>
          <p className="text-xs text-[#6c757d] dark:text-muted-foreground font-semibold m-0">
            Quản lý danh sách lớp học, phân công giảng dạy và theo dõi chi tiết điểm số, thời lượng học của từng học sinh.
          </p>
        </div>
      </div>

      <TeacherStudentsClient
        assignments={assignments}
        students={studentList}
        studentProfiles={studentProfilesData}
        allClasses={allClasses}
        progress={progressData}
        logs={logsData}
        examResults={examResultsData}
        chapters={chapters}
        token={token}
        teacherId={teacherId}
        userRole={userRole}
        allTeachers={allTeachers}
        allExams={allExams}
        examAssignments={examAssignments}
      />
    </div>
  );
}
