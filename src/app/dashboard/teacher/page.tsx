import { getSupabaseServerClient, verifySessionToken, fetchAllRows, fetchAllRowsByIds } from '@/lib/supabase';
import { redirect } from 'next/navigation';
import { 
  GraduationCap, Bell, Calendar, BookOpen, Users, 
  Clock, CheckCircle, ChevronRight, Award, MessageSquare,
  FileText, ShieldCheck, ClipboardList, Plus, BarChart3,
  TrendingUp, CheckCircle2, AlertCircle, Sparkles, Send,
  HelpCircle, Layers, ArrowUpRight
} from 'lucide-react';
import Link from 'next/link';
import { cookies } from 'next/headers';
import AnnouncementManager from './AnnouncementManager';
import { getExamMetadataStore } from '@/lib/examAssignmentsStore';
import { getTeacherDisplayName, getOperatingAcademicYear } from '@/lib/schoolUtils';
import {
  buildElectiveCatalog,
  pickElectiveIdsWithDefaults,
  resolveElectiveSubjectIds,
} from '@/lib/electiveUtils';
import TeacherProfileHero, { TierStudentItem } from '@/components/teacher/TeacherProfileHero';
import AdminElectiveStatsSection from '@/components/admin/AdminElectiveStatsSection';

export const dynamic = 'force-dynamic';

export default async function TeacherDashboardPage() {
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
  const teacherEmail = payload.email || '';

  const supabase = await getSupabaseServerClient();

  // 1. TỐI ƯU TRUY VẤN SONG SONG BẰNG PROMISE.ALL
  const normalizedTeacherEmail = teacherEmail.trim().toLowerCase();
  const [
    profileRes,
    assignmentsRes,
    supportRequestsRes,
    announcementsRes,
    teacherAvatarLogRes,
    teacherNameLogsRes,
    studentSettingsLogsData,
    allStudentsData,
    allSubjectsRes
  ] = await Promise.all([
    supabase.from('profiles').select('role, email').eq('id', teacherId).maybeSingle(),
    supabase.from('teacher_classes').select('*, classes(*), subjects(*)').eq('teacher_id', teacherId),
    supabase.from('support_requests').select('*').order('created_at', { ascending: false }),
    supabase.from('announcements').select('*').or(`target_type.eq.all,target_type.eq.teachers,and(target_type.eq.individual,target_user_id.eq.${teacherId}),target_type.is.null`).order('created_at', { ascending: false }),
    supabase
      .from('audit_logs')
      .select('new_values, created_at')
      .eq('target_table', 'profiles')
      .eq('action', 'UPDATE_TEACHER_PROFILE_SETTINGS')
      .eq('target_id', teacherId)
      .order('created_at', { ascending: false })
      .limit(1),
    supabase
      .from('audit_logs')
      .select('target_id, new_values, old_values, created_at')
      .eq('target_table', 'profiles')
      .or(`target_id.eq.${teacherId}${normalizedTeacherEmail ? `,new_values->>email.eq.${normalizedTeacherEmail}` : ''}`)
      .order('created_at', { ascending: false })
      .limit(20),
    fetchAllRows(
      (from, to) =>
        supabase
          .from('audit_logs')
          .select('target_id, target_table, action, new_values, created_at', { count: 'exact' })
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
          .from('student_details')
          .select('student_id, full_name, mshs, class_id, classes(id, name, group_type, academic_year)', { count: 'exact' })
          .order('student_id', { ascending: true })
          .range(from, to),
      1000,
      10000
    ),
    supabase.from('subjects').select('id, name, group_type').order('name')
  ]);

  const userRole = profileRes.data?.role || payload.role || 'teacher';
  const roleLabel =
    userRole === 'head_of_department'
      ? 'Trưởng bộ môn'
      : userRole === 'admin'
      ? 'Quản trị viên'
      : 'Giáo viên';
  const teacherNames = getTeacherDisplayName(
    { id: teacherId, email: teacherEmail },
    teacherNameLogsRes.data || []
  );
  const teacherFullName = teacherNames.fullName || (teacherEmail ? teacherEmail.split('@')[0].toUpperCase() : 'Giáo viên');
  const initialAvatarUrl: string | null =
    typeof teacherAvatarLogRes.data?.[0]?.new_values?.avatar_url === 'string' &&
    teacherAvatarLogRes.data[0].new_values.avatar_url.trim()
      ? teacherAvatarLogRes.data[0].new_values.avatar_url.trim()
      : null;

  const assignments = assignmentsRes.data || [];
  const announcements = announcementsRes.data || [];
  const allGradeStudents = allStudentsData || [];
  const allSubjects = allSubjectsRes.data || [];

  const classIds = Array.from(new Set(assignments.map((a: any) => a.class_id).filter(Boolean)));
  const teacherClassesMap = new Map<string, any>();
  assignments.forEach((a: any) => {
    if (a.classes?.id && !teacherClassesMap.has(a.classes.id)) {
      teacherClassesMap.set(a.classes.id, a.classes);
    }
  });
  const teacherClasses = Array.from(teacherClassesMap.values());
  const subjectIds = Array.from(new Set(assignments.map((a: any) => a.subject_id).filter(Boolean)));
  const assignedSubjects: string[] = Array.from(new Set(assignments.map((a: any) => a.subjects?.name).filter(Boolean)));
  const assignedClasses: string[] = Array.from(new Set(assignments.map((a: any) => a.classes?.name).filter(Boolean)));
  const academicYear = getOperatingAcademicYear(teacherClasses);

  // 2. Truy vấn học sinh & học liệu thuộc các lớp phụ trách (chỉ lấy các cột cần thiết để tránh phình RSC payload)
  const [studentsData, chaptersRes, examsRes, allExamsRes, examAssignmentsRes, metadataStore] = await Promise.all([
    fetchAllRowsByIds(
      classIds,
      (chunk, from, to) =>
        supabase
          .from('student_details')
          .select('student_id, full_name, mshs, class_id, classes(id, name, group_type, academic_year)', { count: 'exact' })
          .in('class_id', chunk)
          .order('student_id', { ascending: true })
          .range(from, to)
    ),
    supabase.from('chapters').select('id, subject_id, lessons(id, title)').in('subject_id', subjectIds.length > 0 ? subjectIds : [crypto.randomUUID()]),
    supabase.from('exams').select('id, title, duration_minutes, created_at, subject_id, exam_type').in('subject_id', subjectIds.length > 0 ? subjectIds : [crypto.randomUUID()]),
    supabase.from('exams').select('id, title, subject_id, exam_type'),
    supabase.from('exam_assignments').select('id, exam_id, class_id, teacher_id, due_date, start_date, created_at, classes(id, name, group_type)').in('class_id', classIds.length > 0 ? classIds : [crypto.randomUUID()]),
    getExamMetadataStore()
  ]);

  const students = studentsData || [];
  const studentIds = students.map((s: any) => s.student_id);
  const chapters = chaptersRes.data || [];
  const exams = examsRes.data || [];
  const allExams = allExamsRes.data || exams;
  const subjectExamIdSet = new Set(exams.map((e: any) => e.id));
  const subjectLessonIdSet = new Set(
    chapters.flatMap((c: any) => (c.lessons || []).map((l: any) => l.id))
  );

  // 3. Phân công giao bài & Kết quả học sinh
  const dbAssignments = examAssignmentsRes.data || [];
  const storedAssignments = (metadataStore.assignments || []).filter((a: any) => 
    classIds.includes(a.class_id) || a.teacher_id === teacherId
  );
  
  const assignmentMap = new Map<string, any>();
  dbAssignments.forEach((a: any) => assignmentMap.set(`${a.exam_id}_${a.class_id}`, a));
  storedAssignments.forEach((a: any) => assignmentMap.set(`${a.exam_id}_${a.class_id}`, a));
  const allAssignments = Array.from(assignmentMap.values());

  let examResults: any[] = [];
  let rawAllExamResults: any[] = [];
  let recentProgressWithNames: any[] = [];
  let studyLogs: any[] = [];
  let rawAllStudyLogs: any[] = [];
  let allStudyProgress: any[] = [];
  let rawAllStudyProgress: any[] = [];

  if (studentIds.length > 0) {
    const [rawResultsData, recentProgRes, rawStudyLogsData, rawAllProgData] = await Promise.all([
      // Không select cột answers JSON để tránh vượt giới hạn 4.5MB RSC payload trên Vercel
      fetchAllRowsByIds(
        studentIds,
        (chunk, from, to) =>
          supabase
            .from('exam_results')
            .select('id, exam_id, student_id, score, created_at, exams(id, title, subject_id, exam_type)', { count: 'exact' })
            .in('student_id', chunk)
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to)
      ),
      supabase.from('study_progress').select('id, student_id, lesson_id, completed, last_accessed_at, lessons(id, title)').in('student_id', studentIds.slice(0, 150)).eq('completed', true).order('last_accessed_at', { ascending: false }).limit(5),
      fetchAllRowsByIds(
        studentIds,
        (chunk, from, to) =>
          supabase
            .from('study_logs')
            .select('id, student_id, lesson_id, duration_seconds', { count: 'exact' })
            .in('student_id', chunk)
            .order('id', { ascending: true })
            .range(from, to)
      ),
      fetchAllRowsByIds(
        studentIds,
        (chunk, from, to) =>
          supabase
            .from('study_progress')
            .select('id, student_id, lesson_id, completed', { count: 'exact' })
            .in('student_id', chunk)
            .order('id', { ascending: true })
            .range(from, to)
      )
    ]);

    // Lọc kết quả làm bài thuộc đúng môn giáo viên dạy (dùng cho Hero & Phổ điểm môn dạy)
    const rawResults = rawResultsData || [];
    rawAllExamResults = rawResults;
    examResults = subjectIds.length > 0
      ? rawResults.filter((r: any) => {
          const joinedSubId = Array.isArray(r.exams) ? r.exams[0]?.subject_id : r.exams?.subject_id;
          return subjectExamIdSet.has(r.exam_id) || (joinedSubId && subjectIds.includes(joinedSubId));
        })
      : rawResults;

    rawAllStudyLogs = rawStudyLogsData || [];
    rawAllStudyProgress = rawAllProgData || [];

    studyLogs = rawAllStudyLogs.filter(
      (l: any) => subjectLessonIdSet.size === 0 || !l.lesson_id || subjectLessonIdSet.has(l.lesson_id)
    );
    allStudyProgress = rawAllStudyProgress.filter(
      (p: any) => subjectLessonIdSet.size === 0 || !p.lesson_id || subjectLessonIdSet.has(p.lesson_id)
    );

    recentProgressWithNames = (recentProgRes.data || []).map((prog: any) => {
      const student = students.find((s: any) => s.student_id === prog.student_id);
      const clsObj = Array.isArray(student?.classes) ? student.classes[0] : student?.classes;
      return {
        ...prog,
        student_name: student?.full_name || 'Học sinh',
        class_name: clsObj?.name || ''
      };
    });
  }

  // 4. TÍNH TOÁN LƯỢT HỌC, LƯỢT LÀM BÀI, HS CHỌN MÔN & PHÂN TẦNG 4 NHÓM THEO ĐỀ THI THỬ
  const totalStudySessionsCount = Math.max(studyLogs.length, allStudyProgress.length);
  const studiedStudentSet = new Set<string>([
    ...studyLogs.map((l: any) => l.student_id),
    ...allStudyProgress.map((p: any) => p.student_id)
  ]);
  const uniqueStudiedStudentsCount = studiedStudentSet.size;
  const totalStudySeconds = studyLogs.reduce((sum: number, l: any) => sum + (Number(l.duration_seconds) || 0), 0);
  const totalStudyHours = (totalStudySeconds / 3600).toFixed(1);

  // Xác định môn dạy có phải môn bắt buộc tốt nghiệp (Toán / Ngữ văn) không
  const isMandatoryGraduationSubject = assignedSubjects.some((name) => {
    const n = name.toLowerCase();
    return n.includes('toán') || n.includes('ngữ văn') || n === 'văn' || n.includes('văn học');
  });

  // Bản đồ lựa chọn 2 môn tự chọn tốt nghiệp của từng học sinh (lấy bản ghi mới nhất từ audit_logs, tự động ánh xạ GDKT & PL -> Giáo dục kinh tế & phát luật)
  const { electivePool, subjectById, aliasToCanonicalId } = buildElectiveCatalog(allSubjects);
  const canonicalTeacherSubjectIds = subjectIds.map((id) => aliasToCanonicalId.get(id) || id);

  const studentElectivesMap = new Map<string, string[]>();
  (studentSettingsLogsData || []).forEach((log: any) => {
    if (!log.target_id || studentElectivesMap.has(log.target_id)) return;
    const resolvedIds = resolveElectiveSubjectIds(log.new_values?.elective_subject_ids, subjectById);
    if (resolvedIds.length > 0) {
      studentElectivesMap.set(log.target_id, resolvedIds);
    }
  });
  [...students, ...allGradeStudents].forEach((st: any) => {
    if (!st?.student_id || studentElectivesMap.has(st.student_id)) return;
    const resolvedIds = resolveElectiveSubjectIds(st.graduation_subjects, subjectById);
    if (resolvedIds.length > 0) {
      studentElectivesMap.set(st.student_id, resolvedIds);
    }
  });

  const doesStudentChooseTeacherSubject = (st: any): { chosen: boolean; explicit: boolean } => {
    if (canonicalTeacherSubjectIds.length === 0) return { chosen: false, explicit: false };
    if (isMandatoryGraduationSubject) return { chosen: true, explicit: true };

    const explicitIds = studentElectivesMap.get(st.student_id);
    if (explicitIds && explicitIds.length > 0) {
      const matched = explicitIds.some((id) => canonicalTeacherSubjectIds.includes(id));
      return { chosen: matched, explicit: matched };
    }

    const clsObj = Array.isArray(st.classes) ? st.classes[0] : st.classes;
    const grp = clsObj?.group_type || 'T';
    const defaultIds = pickElectiveIdsWithDefaults([], electivePool, grp);
    return {
      chosen: defaultIds.some((id) => canonicalTeacherSubjectIds.includes(id)),
      explicit: false
    };
  };

  // Thống kê số HS chọn môn thầy cô dạy (trong các lớp phụ trách & toàn khối 12)
  const chosenClassStudents = students.filter((st: any) => doesStudentChooseTeacherSubject(st).chosen);
  const explicitClassCount = students.filter((st: any) => doesStudentChooseTeacherSubject(st).explicit).length;
  const gradeWideChoiceCount = allGradeStudents.filter((st: any) => doesStudentChooseTeacherSubject(st).chosen).length;
  const subjectChoiceStudentsCount = chosenClassStudents.length;

  // Nhận diện đề thi thử (THPTQG, V-SAT, ĐGNL/TSA hoặc tiêu đề có "thi thử" / "tốt nghiệp" / "mô phỏng")
  const isMockExam = (examObj: any): boolean => {
    if (!examObj) return false;
    const t = String(examObj.exam_type || '').toLowerCase();
    if (t === 'thptqg' || t === 'vsat' || t === 'dgnl') return true;
    const title = String(examObj.title || '').toLowerCase();
    return (
      title.includes('thi thử') ||
      title.includes('thpt') ||
      title.includes('tốt nghiệp') ||
      title.includes('quốc gia') ||
      title.includes('v-sat') ||
      title.includes('vsat') ||
      title.includes('đgnl') ||
      title.includes('tsa') ||
      title.includes('hsa') ||
      title.includes('mô phỏng')
    );
  };

  const examById = new Map<string, any>(exams.map((e: any) => [e.id, e]));
  const mockExamResults = examResults.filter((r: any) => {
    const joinedExam = Array.isArray(r.exams) ? r.exams[0] : r.exams;
    return isMockExam(joinedExam || examById.get(r.exam_id));
  });

  const hasMockData = mockExamResults.length > 0;
  const resultsForTiering = hasMockData ? mockExamResults : examResults;
  const tierBasisLabel = hasMockData
    ? 'Phân tầng theo ĐTB luyện đề thi thử'
    : 'Tạm tính theo ĐTB đề luyện tập (chưa có lượt thi thử)';

  const mockScoresList = resultsForTiering.map((r: any) => Number(r.score || 0));
  const mockAverageScore =
    mockScoresList.length > 0
      ? (mockScoresList.reduce((a: number, b: number) => a + b, 0) / mockScoresList.length).toFixed(1)
      : '—';

  // Phân tầng 4 nhóm học sinh (trên tập HS chọn phân ban/môn thầy cô dạy; nếu = 0 thì lấy toàn bộ HS lớp dạy)
  const cohortForTiering = chosenClassStudents.length > 0 ? chosenClassStudents : students;
  const tierStudents: TierStudentItem[] = cohortForTiering.map((st: any) => {
    const stResults = resultsForTiering.filter((r: any) => r.student_id === st.student_id);
    const attempts = stResults.length;
    const avg =
      attempts > 0
        ? Number((stResults.reduce((s: number, r: any) => s + (Number(r.score) || 0), 0) / attempts).toFixed(2))
        : null;

    let tier: TierStudentItem['tier'] = 'untested';
    if (avg !== null) {
      if (avg >= 8.0) tier = 'tier1';
      else if (avg >= 6.5) tier = 'tier2';
      else if (avg >= 5.0) tier = 'tier3';
      else tier = 'tier4';
    }

    const clsObj = Array.isArray(st.classes) ? st.classes[0] : st.classes;
    return {
      studentId: st.student_id,
      fullName: st.full_name || 'Học sinh',
      mshs: st.mshs || 'N/A',
      className: clsObj?.name || '—',
      mockAttempts: attempts,
      avgScore: avg,
      tier
    };
  });

  tierStudents.sort((a, b) => (b.avgScore ?? -1) - (a.avgScore ?? -1));

  const tier1Count = tierStudents.filter((s) => s.tier === 'tier1').length;
  const tier2Count = tierStudents.filter((s) => s.tier === 'tier2').length;
  const tier3Count = tierStudents.filter((s) => s.tier === 'tier3').length;
  const tier4Count = tierStudents.filter((s) => s.tier === 'tier4').length;
  const untestedCount = tierStudents.filter((s) => s.tier === 'untested').length;

  // 5. TÍNH TOÁN DỮ LIỆU THỰC TẾ TEACHING OVERVIEW & ANALYTICS
  const totalClassesCount = classIds.length;
  const totalStudentsCount = students.length;
  const totalExamsCreated = exams.length;
  const totalAssignedCount = allAssignments.length;
  const completedSubmissionsCount = examResults.length;
  const totalExpectedSubmissions = totalAssignedCount * (totalStudentsCount || 1);
  const pendingSubmissionsCount = Math.max(0, totalExpectedSubmissions - completedSubmissionsCount);

  // Điểm số & Phổ điểm
  const scores = examResults.map((r: any) => Number(r.score || 0));
  const averageScore = scores.length > 0 
    ? (scores.reduce((a: number, b: number) => a + b, 0) / scores.length).toFixed(1) 
    : '0.0';

  const completionRate = totalExpectedSubmissions > 0 
    ? Math.min(100, Math.round((completedSubmissionsCount / totalExpectedSubmissions) * 100)) 
    : (completedSubmissionsCount > 0 ? 100 : 0);

  const distribution = {
    excellent: scores.filter((s: number) => s >= 9.0).length,
    good: scores.filter((s: number) => s >= 8.0 && s < 9.0).length,
    fair: scores.filter((s: number) => s >= 6.5 && s < 8.0).length,
    average: scores.filter((s: number) => s >= 5.0 && s < 6.5).length,
    weak: scores.filter((s: number) => s < 5.0).length
  };

  const totalScoresCount = scores.length || 1;
  const distPercent = {
    excellent: Math.round((distribution.excellent / totalScoresCount) * 100),
    good: Math.round((distribution.good / totalScoresCount) * 100),
    fair: Math.round((distribution.fair / totalScoresCount) * 100),
    average: Math.round((distribution.average / totalScoresCount) * 100),
    weak: Math.round((distribution.weak / totalScoresCount) * 100)
  };

  return (
    <div className="space-y-6 w-full animate-fade-in font-body">
      
      {/* ==================================================== */}
      {/* 1. HỒ SƠ GIÁO VIÊN & PHÂN TẦNG 4 NHÓM HỌC SINH (THEO MÔ HÌNH HỌC SINH) */}
      {/* ==================================================== */}
      <TeacherProfileHero
        teacherId={teacherId}
        teacherFullName={teacherFullName}
        roleLabel={roleLabel}
        assignedSubjects={assignedSubjects}
        assignedClasses={assignedClasses}
        academicYear={academicYear}
        totalClassesCount={totalClassesCount}
        totalStudentsCount={totalStudentsCount}
        initialAvatarUrl={initialAvatarUrl}
        totalStudySessionsCount={totalStudySessionsCount}
        uniqueStudiedStudentsCount={uniqueStudiedStudentsCount}
        totalStudyHours={totalStudyHours}
        totalExamAttemptsCount={completedSubmissionsCount}
        mockExamAttemptsCount={mockExamResults.length}
        mockAverageScore={mockAverageScore}
        subjectChoiceStudentsCount={subjectChoiceStudentsCount}
        gradeWideChoiceCount={gradeWideChoiceCount}
        explicitRegisteredCount={explicitClassCount}
        isMandatoryGraduationSubject={isMandatoryGraduationSubject}
        tierBasisLabel={tierBasisLabel}
        tier1Count={tier1Count}
        tier2Count={tier2Count}
        tier3Count={tier3Count}
        tier4Count={tier4Count}
        untestedCount={untestedCount}
        tierStudents={tierStudents}
      />

      {/* ==================================================== */}
      {/* 2. TEACHING OVERVIEW: 6 THẺ THỐNG KÊ SỐ LIỆU THỰC TẾ */}
      {/* ==================================================== */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-base sm:text-lg font-bold font-heading text-[#14213D] dark:text-white flex items-center gap-2 m-0">
            <BarChart3 className="h-5 w-5 text-[#1746D1] dark:text-cyan-400" /> Tổng quan dữ liệu giảng dạy & khảo thí
          </h2>
          <span className="text-xs text-[#64748B] dark:text-slate-400 font-semibold">Cập nhật thời gian thực</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {/* Card 1: Số lớp */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0B1B55]/90 border border-[#E2E8F0] dark:border-[#1B317A] shadow-sm hover:border-[#1746D1] transition-all group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 uppercase tracking-wider">Lớp phụ trách</span>
              <div className="p-2 rounded-xl bg-[#1746D1]/10 text-[#1746D1] dark:bg-cyan-500/20 dark:text-cyan-400 border border-[#1746D1]/15">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black font-heading text-[#14213D] dark:text-white group-hover:text-[#1746D1] transition-colors">
              {totalClassesCount} <span className="text-xs font-semibold text-[#64748B]">lớp</span>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1 truncate m-0">
              {assignedClasses.slice(0, 2).join(', ')}{assignedClasses.length > 2 ? '...' : ''}
            </p>
          </div>

          {/* Card 2: Học sinh */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0B1B55]/90 border border-[#E2E8F0] dark:border-[#1B317A] shadow-sm hover:border-[#087CFF] transition-all group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 uppercase tracking-wider">Tổng học sinh</span>
              <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-600 dark:bg-cyan-500/20 dark:text-cyan-400 border border-cyan-500/20">
                <GraduationCap className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black font-heading text-[#14213D] dark:text-white group-hover:text-[#087CFF] transition-colors">
              {totalStudentsCount} <span className="text-xs font-semibold text-[#64748B]">HS</span>
            </div>
            <p className="text-[11px] text-cyan-600 dark:text-cyan-400 mt-1 font-semibold m-0">Toàn bộ danh sách</p>
          </div>

          {/* Card 3: Đề đã tạo */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0B1B55]/90 border border-[#E2E8F0] dark:border-[#1B317A] shadow-sm hover:border-[#16A36A] transition-all group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 uppercase tracking-wider">Đề thi biên soạn</span>
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 border border-emerald-500/20">
                <ClipboardList className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black font-heading text-[#14213D] dark:text-white group-hover:text-emerald-600 transition-colors">
              {totalExamsCreated} <span className="text-xs font-semibold text-[#64748B]">đề</span>
            </div>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-semibold m-0">Ngân hàng đề thi</p>
          </div>

          {/* Card 4: Bài đã giao */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0B1B55]/90 border border-[#E2E8F0] dark:border-[#1B317A] shadow-sm hover:border-blue-500 transition-all group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 uppercase tracking-wider">Lượt giao bài</span>
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 border border-blue-500/20">
                <Send className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black font-heading text-[#14213D] dark:text-white group-hover:text-blue-600 transition-colors">
              {totalAssignedCount} <span className="text-xs font-semibold text-[#64748B]">lượt</span>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1 m-0">Đã giao cho các lớp</p>
          </div>

          {/* Card 5: Đã hoàn thành */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0B1B55]/90 border border-[#E2E8F0] dark:border-[#1B317A] shadow-sm hover:border-[#16A36A] transition-all group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 uppercase tracking-wider">Bài nộp hoàn thành</span>
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 border border-emerald-500/20">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black font-heading text-emerald-600 dark:text-emerald-400">
              {completedSubmissionsCount} <span className="text-xs font-semibold text-[#64748B]">bài</span>
            </div>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-semibold m-0">{completionRate}% tỷ lệ nộp</p>
          </div>

          {/* Card 6: Đang chờ thực hiện */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0B1B55]/90 border border-[#E2E8F0] dark:border-[#1B317A] shadow-sm hover:border-amber-400 transition-all group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 uppercase tracking-wider">Đang chờ nộp</span>
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400 border border-amber-500/20">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black font-heading text-amber-600 dark:text-amber-400">
              {pendingSubmissionsCount} <span className="text-xs font-semibold text-[#64748B]">lượt</span>
            </div>
            <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 font-semibold m-0">Học sinh chưa nộp</p>
          </div>
        </div>
      </div>

      {/* ==================================================== */}
      {/* 3. QUICK ACTIONS: CÁC NÚT THAO TÁC NHANH CHO GIÁO VIÊN */}
      {/* ==================================================== */}
      <div className="bg-white dark:bg-[#0B1B55]/90 border border-[#E2E8F0] dark:border-[#1B317A] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#1B317A] pb-3">
          <h2 className="text-base font-bold font-heading flex items-center gap-2 m-0 text-[#14213D] dark:text-white">
            <Sparkles className="h-4.5 w-4.5 text-[#1746D1] dark:text-cyan-400" /> Thao tác nghiệp vụ nhanh (Quick Actions)
          </h2>
          <span className="text-xs text-[#64748B] dark:text-slate-400">Quy trình làm việc tối ưu</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Action 1: Tạo đề thi mới */}
          <Link 
            href="/dashboard/teacher/exams?action=create" 
            className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1B317A] bg-[#F8FAFC] dark:bg-[#0D226B]/40 hover:bg-[#EEF4FF] dark:hover:bg-[#0D226B] hover:border-[#1746D1] flex flex-col items-center text-center gap-2.5 transition-all group shadow-2xs"
          >
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-[#1746D1] to-[#087CFF] text-white flex items-center justify-center shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-[#14213D] dark:text-white group-hover:text-[#1746D1] transition-colors m-0">Tạo đề thi mới</h4>
              <p className="text-[10px] text-[#64748B] dark:text-slate-400 m-0 mt-0.5">Quy trình 4 bước</p>
            </div>
          </Link>

          {/* Action 2: Soạn câu hỏi */}
          <Link 
            href="/dashboard/teacher/exams?action=create_question" 
            className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1B317A] bg-[#F8FAFC] dark:bg-[#0D226B]/40 hover:bg-[#EEF4FF] dark:hover:bg-[#0D226B] hover:border-cyan-500 flex flex-col items-center text-center gap-2.5 transition-all group shadow-2xs"
          >
            <div className="w-11 h-11 rounded-xl bg-cyan-500/15 text-cyan-600 dark:bg-cyan-500/20 dark:text-cyan-300 flex items-center justify-center border border-cyan-500/30 group-hover:scale-105 transition-transform">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-[#14213D] dark:text-white group-hover:text-cyan-600 transition-colors m-0">Soạn câu hỏi</h4>
              <p className="text-[10px] text-[#64748B] dark:text-slate-400 m-0 mt-0.5">3 dạng chuẩn 2026</p>
            </div>
          </Link>

          {/* Action 3: Quản lý ngân hàng câu hỏi */}
          <Link 
            href="/dashboard/teacher/exams?tab=questions" 
            className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1B317A] bg-[#F8FAFC] dark:bg-[#0D226B]/40 hover:bg-[#EEF4FF] dark:hover:bg-[#0D226B] hover:border-purple-500 flex flex-col items-center text-center gap-2.5 transition-all group shadow-2xs"
          >
            <div className="w-11 h-11 rounded-xl bg-purple-500/15 text-purple-600 dark:bg-purple-500/20 dark:text-purple-300 flex items-center justify-center border border-purple-500/30 group-hover:scale-105 transition-transform">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-[#14213D] dark:text-white group-hover:text-purple-600 transition-colors m-0">Ngân hàng câu hỏi</h4>
              <p className="text-[10px] text-[#64748B] dark:text-slate-400 m-0 mt-0.5">Lọc mức độ & chủ đề</p>
            </div>
          </Link>

          {/* Action 4: Giao bài tập */}
          <Link 
            href="/dashboard/teacher/exams?tab=bank" 
            className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1B317A] bg-[#F8FAFC] dark:bg-[#0D226B]/40 hover:bg-[#EEF4FF] dark:hover:bg-[#0D226B] hover:border-emerald-500 flex flex-col items-center text-center gap-2.5 transition-all group shadow-2xs"
          >
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300 flex items-center justify-center border border-emerald-500/30 group-hover:scale-105 transition-transform">
              <Send className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-[#14213D] dark:text-white group-hover:text-emerald-600 transition-colors m-0">Giao bài cho lớp</h4>
              <p className="text-[10px] text-[#64748B] dark:text-slate-400 m-0 mt-0.5">Đặt hạn & trọng số</p>
            </div>
          </Link>

          {/* Action 5: Quản lý lớp học */}
          <Link 
            href="/dashboard/teacher/students" 
            className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1B317A] bg-[#F8FAFC] dark:bg-[#0D226B]/40 hover:bg-[#EEF4FF] dark:hover:bg-[#0D226B] hover:border-[#087CFF] flex flex-col items-center text-center gap-2.5 transition-all group shadow-2xs"
          >
            <div className="w-11 h-11 rounded-xl bg-blue-500/15 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300 flex items-center justify-center border border-blue-500/30 group-hover:scale-105 transition-transform">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-[#14213D] dark:text-white group-hover:text-blue-600 transition-colors m-0">Quản lý lớp học</h4>
              <p className="text-[10px] text-[#64748B] dark:text-slate-400 m-0 mt-0.5">Danh sách & sổ điểm</p>
            </div>
          </Link>

          {/* Action 6: Bảng vàng & Thống kê */}
          <Link 
            href="/dashboard/teacher/leaderboard" 
            className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1B317A] bg-[#F8FAFC] dark:bg-[#0D226B]/40 hover:bg-[#EEF4FF] dark:hover:bg-[#0D226B] hover:border-amber-500 flex flex-col items-center text-center gap-2.5 transition-all group shadow-2xs"
          >
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300 flex items-center justify-center border border-amber-500/30 group-hover:scale-105 transition-transform">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-[#14213D] dark:text-white group-hover:text-amber-600 transition-colors m-0">Bảng vàng vinh danh</h4>
              <p className="text-[10px] text-[#64748B] dark:text-slate-400 m-0 mt-0.5">Top 3 & Top 7 khối</p>
            </div>
          </Link>
        </div>
      </div>

      {/* ==================================================== */}
      {/* 4. TEACHING ANALYTICS & PHÂN BỐ KẾT QUẢ KHẢO THÍ */}
      {/* ==================================================== */}
      <div className="grid gap-6 md:grid-cols-12 items-start">
        
        {/* CỘT TRÁI (8 CỘT): BIỂU ĐỒ PHÂN BỐ & THỐNG KÊ LỚP */}
        <div className="md:col-span-8 space-y-6">
          
          <div className="bg-white dark:bg-[#0B1B55]/90 border border-[#E2E8F0] dark:border-[#1B317A] rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-[#1B317A] pb-3">
              <div>
                <h3 className="font-bold font-heading text-base text-[#14213D] dark:text-white flex items-center gap-2 m-0">
                  <TrendingUp className="h-5 w-5 text-[#1746D1] dark:text-cyan-400" /> Phân tích chất lượng khảo thí & Phổ điểm
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400 m-0 mt-0.5">Dựa trên {scores.length} bài thi học sinh đã nộp trong hệ thống</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="text-[10px] text-[#64748B] uppercase font-bold block">Điểm trung bình</span>
                  <span className="text-xl font-black font-heading text-[#1746D1] dark:text-cyan-400">{averageScore} / 10.0</span>
                </div>
              </div>
            </div>

            {/* THANH PHỔ ĐIỂM TRỰC QUAN (SCORE DISTRIBUTION) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-[#14213D] dark:text-white">
                <span>Phân bố mức điểm học sinh</span>
                <span className="text-[#64748B] font-semibold">Tỷ lệ đạt chuẩn: {100 - distPercent.weak}%</span>
              </div>

              {/* Progress bar đa tầng */}
              <div className="h-4 w-full rounded-full bg-[#E2E8F0] dark:bg-slate-800 flex overflow-hidden p-0.5 shadow-inner">
                {distPercent.excellent > 0 && (
                  <div style={{ width: `${distPercent.excellent}%` }} className="bg-purple-500 h-full first:rounded-l-full last:rounded-r-full" title={`Xuất sắc (>=9.0): ${distPercent.excellent}%`} />
                )}
                {distPercent.good > 0 && (
                  <div style={{ width: `${distPercent.good}%` }} className="bg-emerald-500 h-full first:rounded-l-full last:rounded-r-full" title={`Giỏi (8.0-8.9): ${distPercent.good}%`} />
                )}
                {distPercent.fair > 0 && (
                  <div style={{ width: `${distPercent.fair}%` }} className="bg-blue-500 h-full first:rounded-l-full last:rounded-r-full" title={`Khá (6.5-7.9): ${distPercent.fair}%`} />
                )}
                {distPercent.average > 0 && (
                  <div style={{ width: `${distPercent.average}%` }} className="bg-amber-400 h-full first:rounded-l-full last:rounded-r-full" title={`Trung bình (5.0-6.4): ${distPercent.average}%`} />
                )}
                {distPercent.weak > 0 && (
                  <div style={{ width: `${distPercent.weak}%` }} className="bg-rose-500 h-full first:rounded-l-full last:rounded-r-full" title={`Cần cố gắng (<5.0): ${distPercent.weak}%`} />
                )}
              </div>

              {/* Chú thích phổ điểm */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 text-xs">
                <div className="flex items-center gap-2 p-2 rounded-xl bg-purple-50 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/20">
                  <div className="w-2.5 h-2.5 rounded-full bg-purple-500 shrink-0" />
                  <div>
                    <span className="block text-[10px] text-purple-700 dark:text-purple-300 font-bold">Xuất sắc (≥9)</span>
                    <strong className="text-xs text-[#14213D] dark:text-white">{distribution.excellent} HS ({distPercent.excellent}%)</strong>
                  </div>
                </div>

                <div className="flex items-center gap-2 p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                  <div>
                    <span className="block text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">Giỏi (8-8.9)</span>
                    <strong className="text-xs text-[#14213D] dark:text-white">{distribution.good} HS ({distPercent.good}%)</strong>
                  </div>
                </div>

                <div className="flex items-center gap-2 p-2 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20">
                  <div className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                  <div>
                    <span className="block text-[10px] text-blue-700 dark:text-blue-300 font-bold">Khá (6.5-7.9)</span>
                    <strong className="text-xs text-[#14213D] dark:text-white">{distribution.fair} HS ({distPercent.fair}%)</strong>
                  </div>
                </div>

                <div className="flex items-center gap-2 p-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20">
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                  <div>
                    <span className="block text-[10px] text-amber-700 dark:text-amber-300 font-bold">TB (5-6.4)</span>
                    <strong className="text-xs text-[#14213D] dark:text-white">{distribution.average} HS ({distPercent.average}%)</strong>
                  </div>
                </div>

                <div className="flex items-center gap-2 p-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20">
                  <div className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                  <div>
                    <span className="block text-[10px] text-rose-700 dark:text-rose-300 font-bold">Yếu (&lt;5)</span>
                    <strong className="text-xs text-[#14213D] dark:text-white">{distribution.weak} HS ({distPercent.weak}%)</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* DANH SÁCH LỚP HỌC PHỤ TRÁCH & ĐIỂM TB TỪNG LỚP */}
            <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1B317A]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[#14213D] dark:text-white uppercase tracking-wider">
                  Tiến độ & Điểm số theo lớp giảng dạy
                </span>
                <Link href="/dashboard/teacher/students" className="text-xs font-bold text-[#1746D1] dark:text-cyan-400 hover:underline flex items-center gap-0.5">
                  Xem chi tiết sổ điểm &rarr;
                </Link>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {assignments.map((asg: any) => {
                  const cls = asg.classes;
                  if (!cls) return null;
                  const clsStudents = students.filter((s: any) => s.class_id === cls.id);
                  const clsStudentIds = new Set(clsStudents.map((s: any) => s.student_id));
                  const clsResults = examResults.filter((r: any) => clsStudentIds.has(r.student_id));
                  const clsScores = clsResults.map((r: any) => Number(r.score || 0));
                  const clsAvg = clsScores.length > 0 
                    ? (clsScores.reduce((a: number, b: number) => a + b, 0) / clsScores.length).toFixed(1) 
                    : 'Chưa có';

                  return (
                    <div key={asg.id} className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#1B317A] bg-[#F8FAFC] dark:bg-[#0D226B]/30 flex items-center justify-between">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-sm text-[#14213D] dark:text-white">{cls.name}</span>
                          <span className="text-[10px] bg-[#E7F1FF] text-[#1746D1] font-bold px-2 py-0.5 rounded-full border border-[#B6D4FE]">
                            {asg.subjects?.name || 'Môn học'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400 m-0">
                          Sĩ số: <strong className="text-[#14213D] dark:text-white">{clsStudents.length}</strong> học sinh &bull; {clsResults.length} bài đã nộp
                        </p>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] text-[#64748B] uppercase font-bold block">Điểm TB</span>
                        <span className="text-base font-black font-heading text-[#1746D1] dark:text-cyan-400">{clsAvg}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

          {/* BẢNG TIN THÔNG BÁO NỘI BỘ */}
          <div className="bg-white dark:bg-[#0B1B55]/90 border border-[#E2E8F0] dark:border-[#1B317A] rounded-2xl p-5 sm:p-6 shadow-sm">
            <AnnouncementManager
              initialAnnouncements={announcements}
              userRole={userRole}
              token={token}
              userEmail={teacherEmail}
            />
          </div>

        </div>

        {/* CỘT PHẢI (4 CỘT): HOẠT ĐỘNG GẦN ĐÂY CỦA HỌC SINH */}
        <div className="md:col-span-4 space-y-6">
          
          <div className="bg-white dark:bg-[#0B1B55]/90 border border-[#E2E8F0] dark:border-[#1B317A] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#1B317A] pb-3">
              <h2 className="text-base font-bold font-heading flex items-center gap-2 m-0 text-[#14213D] dark:text-white">
                <Clock className="h-4.5 w-4.5 text-[#1746D1] dark:text-cyan-400" /> Hoạt động gần đây
              </h2>
              <span className="text-[10px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full font-bold">Trực tiếp</span>
            </div>

            {recentProgressWithNames.length === 0 ? (
              <p className="text-xs text-[#64748B] italic m-0 py-4 text-center">Chưa có hoạt động học tập mới.</p>
            ) : (
              <div className="space-y-3">
                {recentProgressWithNames.map((prog: any) => (
                  <div key={prog.id} className="p-3.5 bg-[#F8FAFC] dark:bg-[#0D226B]/50 hover:bg-[#EEF4FF] dark:hover:bg-[#0D226B] rounded-xl border border-[#E2E8F0] dark:border-[#1B317A] hover:border-[#087CFF] flex items-start gap-3 transition-all">
                    <div className="h-8 w-8 rounded-full bg-[#1746D1]/10 text-[#1746D1] dark:bg-cyan-500/20 dark:text-cyan-300 border border-[#1746D1]/20 flex items-center justify-center shrink-0 text-xs font-bold mt-0.5">
                      {prog.student_name?.[0]?.toUpperCase() || 'H'}
                    </div>
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-xs text-[#14213D] dark:text-white">{prog.student_name}</span>
                        {prog.class_name && (
                          <span className="text-[10px] bg-[#E7F1FF] text-[#1746D1] dark:bg-cyan-500/20 dark:text-cyan-300 font-bold px-1.5 py-0.5 rounded border border-[#B6D4FE] dark:border-cyan-400/30">{prog.class_name}</span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-slate-300 truncate m-0">{prog.lessons?.title}</p>
                      <span className="inline-block text-[10px] text-[#16A36A] dark:text-emerald-400 font-bold">Hoàn thành bài giảng</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* HỖ TRỢ & HƯỚNG DẪN GIÁO VIÊN */}
          <div className="bg-gradient-to-br from-[#1746D1]/10 via-[#087CFF]/5 to-transparent border border-[#087CFF]/20 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-[#1746D1] dark:text-cyan-300">
              <ShieldCheck className="h-5 w-5" />
              <h4 className="font-bold text-xs uppercase tracking-wider m-0">Chuẩn Khảo Thí 2026</h4>
            </div>
            <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed m-0 font-medium">
              Đề thi tạo bởi Thầy/Cô tự động áp dụng ma trận 3 dạng thức mới của Bộ GD&ĐT: Trắc nghiệm 4 lựa chọn (0.25đ), Trắc nghiệm Đúng/Sai (1.0đ) và Trả lời ngắn (0.5đ).
            </p>
            <div className="pt-1">
              <Link href="/guide" className="text-xs font-bold text-[#1746D1] dark:text-cyan-400 hover:underline flex items-center gap-1">
                Xem hướng dẫn khảo thí FPREP <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

        </div>

      </div>

      {/* ==================================================== */}
      {/* 5. THỐNG KÊ DANH SÁCH HỌC SINH CHỌN TỔ HỢP MÔN TỰ CHỌN */}
      {/* ==================================================== */}
      <AdminElectiveStatsSection
        sectionId="teacher-elective-stats"
        studentDetails={students}
        classes={teacherClasses}
        subjects={allSubjects}
        auditLogs={studentSettingsLogsData}
        exams={allExams}
        examResults={rawAllExamResults}
        studyLogs={rawAllStudyLogs}
        studyProgress={rawAllStudyProgress}
        teacherSubjectNames={assignedSubjects}
      />

    </div>
  );
}
