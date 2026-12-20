import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { supabaseAdmin, getSupabaseServerClient, verifySessionToken } from '@/lib/supabase';
import StudentDashboardClient from '../StudentDashboardClient';
import { filterSubjectsForStudentClass } from '@/lib/schoolUtils';
import { sortSubjectsForStudent } from '@/lib/electiveUtils';

export const dynamic = 'force-dynamic';

export default async function StudentSubjectsPage() {
  // 1. Xác thực học sinh
  const cookieStore = await cookies();
  const token = cookieStore.get('supabase-jwt')?.value || '';
  if (!token) {
    redirect('/');
  }

  const payload = verifySessionToken(token);
  if (!payload || !payload.sub) {
    redirect('/');
  }
  const studentId = payload.sub;

  const supabase = (await getSupabaseServerClient()) || supabaseAdmin;
  if (!supabase) {
    redirect('/dashboard/student');
  }

  // 2. Lấy thông tin lớp học và ban học sinh
  const { data: studentDetail } = await supabase
    .from('student_details')
    .select('*, classes(*)')
    .eq('student_id', studentId)
    .maybeSingle();

  const className = studentDetail?.classes?.name || '';
  const groupType = studentDetail?.classes?.group_type || 'T';

  // 3. TỐI ƯU TRUY VẤN SONG SONG BẰNG PROMISE.ALL
  const [
    subjectsRes,
    chaptersRes,
    progressRes,
    examsRes,
    profileSettingsRes
  ] = await Promise.all([
    supabase.from('subjects').select('*').order('name'),
    supabase.from('chapters').select('*, lessons(*)').order('order_index', { ascending: true }),
    supabase.from('study_progress').select('*').eq('student_id', studentId),
    supabase.from('exams').select('*'),
    supabase
      .from('audit_logs')
      .select('new_values, created_at')
      .eq('target_table', 'student_details')
      .eq('action', 'UPDATE_STUDENT_PROFILE_SETTINGS')
      .eq('target_id', studentId)
      .order('created_at', { ascending: false })
      .limit(1)
  ]);

  const savedSettings = profileSettingsRes.data?.[0]?.new_values || {};
  const rawElectiveIds: string[] = Array.isArray(savedSettings.elective_subject_ids)
    ? savedSettings.elective_subject_ids
    : (Array.isArray(studentDetail?.graduation_subjects) ? studentDetail.graduation_subjects : []);

  const filteredSubjects = filterSubjectsForStudentClass(subjectsRes.data || [], className, groupType);
  const subjects = sortSubjectsForStudent(filteredSubjects, rawElectiveIds, groupType);
  const subjectIds = new Set(subjects.map((s: any) => s.id));
  const chapters = (chaptersRes.data || []).filter((c: any) => subjectIds.has(c.subject_id));
  const progress = progressRes.data || [];
  const exams = (examsRes.data || []).filter((e: any) => subjectIds.has(e.subject_id));

  return (
    <div className="w-full animate-fade-in">
      <StudentDashboardClient 
        subjects={subjects}
        chapters={chapters}
        progress={progress}
        exams={exams}
        examResults={[]}
      />
    </div>
  );
}
