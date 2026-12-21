import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { supabaseAdmin, verifySessionToken } from '@/lib/supabase';
import ExamSessionClient from './ExamSessionClient';

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ mode?: string; preview?: string }>;
}

export default async function ExamPage({ params, searchParams }: PageProps) {
  const resolvedParams = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const examId = resolvedParams.id;
  const initialMode = resolvedSearchParams?.mode === 'guided' ? 'guided' : 'practice';

  // 1. Kiểm tra xác thực của học sinh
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

  if (!supabaseAdmin) {
    redirect('/dashboard/student');
  }

  // 2. Lấy thông tin đề thi và các câu hỏi đi kèm
  let { data: exam } = await supabaseAdmin
    .from('exams')
    .select('*, subjects(name)')
    .eq('id', examId)
    .single();

  if (!exam) {
    const fallbackRes = await supabaseAdmin
      .from('exams')
      .select('*')
      .eq('id', examId)
      .single();
    exam = fallbackRes.data;
  }

  if (!exam) {
    redirect('/dashboard/student');
  }

  const { data: questions } = await supabaseAdmin
    .from('questions')
    .select('*')
    .eq('exam_id', examId)
    .order('order_index', { ascending: true });

  const isTeacherPreview =
    payload.role === 'teacher' ||
    payload.role === 'head_of_department' ||
    payload.role === 'admin' ||
    resolvedSearchParams?.preview === 'teacher';

  // 3. Lấy toàn bộ lịch sử các lần làm bài trước đó của học sinh cho đề thi này
  const { data: previousResults } = isTeacherPreview
    ? { data: [] }
    : await supabaseAdmin
        .from('exam_results')
        .select('*')
        .eq('exam_id', examId)
        .eq('student_id', studentId)
        .order('created_at', { ascending: false });

  return (
    <div className="w-full min-h-screen">
      <ExamSessionClient 
        exam={exam} 
        questions={questions || []} 
        studentId={studentId}
        previousResults={previousResults || []}
        initialStudyMode={initialMode}
        isTeacherPreview={isTeacherPreview}
      />
    </div>
  );
}
