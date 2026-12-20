import { getSupabaseServerClient, verifySessionToken } from '@/lib/supabase';
import { 
  Clock, ChevronRight, GraduationCap, Award,
  Bell, FileText, Calendar, CheckCircle2, BookOpen,
  MessageSquare, PlayCircle, Zap, Flame, Trophy,
  TrendingUp, ArrowRight, Users, Sparkles, Target,
  ArrowUpRight, BarChart3, CheckSquare, Layers
} from 'lucide-react';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import AnnouncementManager from '../teacher/AnnouncementManager';
import SubjectIcon from '@/components/student/SubjectIcon';
import StudentProfileHero, { StudentSubjectExamStat } from '@/components/student/StudentProfileHero';
import GamificationHub from '@/components/student/GamificationHub';
import StudentHomeLeaderboard from '@/components/student/StudentHomeLeaderboard';
import LearningPlanSection from '@/components/student/LearningPlanSection';
import StatCard from '@/components/shared/StatCard';
import SectionHeading from '@/components/shared/SectionHeading';
import QuickAccessCard from '@/components/shared/QuickAccessCard';
import { calculateGamification } from '@/lib/gamification';
import { getSubjectColorTheme, filterSubjectsForStudentClass } from '@/lib/schoolUtils';
import { sortSubjectsForStudent } from '@/lib/electiveUtils';

export const dynamic = 'force-dynamic';

export default async function StudentDashboardPage() {
  // 1. Xác thực học sinh & Lấy thông tin tài khoản đăng nhập
  const cookieStore = await cookies();
  const token = cookieStore.get('supabase-jwt')?.value || '';
  if (!token) {
    redirect('/');
  }

  const payload = verifySessionToken(token);
  if (!payload || !payload.sub) {
    redirect('/');
  }

  const studentId = payload.sub || '';
  const studentEmail = payload.email || '';
  const userRole = payload.role || 'student';

  const supabase = await getSupabaseServerClient();

  // 2. Lấy thông tin học sinh từ student_details theo student_id
  let studentDetail: any = null;

  if (studentId) {
    const { data: detailData } = await supabase
      .from('student_details')
      .select('*, classes(*)')
      .eq('student_id', studentId)
      .maybeSingle();

    studentDetail = detailData;
  }

  // Nếu chưa tìm thấy (ví dụ tài khoản tạo bởi Admin chưa đồng bộ UID), tra cứu nhanh theo email
  if (!studentDetail && studentEmail) {
    const { data: profileByEmail } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', studentEmail.trim().toLowerCase())
      .maybeSingle();

    if (profileByEmail) {
      const { data: detailByProfile } = await supabase
        .from('student_details')
        .select('*, classes(*)')
        .eq('student_id', profileByEmail.id)
        .maybeSingle();

      if (detailByProfile) {
        studentDetail = detailByProfile;
      }
    }
  }

  const actualStudentId = studentDetail?.student_id || studentId || crypto.randomUUID();
  const studentName = studentDetail?.full_name || (studentEmail ? studentEmail.split('@')[0] : 'Học sinh');
  const studentMshs = studentDetail?.mshs || (studentEmail ? studentEmail.split('@')[0].toUpperCase() : 'Chưa cập nhật');
  const className = studentDetail?.classes?.name || 'Chưa xếp lớp';
  const groupType = studentDetail?.classes?.group_type || 'T';
  const academicYear = studentDetail?.classes?.academic_year || '2024-2027';

  // 3. TỐI ƯU HÓA TRUY VẤN SONG SONG BẰNG PROMISE.ALL
  const [
    progressRes,
    logsRes,
    lastAccessedRes,
    announcementsRes,
    recentProgressRes,
    examResultsRes,
    allDetailsRes,
    allProgressRes,
    allExamResultsRes,
    subjectsRes,
    chaptersRes,
    examsRes,
    allSubjectsRes,
    profileSettingsRes
  ] = await Promise.all([
    // Tiến độ của học sinh
    supabase.from('study_progress').select('*').eq('student_id', studentId || crypto.randomUUID()),
    // Thời gian học
    supabase.from('study_logs').select('duration_seconds').eq('student_id', studentId || crypto.randomUUID()),
    // Bài học dang dở gần nhất
    supabase.from('study_progress').select('*, lessons(*, chapters(*, subjects(*)))').eq('student_id', studentId || crypto.randomUUID()).order('last_accessed_at', { ascending: false }).limit(1).maybeSingle(),
    // Thông báo
    supabase.from('announcements').select('*').or(`target_type.eq.all,and(target_type.eq.individual,target_user_id.eq.${studentId}),target_type.is.null`).order('created_at', { ascending: false }),
    // Hoạt động gần đây
    supabase.from('study_progress').select('*, lessons(*, chapters(*, subjects(*)))').eq('student_id', studentId || crypto.randomUUID()).eq('completed', true).order('completed_at', { ascending: false }).limit(4),
    // Đề thi đã làm (kèm thông tin môn học để tính số lần giải đề & điểm TB từng môn)
    supabase
      .from('exam_results')
      .select('*, exams(id, subject_id, title)')
      .or(`student_id.eq.${actualStudentId},student_id.eq.${studentId || actualStudentId}`),
    // Bảng vàng: Học sinh
    supabase.from('student_details').select('student_id, full_name, mshs, class_id, classes(id, name)'),
    // Bảng vàng: Tiến độ tất cả
    supabase.from('study_progress').select('student_id, completed').eq('completed', true),
    // Bảng vàng: Điểm thi tất cả
    supabase.from('exam_results').select('id, student_id, exam_id, score, correct_answers, total_questions, time_spent_seconds, created_at, exams(id, title, subject_id, exam_type)').order('created_at', { ascending: false }),
    // Toàn bộ môn học (sẽ lọc chuẩn theo lớp & phân ban bằng filterSubjectsForStudentClass)
    supabase.from('subjects').select('*').order('name'),
    // Danh sách chương & bài học
    supabase.from('chapters').select('id, subject_id, lessons(id)').order('order_index', { ascending: true }),
    // Danh sách đề thi
    supabase.from('exams').select('id, subject_id'),
    // Toàn bộ danh sách môn học (cho chọn 4 môn thi TN & Bảng vàng)
    supabase.from('subjects').select('*').order('name'),
    // Thiết lập ảnh đại diện & 2 môn thi tốt nghiệp tự chọn của học sinh
    supabase
      .from('audit_logs')
      .select('new_values, created_at')
      .eq('target_table', 'student_details')
      .eq('action', 'UPDATE_STUDENT_PROFILE_SETTINGS')
      .or(`target_id.eq.${actualStudentId},target_id.eq.${studentId || actualStudentId}`)
      .order('created_at', { ascending: false })
      .limit(1)
  ]);

  const progress = progressRes.data || [];
  const logs = logsRes.data || [];
  const lastAccessed = lastAccessedRes.data;
  const announcements = announcementsRes.data || [];
  const recentProgress = recentProgressRes.data || [];
  const examResults = examResultsRes.data || [];
  const rawSubjects = subjectsRes.data || [];
  const chapters = chaptersRes.data || [];
  const exams = examsRes.data || [];
  const allSubjects = (allSubjectsRes.data || []).length > 0 ? (allSubjectsRes.data || []) : rawSubjects;
  const filteredSubjects = filterSubjectsForStudentClass(allSubjects, className, groupType);

  // Ảnh đại diện & 2 môn tự chọn đã lưu của học sinh
  const savedProfileSettings = profileSettingsRes.data?.[0]?.new_values || {};
  const initialAvatarUrl: string | null =
    (typeof savedProfileSettings.avatar_url === 'string' && savedProfileSettings.avatar_url.trim())
      ? savedProfileSettings.avatar_url.trim()
      : (typeof studentDetail?.avatar_url === 'string' && studentDetail.avatar_url.trim() ? studentDetail.avatar_url.trim() : null);
  const initialElectiveIds: string[] = Array.isArray(savedProfileSettings.elective_subject_ids)
    ? savedProfileSettings.elective_subject_ids.filter((id: any) => typeof id === 'string' && id.trim() !== '').slice(0, 2)
    : (Array.isArray(studentDetail?.graduation_subjects) ? studentDetail.graduation_subjects.slice(0, 2) : []);

  const subjects = sortSubjectsForStudent(filteredSubjects, initialElectiveIds, groupType);

  // Tính số lần giải đề & điểm trung bình theo từng môn học của học sinh
  const examToSubjectMap = new Map<string, string>();
  exams.forEach((ex: any) => {
    if (ex.id && ex.subject_id) {
      examToSubjectMap.set(ex.id, ex.subject_id);
    }
  });

  const subjectScoresAccumulator: Record<string, { attempts: number; totalScore: number }> = {};
  examResults.forEach((res: any) => {
    const joinedExam = Array.isArray(res.exams) ? res.exams[0] : res.exams;
    const subId = joinedExam?.subject_id || examToSubjectMap.get(res.exam_id);
    if (!subId) return;
    if (!subjectScoresAccumulator[subId]) {
      subjectScoresAccumulator[subId] = { attempts: 0, totalScore: 0 };
    }
    subjectScoresAccumulator[subId].attempts += 1;
    subjectScoresAccumulator[subId].totalScore += Number(res.score) || 0;
  });

  const subjectStatsMap: Record<string, StudentSubjectExamStat> = {};
  Object.entries(subjectScoresAccumulator).forEach(([subId, acc]) => {
    subjectStatsMap[subId] = {
      subjectId: subId,
      attempts: acc.attempts,
      avgScore: acc.attempts > 0 ? Number((acc.totalScore / acc.attempts).toFixed(2)) : null
    };
  });

  const totalStudySeconds = logs.reduce((acc: number, curr: any) => acc + (curr.duration_seconds || 0), 0);
  const totalStudyMinutes = Math.round(totalStudySeconds / 60);
  const totalStudyHours = (totalStudyMinutes / 60).toFixed(1);
  const completedLessonsCount = progress.filter((p: any) => p.completed).length;
  const completedExamsCount = new Set(examResults.map((r: any) => r.exam_id)).size;

  // Điểm trung bình của học sinh
  const myScores = examResults.map((r: any) => Number(r.score) || 0);
  const myAvgScore = myScores.length > 0 
    ? (myScores.reduce((a: number, b: number) => a + b, 0) / myScores.length).toFixed(1)
    : '---';

  // Cấp độ, Kinh nghiệm & Thành tựu thực tế từ Gamification Engine
  const gamification = calculateGamification(progress, logs, examResults);
  const level = gamification.level;
  const levelTitle = gamification.levelTitle;
  const xp = gamification.totalXp;
  const nextLevelProgress = gamification.progressPercent;

  // Tính toán số liệu từng môn học
  const subjectsWithStats = subjects.map((sub: any) => {
    const subChapters = chapters.filter((chap: any) => chap.subject_id === sub.id);
    const subLessonIds: string[] = subChapters.reduce((acc: string[], chap: any) => {
      const ids = (chap.lessons || []).map((les: any) => les.id);
      return [...acc, ...ids];
    }, []);

    const totalLessons = subLessonIds.length;
    const completedInSubject = subLessonIds.filter(id => 
      progress.some((p: any) => p.lesson_id === id && p.completed)
    ).length;

    const percent = totalLessons > 0 ? Math.round((completedInSubject / totalLessons) * 100) : 0;
    const subExamsCount = exams.filter((e: any) => e.subject_id === sub.id).length;
    const theme = getSubjectColorTheme(sub.name);

    return {
      ...sub,
      totalChapters: subChapters.length,
      totalLessons,
      completedLessons: completedInSubject,
      percent,
      totalExams: subExamsCount,
      theme
    };
  });

  // Tính toán bảng xếp hạng
  let leaderboard: any[] = [];
  const allDetails = allDetailsRes.data;
  const allProgress = allProgressRes.data;
  const allExamResults = allExamResultsRes.data;

  if (allDetails && allDetails.length > 0) {
    leaderboard = allDetails.map((s: any) => {
      const completedCount = allProgress?.filter((p: any) => p.student_id === s.student_id).length || 0;
      const studentScores = allExamResults?.filter((e: any) => e.student_id === s.student_id).map((e: any) => Number(e.score)) || [];
      const avgScore = studentScores.length > 0
        ? Math.round((studentScores.reduce((a: number, b: number) => a + b, 0) / studentScores.length) * 10) / 10
        : 0;

      return {
        name: s.full_name,
        mshs: s.mshs,
        completedCount,
        avgScore,
        totalScore: completedCount * 10 + avgScore * 5
      };
    })
    .sort((a: any, b: any) => {
      if (b.completedCount !== a.completedCount) {
        return b.completedCount - a.completedCount;
      }
      return b.avgScore - a.avgScore;
    })
    .slice(0, 5);
  }

  const hour = new Date().getHours();
  const greetingText = hour < 12 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';

  return (
    <div className="space-y-5 sm:space-y-6 w-full animate-fade-in pb-10" suppressHydrationWarning>
      
      {/* =========================================================================
          1. HỒ SƠ HỌC SINH & 4 MÔN THI TỐT NGHIỆP (ẢNH ĐẠI DIỆN + CẤP ĐỘ + XP + 4 MÔN TN)
          ========================================================================= */}
      <StudentProfileHero
        studentId={actualStudentId}
        studentName={studentName}
        studentMshs={studentMshs}
        className={className}
        groupType={groupType}
        academicYear={academicYear}
        level={level}
        levelTitle={levelTitle}
        xp={xp}
        nextLevelProgress={nextLevelProgress}
        streakDays={gamification.streakDays}
        initialTargetScore={typeof savedProfileSettings.target_score === 'string' ? savedProfileSettings.target_score : ''}
        initialTargetMajor={typeof savedProfileSettings.target_major === 'string' ? savedProfileSettings.target_major : ''}
        initialTargetUniversity={typeof savedProfileSettings.target_university === 'string' ? savedProfileSettings.target_university : ''}
        allSubjects={allSubjects}
        subjectStatsMap={subjectStatsMap}
        initialAvatarUrl={initialAvatarUrl}
        initialElectiveIds={initialElectiveIds}
      />

      {/* =========================================================================
          2. BẢNG VÀNG VINH DANH HỌC SINH KHẢO THÍ (TOP 3 + TOP 7 THEO TUẦN & THÁNG)
          ========================================================================= */}
      <StudentHomeLeaderboard
        students={allDetailsRes.data || []}
        examResults={allExamResultsRes.data || []}
        allSubjects={allSubjects}
        currentStudentId={studentId}
      />

      {/* =========================================================================
          3. QUICK ACCESS CARDS (4 THẺ ĐIỀU HƯỚNG NHANH)
          ========================================================================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <QuickAccessCard
          title="Học Liệu Số"
          desc="Lý thuyết & Video bài giảng chi tiết"
          icon={<BookOpen className="h-5 w-5" />}
          href="/dashboard/student/subjects"
          badge="Khối 12"
          accent="blue"
        />
        <QuickAccessCard
          title="Luyện Đề 2026"
          desc="Kho đề thi trắc nghiệm theo chuẩn mới"
          icon={<Target className="h-5 w-5" />}
          href="/dashboard/student/exams"
          badge="Đề mới"
          accent="green"
        />
        <QuickAccessCard
          title="Lớp Học Của Tôi"
          desc="Danh sách thành viên & Giáo viên bộ môn"
          icon={<Users className="h-5 w-5" />}
          href="/dashboard/student/classroom"
          badge={className}
          accent="electric"
        />
        <QuickAccessCard
          title="Hỏi Đáp Trực Tiếp"
          desc="Gửi câu hỏi thắc mắc cho Thầy/Cô"
          icon={<MessageSquare className="h-5 w-5" />}
          href="/dashboard/student/support"
          badge="Hỗ trợ"
          accent="orange"
        />
      </div>

      {/* =========================================================================
          3. LEARNING STATISTICS (4 CHỈ SỐ HỌC TẬP TỔNG QUAN)
          ========================================================================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <StatCard
          label="Bài hoàn thành"
          value={completedLessonsCount}
          unit="bài"
          subtitle="Tiến độ lý thuyết & bài tập"
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="blue"
        />
        <StatCard
          label="Thời gian tự học"
          value={totalStudyMinutes}
          unit="phút"
          subtitle={`Tương đương ${totalStudyHours} giờ học`}
          icon={<Clock className="h-5 w-5" />}
          accent="green"
        />
        <StatCard
          label="Đề thi đã làm"
          value={completedExamsCount}
          unit="đề"
          subtitle="Các lượt làm bài kiểm tra"
          icon={<Award className="h-5 w-5" />}
          accent="orange"
        />
        <StatCard
          label="Điểm trung bình"
          value={myAvgScore}
          unit={myScores.length > 0 ? '/ 10đ' : ''}
          subtitle="Khảo thí & Luyện tập"
          icon={<BarChart3 className="h-5 w-5" />}
          accent="cyan"
        />
      </div>

      {/* =========================================================================
          4. KẾ HOẠCH & NHIỆM VỤ HỌC TẬP (LEARNING PLAN)
          ========================================================================= */}
      <LearningPlanSection
        lastAccessedLesson={lastAccessed}
        subjects={subjects}
        chapters={chapters}
        progress={progress}
        exams={exams}
        examResults={examResults}
      />

      {/* =========================================================================
          5. KHÔNG GIAN MÔN HỌC KHỐI 12 (MY SUBJECTS HUB)
          ========================================================================= */}
      <div className="space-y-4">
        <SectionHeading
          badge="Không Gian Học Tập"
          badgeIcon={<Sparkles className="w-3.5 h-3.5 text-[#1746D1]" />}
          title="Không Gian Môn Học Khối 12"
          subtitle="Bấm chọn môn học để khám phá bài giảng số, sơ đồ lý thuyết và bài tập rèn luyện."
          action={
            <Link 
              href="/dashboard/student/subjects" 
              className="inline-flex items-center gap-1.5 text-xs font-black text-[#1746D1] hover:text-[#087CFF] transition-colors"
            >
              Xem chi tiết tất cả môn học <ChevronRight className="h-4 w-4" />
            </Link>
          }
        />

        {/* Grid thẻ môn học với màu sắc riêng biệt */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {subjectsWithStats.map((sub: any) => {
            const isMath = sub.name.toLowerCase().includes('toán');
            const theme = sub.theme;

            return (
              <Link
                key={sub.id}
                href={`/dashboard/student/subjects`}
                className={`group relative overflow-hidden rounded-2xl border ${theme.cardBorder} ${theme.cardBorderHover} ${theme.cardBg} p-5 shadow-2xs hover:shadow-lg transition-all duration-300 flex flex-col justify-between gap-4`}
              >
                {/* Dải màu accent bên trái */}
                <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${theme.borderAccent}`} />

                <div className="space-y-3.5 pl-1">
                  {/* Top Bar: Icon + Subject Badges */}
                  <div className="flex items-start justify-between gap-2">
                    <div className={`w-12 h-12 rounded-xl ${theme.iconBg} ${theme.iconColor} border ${theme.iconBorder} flex items-center justify-center font-black text-lg shadow-2xs group-hover:scale-110 transition-transform`}>
                      <SubjectIcon name={sub.name} className="h-6 w-6" />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}>
                        {theme.shortCode}
                      </span>
                    </div>
                  </div>

                  {/* Tên môn học & thông tin chương */}
                  <div>
                    <h3 className="font-black font-heading text-lg sm:text-xl text-foreground group-hover:text-primary transition-colors m-0">
                      Môn {sub.name}
                    </h3>
                    <p className="text-xs text-muted-foreground font-semibold mt-1 m-0 flex items-center gap-2">
                      <span>{sub.totalChapters} Chương học</span>
                      <span>&bull;</span>
                      <span>{sub.totalLessons} Bài giảng</span>
                      <span>&bull;</span>
                      <span>{sub.totalExams} Đề thi</span>
                    </p>
                  </div>
                </div>

                {/* Progress bar theo màu môn học */}
                <div className="space-y-2 pt-3 border-t border-border/60 pl-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-muted-foreground text-[11px]">Tiến độ học</span>
                    <span className={`font-ui ${theme.textColor}`}>
                      {sub.completedLessons}/{sub.totalLessons} bài ({sub.percent}%)
                    </span>
                  </div>
                  
                  <div className="w-full bg-muted/60 rounded-full h-2 overflow-hidden">
                    <div 
                      className={`h-full rounded-full transition-all duration-700 ${theme.progressBar}`}
                      style={{ width: `${sub.percent}%` }}
                    />
                  </div>

                  <div className="pt-1 flex items-center justify-between text-xs font-extrabold">
                    <span className="text-muted-foreground text-[11px] group-hover:text-foreground transition-colors">
                      {sub.percent === 100 ? 'Đã hoàn thành' : sub.percent > 0 ? 'Đang học' : 'Bắt đầu ngay'}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-[11px] ${theme.textColor} group-hover:translate-x-1 transition-transform`}>
                      Vào học <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>

              </Link>
            );
          })}
        </div>
      </div>

      {/* =========================================================================
          6. NỘI DUNG CHÍNH (2 CỘT DASHBOARD: BÀI ĐANG DỞ, THÔNG BÁO, HOẠT ĐỘNG)
          ========================================================================= */}
      <div className="grid gap-6 md:grid-cols-12 items-start">
        
        {/* CỘT TRÁI (COL-SPAN-8): BÀI HỌC DANG DỞ, THÔNG BÁO, HỎI ĐÁP */}
        <div className="md:col-span-8 space-y-6">
          
          {/* WIDGET BÀI HỌC ĐANG HỌC DỞ VỚI MÀU SẮC RIÊNG BIỆT */}
          {lastAccessed && lastAccessed.lessons && (
            <div className="rounded-3xl border border-[#b6d4fe] dark:border-border bg-gradient-to-r from-[#e7f1ff]/60 via-card to-card p-5 sm:p-6 shadow-xs space-y-4 relative overflow-hidden">
              <div className="flex items-center justify-between border-b border-border/80 pb-3">
                <span className="text-xs font-extrabold text-[#084298] dark:text-blue-300 uppercase tracking-wider flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-blue-600 animate-ping" />
                  <Clock className="h-4 w-4 text-primary" /> Tiếp tục bài học đang dở
                </span>
                <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  {lastAccessed.lessons.chapters?.subjects?.name}
                </span>
              </div>
              
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="font-extrabold text-base sm:text-lg text-foreground m-0">
                    {lastAccessed.lessons.title}
                  </h4>
                  <p className="text-xs text-muted-foreground font-semibold m-0">
                    {lastAccessed.lessons.chapters?.title}
                  </p>
                </div>
                
                <Link 
                  href={`/dashboard/student/lessons/${lastAccessed.lessons.id}`}
                  className="btn-primary shrink-0 self-start sm:self-auto shadow-sm px-5 py-2.5 text-xs flex items-center gap-2"
                >
                  <PlayCircle className="h-4 w-4" /> Học tiếp ngay
                </Link>
              </div>
            </div>
          )}

          {/* BẢNG TIN THÔNG BÁO NHÀ TRƯỜNG & LỚP */}
          <div className="rounded-3xl border border-border bg-card p-5 sm:p-6 shadow-xs">
            <AnnouncementManager
              initialAnnouncements={announcements}
              userRole={userRole}
              token={token}
              userEmail={studentDetail?.full_name || ''}
            />
          </div>

          {/* BANNER HỎI ĐÁP HỖ TRỢ HỌC TẬP */}
          <div className="rounded-3xl border border-[#b6d4fe]/70 dark:border-border bg-gradient-to-r from-[#e7f1ff]/40 via-card to-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-500/20 shrink-0">
                <MessageSquare className="h-6 w-6" />
              </div>
              <div>
                <h4 className="font-extrabold text-base text-foreground m-0">
                  Có câu hỏi hoặc thắc mắc bài giảng?
                </h4>
                <p className="text-xs text-muted-foreground font-semibold m-0 mt-0.5">
                  Gửi câu hỏi trực tiếp cho Giáo viên bộ môn để được giải đáp chi tiết.
                </p>
              </div>
            </div>
            <Link 
              href="/dashboard/student/support"
              className="btn-primary shrink-0 self-start sm:self-auto text-xs py-2.5 px-4"
            >
              Gửi câu hỏi <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

        </div>

        {/* CỘT PHẢI (COL-SPAN-4): BẢNG XẾP HẠNG & HOẠT ĐỘNG */}
        <div className="md:col-span-4 space-y-6">
          
          {/* BẢNG VÀNG THI ĐUA HỌC TẬP (LEADERBOARD) */}
          <div className="rounded-3xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h3 className="font-black text-base font-heading flex items-center gap-2 m-0 text-foreground">
                <Trophy className="h-5 w-5 text-amber-500" /> Bảng Vàng Vinh Danh
              </h3>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-400/30">
                Top 5 Thi Đua
              </span>
            </div>
            
            {leaderboard.length === 0 ? (
              <p className="text-xs text-muted-foreground italic m-0">Chưa có dữ liệu xếp hạng học sinh.</p>
            ) : (
              <div className="space-y-3">
                {leaderboard.map((item, index) => {
                  let rankBadge = (
                    <div className="h-7 w-7 rounded-lg bg-muted text-muted-foreground flex items-center justify-center text-xs font-bold border border-border shrink-0">
                      {index + 1}
                    </div>
                  );

                  if (index === 0) {
                    rankBadge = (
                      <div className="h-7 w-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xs font-black shadow-2xs border border-amber-400/40 shrink-0">
                        <Trophy className="h-3.5 w-3.5" />
                      </div>
                    );
                  } else if (index === 1) {
                    rankBadge = (
                      <div className="h-7 w-7 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center text-xs font-black shadow-2xs border border-slate-300 dark:border-slate-700 shrink-0">
                        <Award className="h-3.5 w-3.5" />
                      </div>
                    );
                  } else if (index === 2) {
                    rankBadge = (
                      <div className="h-7 w-7 rounded-lg bg-amber-700/15 text-amber-700 dark:text-amber-500 flex items-center justify-center text-xs font-black shadow-2xs border border-amber-600/30 shrink-0">
                        <Award className="h-3.5 w-3.5" />
                      </div>
                    );
                  }

                  return (
                    <div key={index} className="flex items-center justify-between text-xs border-b border-border/50 pb-2.5 last:border-b-0 last:pb-0 font-semibold">
                      <div className="flex items-center gap-3 min-w-0">
                        {rankBadge}
                        <div className="min-w-0">
                          <p className="font-extrabold text-foreground truncate m-0">{item.name}</p>
                          <span className="block text-[10px] text-muted-foreground uppercase">{item.mshs}</span>
                        </div>
                      </div>
                      
                      <div className="text-right shrink-0">
                        <span className="block text-xs font-black text-primary">{item.avgScore}đ TB</span>
                        <span className="block text-[10px] text-muted-foreground">{item.completedCount} bài học</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* HOẠT ĐỘNG GẦN ĐÂY */}
          <div className="rounded-3xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-4">
            <h3 className="font-black text-base font-heading flex items-center gap-2 border-b border-border pb-3 m-0 text-foreground">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" /> Hoạt Động Gần Đây
            </h3>

            {(!recentProgress || recentProgress.length === 0) ? (
              <p className="text-xs text-muted-foreground italic m-0">Chưa có bài học nào được hoàn thành gần đây.</p>
            ) : (
              <div className="space-y-3">
                {recentProgress.map((prog: any) => {
                  const subjectName = prog.lessons?.chapters?.subjects?.name || 'Môn học';
                  const theme = getSubjectColorTheme(subjectName);

                  return (
                    <div key={prog.id} className="flex gap-3 items-start text-xs border-b border-border/50 pb-3 last:border-b-0 last:pb-0">
                      <div className={`h-8 w-8 rounded-xl ${theme.iconBg} ${theme.iconColor} border ${theme.iconBorder} flex items-center justify-center shrink-0 mt-0.5`}>
                        <SubjectIcon name={subjectName} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 space-y-1 flex-1">
                        <p 
                          className="font-extrabold text-foreground line-clamp-2 break-words leading-snug m-0"
                          title={prog.lessons?.title}
                        >
                          {prog.lessons?.title}
                        </p>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] px-2 py-0.2 rounded-full font-bold border ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}>
                            {subjectName}
                          </span>
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                            Đã hoàn thành
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          
        </div>
      </div>
    </div>
  );
}
