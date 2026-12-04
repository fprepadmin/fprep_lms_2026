import React from 'react';
import { getSupabaseServerClient, verifySessionToken, fetchAllRows, fetchAllRowsByIds } from '@/lib/supabase';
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

  const classIds = assignments.map((a: any) => a.class_id).filter(Boolean);
  const studentList = await fetchAllRowsByIds(
    classIds,
    (chunk, from, to) =>
      supabase
        .from('student_details')
        .select('*, classes(*)', { count: 'exact' })
        .in('class_id', chunk)
        .order('student_id', { ascending: true })
        .range(from, to)
  );
  const studentUserIds = studentList.map((s: any) => s.student_id);

  // 2. TỐI ƯU TRUY VẤN SONG SONG CHO CÁC DỮ LIỆU CÒN LẠI (VƯỢT GIỚI HẠN 1000 DÒNG)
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
          .select('*', { count: 'exact' })
          .in('id', chunk)
          .order('id', { ascending: true })
          .range(from, to)
    ),
    isHOD
      ? fetchAllRows(
          (from, to) =>
            supabase
              .from('study_progress')
              .select('*, lessons(*)', { count: 'exact' })
              .order('id', { ascending: true })
              .range(from, to),
          1000,
          10000
        )
      : fetchAllRowsByIds(
          studentUserIds,
          (chunk, from, to) =>
            supabase
              .from('study_progress')
              .select('*, lessons(*)', { count: 'exact' })
              .in('student_id', chunk)
              .order('id', { ascending: true })
              .range(from, to)
        ),
    isHOD
      ? fetchAllRows(
          (from, to) =>
            supabase
              .from('study_logs')
              .select('*, lessons(*)', { count: 'exact' })
              .order('created_at', { ascending: false })
              .order('id', { ascending: true })
              .range(from, to),
          1000,
          10000
        )
      : fetchAllRowsByIds(
          studentUserIds,
          (chunk, from, to) =>
            supabase
              .from('study_logs')
              .select('*, lessons(*)', { count: 'exact' })
              .in('student_id', chunk)
              .order('created_at', { ascending: false })
              .order('id', { ascending: true })
              .range(from, to)
        ),
    isHOD
      ? fetchAllRows(
          (from, to) =>
            supabase
              .from('exam_results')
              .select('id, exam_id, student_id, score, correct_answers, total_questions, time_spent_seconds, created_at, exams(*)', { count: 'exact' })
              .order('created_at', { ascending: false })
              .order('id', { ascending: true })
              .range(from, to),
          1000,
          20000
        )
      : fetchAllRowsByIds(
          studentUserIds,
          (chunk, from, to) =>
            supabase
              .from('exam_results')
              .select('id, exam_id, student_id, score, correct_answers, total_questions, time_spent_seconds, created_at, exams(*)', { count: 'exact' })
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
