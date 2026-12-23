'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Award, Clock, CheckCircle2, AlertTriangle, 
  ChevronLeft, ClipboardList, HelpCircle, Check, X,
  ArrowRight, ArrowLeft, Layers, Sparkles, Maximize2,
  Minimize2, Flag, RotateCcw, BookOpen, AlertCircle,
  Eye, CheckSquare, XCircle, Send, ZoomIn, ZoomOut,
  SlidersHorizontal, ChevronRight, CornerDownRight,
  ListFilter, LayoutGrid, Menu, History, Calendar,
  Lightbulb, Compass
} from 'lucide-react';
import { createSupabaseClient } from '@/lib/supabase';
import MathRenderer from '@/components/MathRenderer';
import { parseAndRepairJson } from '@/lib/jsonRepair';
import { generateGuidedHint } from '@/lib/guidedHintHelper';
import {
  QuestionType,
  isVsatExam,
  parseMatchingOptions,
  parseMatchingAnswer,
  isMatchingOptionsData,
  isMatchingAnswerData,
  cleanOptionText
} from '@/lib/examUtils';

interface Question {
  id: string;
  content: string;
  question_type?: QuestionType;
  options: any;
  correct_option_index?: number;
  correct_answer?: any;
  explanation?: string;
  level?: string;
  points?: number;
  order_index: number;
}

interface Exam {
  id: string;
  title: string;
  duration_minutes: number;
  subject_id: string;
  exam_type?: string;
  subjects?: { name: string };
}

interface ExamSessionClientProps {
  exam: Exam;
  questions: Question[];
  studentId: string;
  previousResults?: any[];
  initialStudyMode?: 'practice' | 'guided';
  isTeacherPreview?: boolean;
}

// cleanOptionText được import từ @/lib/examUtils

// Helpers nhận diện loại câu hỏi
const getQuestionType = (q: Question): QuestionType => {
  const declaredType = q.question_type || (q as any).type;
  if (declaredType === 'matching') return 'matching';

  let rawOpts: any = q.options;
  if (typeof rawOpts === 'string') {
    try { rawOpts = parseAndRepairJson(rawOpts); } catch (e) {}
  }
  if (isMatchingOptionsData(rawOpts) || isMatchingAnswerData(q.correct_answer)) {
    return 'matching';
  }

  if (declaredType === 'tf' || declaredType === 'saq') return declaredType;
  if (declaredType === 'mcq') {
    const opts = parseOptions(q.options, 'mcq');
    if (opts.length === 0) return 'saq';
    const contentLower = (q.content || '').toLowerCase();
    if (
      contentLower.includes('đúng hoặc sai') || 
      contentLower.includes('đúng sai') || 
      contentLower.includes('tính đúng/sai') || 
      contentLower.includes('tính đúng sai') || 
      contentLower.includes('xét tính đúng') ||
      contentLower.includes('mệnh đề sau')
    ) {
      return 'tf';
    }
    return 'mcq';
  }

  const contentLower = (q.content || '').toLowerCase();
  if (
    contentLower.includes('đúng hoặc sai') || 
    contentLower.includes('đúng sai') || 
    contentLower.includes('tính đúng/sai') || 
    contentLower.includes('tính đúng sai') || 
    contentLower.includes('xét tính đúng') ||
    contentLower.includes('mệnh đề sau')
  ) {
    return 'tf';
  }

  if (typeof q.correct_answer === 'object' && q.correct_answer !== null && !Array.isArray(q.correct_answer)) {
    return 'tf';
  }
  if (typeof q.correct_answer === 'string') {
    try {
      const parsedCa = parseAndRepairJson(q.correct_answer);
      if (typeof parsedCa === 'object' && parsedCa !== null && !Array.isArray(parsedCa)) return 'tf';
    } catch (e) {}
  }

  const opts = parseOptions(q.options, 'mcq');
  if (opts.length === 0) return 'saq';

  return 'mcq';
};

const parseOptions = (rawOptions: any, type?: QuestionType): { id: string; text: string }[] => {
  if (!rawOptions || type === 'matching') return [];
  let list: any[] = [];
  if (Array.isArray(rawOptions)) {
    list = rawOptions;
  } else if (typeof rawOptions === 'string') {
    try {
      const parsed = parseAndRepairJson(rawOptions);
      if (Array.isArray(parsed)) list = parsed;
      else if (typeof parsed === 'object' && parsed !== null) {
        list = Object.entries(parsed).map(([key, val]) => ({ id: key, text: val }));
      }
    } catch (e) {}
  }

  if (list.length === 0) return [];

  const isTf = type === 'tf';
  const defaultKeys = isTf ? ['a', 'b', 'c', 'd'] : ['A', 'B', 'C', 'D'];

  return list.map((opt, idx) => {
    if (typeof opt === 'object' && opt !== null) {
      const rawId = opt.id || defaultKeys[idx] || String(idx + 1);
      return {
        id: isTf ? String(rawId).toLowerCase() : String(rawId).toUpperCase(),
        text: cleanOptionText(opt.text ?? opt.content ?? opt)
      };
    }
    return {
      id: defaultKeys[idx] || String(idx + 1),
      text: cleanOptionText(opt)
    };
  });
};

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

interface ExamTimerProps {
  initialSeconds: number;
  expiresAt: number;
  isSubmitted: boolean;
  onTimeUp: () => void;
  onTick?: (secondsLeft: number) => void;
}

const ExamTimer = React.memo(function ExamTimer({
  initialSeconds,
  expiresAt,
  isSubmitted,
  onTimeUp,
  onTick
}: ExamTimerProps) {
  const [seconds, setSeconds] = useState(initialSeconds);
  const onTimeUpRef = useRef(onTimeUp);
  onTimeUpRef.current = onTimeUp;
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;
  const hasFiredTimeUpRef = useRef(false);

  useEffect(() => {
    hasFiredTimeUpRef.current = false;
    const syncRemaining = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
    setSeconds(syncRemaining);
    onTickRef.current?.(syncRemaining);
  }, [expiresAt, initialSeconds]);

  useEffect(() => {
    if (isSubmitted) return;

    const tick = () => {
      const remaining = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
      setSeconds(remaining);
      onTickRef.current?.(remaining);
      if (remaining <= 0 && !hasFiredTimeUpRef.current) {
        hasFiredTimeUpRef.current = true;
        onTimeUpRef.current();
      }
    };

    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [isSubmitted, expiresAt]);

  return (
    <div className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border font-mono font-bold text-xs sm:text-sm shrink-0 transition-colors ${
      seconds <= 300 
        ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 animate-pulse' 
        : 'bg-primary/10 border-primary/20 text-primary'
    }`}>
      <Clock className="h-4 w-4" />
      <span>{formatTime(seconds)}</span>
    </div>
  );
});

interface QuestionCardProps {
  q: Question;
  qIndex: number;
  userAns: any;
  isFlagged: boolean;
  fontSizeClass: string;
  isVsat?: boolean;
  isGuidedMode?: boolean;
  isHintOpen?: boolean;
  subjectName?: string;
  onSelectMcq: (qId: string, optKey: string) => void;
  onSelectTf: (qId: string, subKey: string, val: boolean) => void;
  onSelectMatching: (qId: string, leftId: string, rightId: string) => void;
  onUpdateSaq: (qId: string, val: string) => void;
  onToggleFlag: (qId: string) => void;
  onClearAnswer: (qId: string) => void;
  onToggleHint?: (qId: string) => void;
}

const QuestionCard = React.memo(function QuestionCard({
  q,
  qIndex,
  userAns,
  isFlagged,
  fontSizeClass,
  isVsat = false,
  isGuidedMode = false,
  isHintOpen = false,
  subjectName,
  onSelectMcq,
  onSelectTf,
  onSelectMatching,
  onUpdateSaq,
  onToggleFlag,
  onClearAnswer,
  onToggleHint
}: QuestionCardProps) {
  const qType = useMemo(() => getQuestionType(q), [q]);
  const opts = useMemo(() => parseOptions(q.options, qType), [q.options, qType]);
  const matchingOpts = useMemo(() => (qType === 'matching' ? parseMatchingOptions(q.options) : { left: [], right: [] }), [q.options, qType]);
  const guidedHint = useMemo(() => {
    if (!isGuidedMode || !isHintOpen) return null;
    return generateGuidedHint({ ...q, question_type: qType }, subjectName);
  }, [isGuidedMode, isHintOpen, q, qType, subjectName]);

  return (
    <div 
      id={`question-${q.id}`}
      className="flat-card relative scroll-mt-24 transition-colors border shadow-xs bg-card rounded-2xl touch-manipulation [content-visibility:auto] [contain-intrinsic-size:1px_300px] overflow-hidden border-sky-200 dark:border-sky-800/60 hover:border-sky-400"
    >
      {/* Header câu hỏi chuẩn hiện đại */}
      <div className="bg-[#00a8e8] dark:bg-sky-700 text-white px-4 sm:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-black text-sm sm:text-base tracking-tight">
            Câu {q.order_index || qIndex + 1}
          </span>
          <span className="text-[11px] font-bold bg-white/20 px-2.5 py-0.5 rounded-md">
            {qType === 'tf' ? 'Đúng – Sai' : qType === 'mcq' ? '4 Lựa chọn' : qType === 'matching' ? 'Ghép cặp' : 'Trả lời ngắn'}
          </span>
          {q.level && (
            <span className="text-[10px] font-extrabold bg-black/15 px-2 py-0.5 rounded-md">
              {q.level}
            </span>
          )}
          {!isVsat && (
            <span className="text-[10px] font-extrabold bg-white/20 px-2 py-0.5 rounded-md">
              {q.points !== undefined && !isNaN(Number(q.points)) ? Number(q.points) : (qType === 'tf' || qType === 'matching' ? 1.0 : qType === 'saq' ? 0.5 : 0.25)} điểm
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isGuidedMode && onToggleHint && (
            <button
              type="button"
              onClick={() => onToggleHint(q.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors touch-manipulation ${
                isHintOpen ? 'bg-amber-400 text-slate-900' : 'bg-white/20 hover:bg-white/30 text-white'
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>{isHintOpen ? 'Ẩn gợi ý' : 'Gợi ý'}</span>
            </button>
          )}
          {userAns !== undefined && (
            <button
              type="button"
              onClick={() => onClearAnswer(q.id)}
              className="text-[11px] font-bold bg-white/15 hover:bg-rose-500 px-2.5 py-1 rounded-lg transition-colors touch-manipulation"
              title="Xóa câu trả lời này"
            >
              Xóa chọn
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleFlag(q.id)}
            className={`p-1.5 rounded-lg transition-colors touch-manipulation ${
              isFlagged ? 'bg-amber-400 text-slate-900 shadow-xs' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
            title="Đánh dấu câu hỏi cần xem lại (Phím tắt: F)"
          >
            <Flag className={`h-4 w-4 ${isFlagged ? 'fill-rose-600 text-rose-600' : ''}`} />
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-6 space-y-5">
        {/* Nội dung đề bài */}
        <div className={`font-medium text-foreground leading-relaxed ${fontSizeClass}`}>
          <MathRenderer content={q.content} />
        </div>

        {/* TRẮC NGHIỆM 4 PHƯƠNG ÁN LỰA CHỌN */}
        {qType === 'mcq' && (
          <div className="rounded-xl border border-border overflow-hidden divide-y divide-border/70">
            {opts.map((opt, optIdx) => {
              const optKey = ['A', 'B', 'C', 'D'][optIdx] || opt.id.toUpperCase();
              const isSelected = String(userAns || '').toUpperCase() === optKey;

              return (
                <label
                  key={opt.id || optIdx}
                  onClick={() => onSelectMcq(q.id, optKey)}
                  className={`flex items-center gap-4 px-4 py-3.5 cursor-pointer transition-colors select-none touch-manipulation ${
                    isSelected
                      ? 'bg-sky-500/10 text-sky-800 dark:text-sky-200 font-bold'
                      : optIdx % 2 === 0
                        ? 'bg-background hover:bg-muted/40'
                        : 'bg-muted/25 hover:bg-muted/50'
                  }`}
                >
                  <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                    isSelected ? 'border-sky-600 bg-sky-600' : 'border-muted-foreground/50 bg-background'
                  }`}>
                    {isSelected && <span className="w-2 h-2 rounded-full bg-white" />}
                  </span>
                  <span className="font-black text-xs text-sky-700 dark:text-sky-400 shrink-0 w-5">{optKey}.</span>
                  <div className={`min-w-0 flex-1 break-words font-medium ${fontSizeClass}`}>
                    <MathRenderer content={opt.text} />
                  </div>
                </label>
              );
            })}
          </div>
        )}

        {/* TRẮC NGHIỆM ĐÚNG / SAI */}
        {qType === 'tf' && (
          <div className="rounded-xl border border-border overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-muted/50 border-b border-border text-xs font-black text-foreground">
                  <th className="py-2.5 px-4 text-center w-20">Đúng</th>
                  <th className="py-2.5 px-4 text-center w-20">Sai</th>
                  <th className="py-2.5 px-4">Mệnh đề</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {opts.map((opt, optIdx) => {
                  const subKey = ['a', 'b', 'c', 'd'][optIdx] || opt.id.toLowerCase();
                  const currentChoice = userAns ? userAns[subKey] : undefined;

                  return (
                    <tr
                      key={opt.id || optIdx}
                      className={optIdx % 2 === 0 ? 'bg-background' : 'bg-muted/25'}
                    >
                      <td className="py-3 px-4 text-center align-middle">
                        <button
                          type="button"
                          onClick={() => onSelectTf(q.id, subKey, true)}
                          aria-label={`Mệnh đề ${subKey} Đúng`}
                          className={`w-6 h-6 rounded-full border-2 inline-flex items-center justify-center transition-all touch-manipulation ${
                            currentChoice === true
                              ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs scale-105'
                              : 'border-muted-foreground/50 bg-background hover:border-emerald-500'
                          }`}
                        >
                          {currentChoice === true && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-center align-middle">
                        <button
                          type="button"
                          onClick={() => onSelectTf(q.id, subKey, false)}
                          aria-label={`Mệnh đề ${subKey} Sai`}
                          className={`w-6 h-6 rounded-full border-2 inline-flex items-center justify-center transition-all touch-manipulation ${
                            currentChoice === false
                              ? 'border-rose-600 bg-rose-600 text-white shadow-xs scale-105'
                              : 'border-muted-foreground/50 bg-background hover:border-rose-500'
                          }`}
                        >
                          {currentChoice === false && <X className="h-3.5 w-3.5 stroke-[3]" />}
                        </button>
                      </td>
                      <td className={`py-3 px-4 font-medium text-foreground align-middle ${fontSizeClass}`}>
                        <MathRenderer content={opt.text} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* PHẦN III (V-SAT): GHÉP CẶP / GHÉP NỐI 2 CỘT */}
        {qType === 'matching' && (() => {
          const rowCount = Math.max(matchingOpts.left.length, matchingOpts.right.length);
          if (rowCount === 0) {
            return (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 font-semibold">
                Câu hỏi ghép cặp này chưa có dữ liệu Cột trái / Cột phải trong CSDL. Giáo viên vui lòng mở trình soạn đề, nhập lại JSON chuẩn V-SAT (hoặc bổ sung cột trái/phải) và bấm Lưu Đề Thi.
              </div>
            );
          }

          const avgLeft = matchingOpts.left.reduce((s, it) => s + (it.text || '').length, 0) / Math.max(1, matchingOpts.left.length);
          const avgRight = matchingOpts.right.reduce((s, it) => s + (it.text || '').length, 0) / Math.max(1, matchingOpts.right.length);
          const leftColClass =
            avgLeft > avgRight * 1.4
              ? 'md:col-span-8 lg:col-span-9'
              : avgRight > avgLeft * 1.4
                ? 'md:col-span-4 lg:col-span-3'
                : 'md:col-span-6';
          const rightColClass =
            avgLeft > avgRight * 1.4
              ? 'md:col-span-4 lg:col-span-3'
              : avgRight > avgLeft * 1.4
                ? 'md:col-span-8 lg:col-span-9'
                : 'md:col-span-6';

          return (
            <div className="space-y-4">
              {/* Bảng ghép cặp 2 cột cân đối tự động theo độ dài nội dung */}
              <div className="rounded-xl border border-border/80 overflow-hidden divide-y divide-border/50">
                {Array.from({ length: rowCount }).map((_, rowIdx) => {
                  const leftItem = matchingOpts.left[rowIdx];
                  const rightItem = matchingOpts.right[rowIdx];
                  return (
                    <div
                      key={rowIdx}
                      className={`grid grid-cols-1 md:grid-cols-12 items-center ${rowIdx % 2 === 0 ? 'bg-muted/35' : 'bg-background'}`}
                    >
                      <div className={`${leftColClass} px-4 py-3 flex items-start gap-3`}>
                        {leftItem ? (
                          <>
                            <span className="font-black text-xs text-foreground shrink-0 pt-0.5 w-5">
                              {leftItem.id}.
                            </span>
                            <div className={`min-w-0 flex-1 font-medium text-foreground ${fontSizeClass}`}>
                              <MathRenderer content={leftItem.text} />
                            </div>
                          </>
                        ) : (
                          <span className="hidden md:block">&nbsp;</span>
                        )}
                      </div>
                      <div className={`${rightColClass} px-4 py-3 flex items-start gap-2.5 border-t border-border/40 md:border-t-0 md:border-l md:border-border/40`}>
                        {rightItem ? (
                          <>
                            <span className="font-black text-xs text-foreground shrink-0 pt-0.5 w-5">
                              {rightItem.id}.
                            </span>
                            <div className={`min-w-0 flex-1 font-medium text-foreground ${fontSizeClass}`}>
                              <MathRenderer content={rightItem.text} />
                            </div>
                          </>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Hàng chọn đáp án ghép nối chuẩn V-SAT ĐH Cần Thơ */}
              <div className="pt-1 space-y-2.5">
                <span className="text-xs font-black text-foreground block">Trả lời:</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {matchingOpts.left.map((leftItem) => {
                    const selectedVal = userAns && typeof userAns === 'object' ? (userAns[leftItem.id] || '') : '';
                    return (
                      <div
                        key={leftItem.id}
                        className="flex items-center gap-2.5"
                      >
                        <span className="text-xs font-bold text-muted-foreground shrink-0">Ý {leftItem.id}:</span>
                        <select
                          value={selectedVal}
                          onChange={(e) => onSelectMatching(q.id, leftItem.id, e.target.value)}
                          className={`flex-1 min-w-0 rounded-xl border px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 cursor-pointer transition-colors ${
                            selectedVal
                              ? 'bg-sky-500/10 border-sky-500/50 text-sky-700 dark:text-sky-300 font-bold'
                              : 'bg-background border-border text-foreground'
                          }`}
                        >
                          <option value="">Chọn phương án</option>
                          {matchingOpts.right.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.id}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}

        {/* TRẢ LỜI NGẮN */}
        {qType === 'saq' && (
          <div className="p-4 rounded-xl bg-muted/20 border border-border flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="text-xs font-black text-foreground shrink-0">Trả lời:</span>
            <input
              type="text"
              placeholder={isVsat
                ? 'Dùng dấu chấm . hoặc dấu phẩy , để phân cách phần nguyên và phần thập phân (Tối đa 2 chữ số thập phân)'
                : 'Nhập kết quả (VD: 10,1 hoặc -12)...'}
              value={userAns || ''}
              onChange={(e) => onUpdateSaq(q.id, e.target.value)}
              className={`flex-1 px-3.5 py-2.5 rounded-xl border border-border bg-background font-mono font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-sky-500 transition-all touch-manipulation ${fontSizeClass}`}
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onUpdateSaq(q.id, (userAns || '') + '-')}
                className="px-2.5 py-2 rounded-lg border border-border bg-card hover:bg-muted font-mono font-bold text-xs touch-manipulation active:scale-95"
                title="Thêm dấu âm (-)"
              >
                - (Âm)
              </button>
              <button
                type="button"
                onClick={() => onUpdateSaq(q.id, (userAns || '') + ',')}
                className="px-2.5 py-2 rounded-lg border border-border bg-card hover:bg-muted font-mono font-bold text-xs touch-manipulation active:scale-95"
                title="Thêm dấu phẩy thập phân (,)"
              >
                , (Phẩy)
              </button>
            </div>
          </div>
        )}

      {/* CHẾ ĐỘ 2: KHUNG GỢI Ý & CÔNG THỨC (KHÔNG HIỂN THỊ ĐÁP ÁN) */}
      {isGuidedMode && isHintOpen && guidedHint && (
        <div className="mt-4 p-4 sm:p-5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300/80 dark:border-amber-500/35 space-y-3.5 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 dark:border-amber-500/25 pb-2.5">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-black text-xs sm:text-sm">
              <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{guidedHint.topicLabel}</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-300/70 dark:border-amber-500/30">
              Chỉ gợi ý — Không có đáp án
            </span>
          </div>

          {guidedHint.formulas.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
                Công thức trọng tâm:
              </span>
              <div className="space-y-1.5">
                {guidedHint.formulas.map((formula, fIdx) => (
                  <div
                    key={fIdx}
                    className="p-2.5 rounded-xl bg-white/80 dark:bg-background/60 border border-amber-200/70 dark:border-amber-500/20 text-xs sm:text-sm font-medium text-foreground"
                  >
                    <MathRenderer content={formula} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {guidedHint.hints.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
                Gợi ý hướng làm bài:
              </span>
              <ul className="space-y-1.5 pl-4 m-0 list-disc text-xs sm:text-sm font-medium text-foreground/90">
                {guidedHint.hints.map((hint, hIdx) => (
                  <li key={hIdx}>
                    <MathRenderer content={hint} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
});

export default function ExamSessionClient({
  exam,
  questions: initialQuestions,
  studentId,
  previousResults = [],
  initialStudyMode = 'practice',
  isTeacherPreview = false
}: ExamSessionClientProps) {
  const router = useRouter();
  const supabase = createSupabaseClient();
  
  // Sắp xếp câu hỏi theo thứ tự chuẩn
  const questions = useMemo(() => {
    return [...initialQuestions].sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
  }, [initialQuestions]);

  // Nhận diện đề thi chuẩn V-SAT (ĐH Cần Thơ)
  const isVsat = useMemo(
    () => isVsatExam(exam) || questions.some(q => getQuestionType(q) === 'matching'),
    [exam, questions]
  );

  // Phân loại câu hỏi theo Cấu trúc Đề thi Chuẩn 2026 của Bộ GD&ĐT hoặc Chuẩn V-SAT
  const part1Questions = useMemo(() => questions.filter(q => getQuestionType(q) === (isVsat ? 'tf' : 'mcq')), [questions, isVsat]);
  const part2Questions = useMemo(() => questions.filter(q => getQuestionType(q) === (isVsat ? 'mcq' : 'tf')), [questions, isVsat]);
  const part3Questions = useMemo(() => questions.filter(q => getQuestionType(q) === (isVsat ? 'matching' : 'saq')), [questions, isVsat]);
  const part4Questions = useMemo(() => questions.filter(q => getQuestionType(q) === (isVsat ? 'saq' : 'matching')), [questions, isVsat]);

  // Trạng thái bài làm & chế độ xem
  const [studyMode, setStudyMode] = useState<'practice' | 'guided'>(initialStudyMode);
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [viewMode, setViewMode] = useState<'focus' | 'list'>(() =>
    isVsatExam(exam) || initialQuestions.some(q => getQuestionType(q) === 'matching') ? 'list' : 'focus'
  );
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [fontSize, setFontSize] = useState<'sm' | 'base' | 'lg'>('base');
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<string, boolean>>({});
  const totalDurationSeconds = (exam.duration_minutes || 45) * 60;
  const timeLeftRef = useRef(totalDurationSeconds);
  const [timerExpiresAt, setTimerExpiresAt] = useState<number>(() => Date.now() + totalDurationSeconds * 1000);
  const [timerInitialSeconds, setTimerInitialSeconds] = useState<number>(totalDurationSeconds);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [draftRestoredNotice, setDraftRestoredNotice] = useState<string | null>(null);
  const [pendingAutoSubmit, setPendingAutoSubmit] = useState<boolean>(false);
  const hasHydratedDraftRef = useRef<boolean>(false);
  const draftStorageKey = `fprep_exam_draft_${studentId}_${exam.id}`;
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [gridFilter, setGridFilter] = useState<'all' | 'done' | 'undone' | 'flagged'>('all');
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'correct'>('all');
  const [expandedExplanations, setExpandedExplanations] = useState<Record<string, boolean>>({});

  // Lịch sử bài làm trước đó
  const [selectedAttemptIdx, setSelectedAttemptIdx] = useState<number>(0);
  const [isReviewingHistory, setIsReviewingHistory] = useState<boolean>(false);

  // Nạp dữ liệu một lần làm bài cũ vào màn hình xem lại
  const loadAttemptIntoReview = useCallback((attempt: any, attemptIdx: number = 0) => {
    if (!attempt) return;
    let loadedAnswers: Record<string, any> = {};
    if (attempt.answers) {
      if (typeof attempt.answers === 'object') {
        loadedAnswers = attempt.answers;
      } else if (typeof attempt.answers === 'string') {
        try {
          loadedAnswers = JSON.parse(attempt.answers);
        } catch (e) {}
      }
    }

    setAnswers(loadedAnswers);
    setResult({
      score: Number(attempt.score) || 0,
      correctCount: Number(attempt.correct_answers) || 0,
      totalCount: Number(attempt.total_questions) || questions.length,
      timeSpent: Number(attempt.time_spent_seconds) || 0,
      part1Correct: 0,
      part2Correct: 0,
      part3Correct: 0
    });
    setSelectedAttemptIdx(attemptIdx);
    setIsReviewingHistory(true);
    setIsSubmitted(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [questions.length]);

  // Tự động mở bài làm cũ nếu có URL param ?mode=review, hoặc khôi phục bài đang làm dở khi mất mạng/thoát ra
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'review' && previousResults && previousResults.length > 0) {
      hasHydratedDraftRef.current = true;
      loadAttemptIntoReview(previousResults[0], 0);
      return;
    }

    if (isTeacherPreview) {
      hasHydratedDraftRef.current = true;
      return;
    }

    try {
      const rawDraft = localStorage.getItem(draftStorageKey);
      if (rawDraft) {
        const draft = JSON.parse(rawDraft);
        const now = Date.now();
        const savedExpiresAt = Number(draft.expiresAt) || (now + totalDurationSeconds * 1000);
        const remainingSecs = Math.max(0, Math.floor((savedExpiresAt - now) / 1000));

        if (draft.answers && typeof draft.answers === 'object') {
          setAnswers(draft.answers);
        }
        if (draft.flaggedQuestions && typeof draft.flaggedQuestions === 'object') {
          setFlaggedQuestions(draft.flaggedQuestions);
        }
        if (typeof draft.currentQuestionIndex === 'number' && draft.currentQuestionIndex >= 0 && draft.currentQuestionIndex < questions.length) {
          setCurrentQuestionIndex(draft.currentQuestionIndex);
        }

        setTimerExpiresAt(savedExpiresAt);
        setTimerInitialSeconds(remainingSecs);
        timeLeftRef.current = remainingSecs;

        if (remainingSecs <= 0 || draft.pendingAutoSubmit) {
          setDraftRestoredNotice('Đã hết thời gian làm bài trong lúc bạn mất kết nối. Hệ thống đang tự động nộp bài làm đã lưu...');
          setPendingAutoSubmit(true);
        } else {
          const mins = Math.floor(remainingSecs / 60);
          const secs = remainingSecs % 60;
          setDraftRestoredNotice(`Đã khôi phục bài làm đang làm dở (còn ${mins} phút ${secs.toString().padStart(2, '0')} giây).`);
          setTimeout(() => setDraftRestoredNotice(null), 6000);
        }
      } else {
        const freshExpiresAt = Date.now() + totalDurationSeconds * 1000;
        setTimerExpiresAt(freshExpiresAt);
        setTimerInitialSeconds(totalDurationSeconds);
        localStorage.setItem(draftStorageKey, JSON.stringify({
          answers: {},
          flaggedQuestions: {},
          currentQuestionIndex: 0,
          startedAt: Date.now(),
          expiresAt: freshExpiresAt,
          pendingAutoSubmit: false,
          updatedAt: Date.now()
        }));
      }
    } catch (e) {
      console.warn('Không thể khôi phục bài làm tạm:', e);
    } finally {
      hasHydratedDraftRef.current = true;
    }
  }, [previousResults, loadAttemptIntoReview, draftStorageKey, isTeacherPreview, totalDurationSeconds, questions.length]);

  // Theo dõi trạng thái kết nối mạng (online / offline)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Tự động lưu nháp bài làm vào localStorage mỗi khi có thay đổi
  useEffect(() => {
    if (!hasHydratedDraftRef.current || isSubmitted || isTeacherPreview || isReviewingHistory) return;
    try {
      const rawExisting = localStorage.getItem(draftStorageKey);
      const existing = rawExisting ? JSON.parse(rawExisting) : {};
      localStorage.setItem(draftStorageKey, JSON.stringify({
        answers,
        flaggedQuestions,
        currentQuestionIndex,
        startedAt: existing.startedAt || Date.now(),
        expiresAt: timerExpiresAt,
        pendingAutoSubmit,
        updatedAt: Date.now()
      }));
    } catch (e) {
      console.warn('Không thể lưu nháp bài làm:', e);
    }
  }, [answers, flaggedQuestions, currentQuestionIndex, timerExpiresAt, pendingAutoSubmit, isSubmitted, isTeacherPreview, isReviewingHistory, draftStorageKey]);

  // Tự động nộp bài ngay khi có mạng trở lại hoặc ngay sau khi khôi phục bài đã hết giờ
  useEffect(() => {
    if (pendingAutoSubmit && isOnline && !isSubmitted && !submitting) {
      setPendingAutoSubmit(false);
      submitTestRef.current(true);
    }
  }, [pendingAutoSubmit, isOnline, isSubmitted, submitting]);

  // Kết quả sau khi nộp bài
  const [result, setResult] = useState<{
    score: number;
    correctCount: number;
    totalCount: number;
    timeSpent: number;
    part1Correct: number;
    part2Correct: number;
    part3Correct: number;
  } | null>(null);

  const handleTick = useCallback((secs: number) => {
    timeLeftRef.current = secs;
  }, []);

  const handleSelectMcq = useCallback((qId: string, optKey: string) => {
    setAnswers(prev => ({ ...prev, [qId]: optKey }));
  }, []);

  const handleSelectTf = useCallback((qId: string, subKey: string, val: boolean) => {
    setAnswers(prev => ({
      ...prev,
      [qId]: {
        ...(prev[qId] || {}),
        [subKey]: val
      }
    }));
  }, []);

  const handleSelectMatching = useCallback((qId: string, leftId: string, rightId: string) => {
    setAnswers(prev => {
      const current = { ...(prev[qId] || {}) };
      if (!rightId) {
        delete current[leftId];
      } else {
        current[leftId] = rightId;
      }
      return { ...prev, [qId]: current };
    });
  }, []);

  const handleUpdateSaq = useCallback((qId: string, val: string) => {
    setAnswers(prev => ({ ...prev, [qId]: val }));
  }, []);

  const handleClearAnswer = useCallback((qId: string) => {
    setAnswers(prev => {
      const copy = { ...prev };
      delete copy[qId];
      return copy;
    });
  }, []);

  // Phím tắt bàn phím tiện ích
  useEffect(() => {
    if (isSubmitted) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Bỏ qua nếu đang gõ trong input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      const activeQ = questions[currentQuestionIndex];
      if (!activeQ) return;

      const activeQType = getQuestionType(activeQ);

      // Chuyển câu bằng mũi tên trái / phải
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        setCurrentQuestionIndex(prev => Math.min(questions.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setCurrentQuestionIndex(prev => Math.max(0, prev - 1));
      } else if (e.key.toLowerCase() === 'f') {
        // Cắm cờ / Đánh dấu
        e.preventDefault();
        toggleFlag(activeQ.id);
      } else if (activeQType === 'mcq') {
        // Phím A, B, C, D hoặc 1, 2, 3, 4
        const keyMap: Record<string, string> = {
          '1': 'A', 'a': 'A', 'A': 'A',
          '2': 'B', 'b': 'B', 'B': 'B',
          '3': 'C', 'c': 'C', 'C': 'C',
          '4': 'D', 'd': 'D', 'D': 'D'
        };
        if (keyMap[e.key]) {
          e.preventDefault();
          setAnswers(prev => ({ ...prev, [activeQ.id]: keyMap[e.key] }));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentQuestionIndex, questions, isSubmitted]);

  // Đánh dấu câu hỏi cần xem lại
  const toggleFlag = useCallback((qId: string) => {
    setFlaggedQuestions(prev => ({
      ...prev,
      [qId]: !prev[qId]
    }));
  }, []);

  // Bật/tắt gợi ý cho từng câu hỏi ở Chế độ 2
  const toggleHint = useCallback((qId: string) => {
    setOpenHints(prev => ({
      ...prev,
      [qId]: !prev[qId]
    }));
  }, []);

  // Kiểm tra câu hỏi đã hoàn thành chưa
  const isQuestionAnswered = useCallback((q: Question) => {
    const qType = getQuestionType(q);
    const ans = answers[q.id];
    if (ans === undefined || ans === null) return false;
    if (qType === 'mcq') return String(ans).trim() !== '';
    if (qType === 'tf') {
      const opts = parseOptions(q.options, 'tf');
      const expectedKeys = opts.length > 0 ? opts.map(o => o.id.toLowerCase()) : ['a', 'b', 'c', 'd'];
      return expectedKeys.every(k => ans[k] !== undefined);
    }
    if (qType === 'saq') return String(ans).trim() !== '';
    if (qType === 'matching') {
      const mOpts = parseMatchingOptions(q.options);
      if (mOpts.left.length === 0) return false;
      return typeof ans === 'object' && mOpts.left.every(item => Boolean(ans[item.id]));
    }
    return false;
  }, [answers]);

  // Cuộn tới câu hỏi (chế độ list) hoặc chọn câu (chế độ focus)
  const jumpToQuestion = (index: number) => {
    setCurrentQuestionIndex(index);
    if (viewMode === 'list') {
      const targetQ = questions[index];
      if (targetQ) {
        const el = document.getElementById(`question-${targetQ.id}`);
        if (el) {
          const headerOffset = 90;
          const elementPosition = el.getBoundingClientRect().top;
          const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
          window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
        }
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setIsMobileDrawerOpen(false);
  };

  const submitTestRef = useRef<(force?: boolean) => Promise<void>>(async () => {});

  // Nộp bài tự động khi hết giờ
  const handleAutoSubmit = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setPendingAutoSubmit(true);
      setDraftRestoredNotice('Hết giờ làm bài nhưng đang mất kết nối mạng. Bài làm đã được lưu tạm và sẽ tự động nộp ngay khi có mạng!');
      return;
    }
    await submitTestRef.current(true);
  }, []);

  // Nộp bài thi
  const submitTest = async (force = false) => {
    if (isSubmitted || submitting) return;

    if (!force && !showConfirmModal) {
      setShowConfirmModal(true);
      return;
    }

    setSubmitting(true);

    let earnedPoints = 0;
    let correctCount = 0;
    let part1Score = 0;
    let part2Score = 0;
    let part3Score = 0;
    let totalMaxScore = 0;

    // Chấm điểm chuẩn Bộ GD&ĐT 2026 & V-SAT
    questions.forEach(q => {
      const qType = getQuestionType(q);
      const qPoints = q.points !== undefined && q.points !== null && !isNaN(Number(q.points)) && Number(q.points) > 0
        ? Number(q.points)
        : (isVsat ? 6 : (qType === 'tf' || qType === 'matching' ? 1.0 : qType === 'saq' ? 0.5 : 0.25));

      totalMaxScore += qPoints;
      const userAns = answers[q.id];
      if (userAns === undefined || userAns === null) return;

      if (qType === 'mcq') {
        const correctOpt = q.correct_answer 
          ? String(q.correct_answer).toUpperCase().trim() 
          : (q.correct_option_index !== undefined ? ['A', 'B', 'C', 'D'][q.correct_option_index] : 'A');
        
        if (String(userAns).toUpperCase().trim() === correctOpt) {
          correctCount++;
          earnedPoints += qPoints;
          part1Score += qPoints;
        }
      } else if (qType === 'tf') {
        let correctTarget: Record<string, boolean> = {};
        if (typeof q.correct_answer === 'object' && q.correct_answer !== null) {
          correctTarget = q.correct_answer;
        } else if (typeof q.correct_answer === 'string') {
          try { correctTarget = JSON.parse(q.correct_answer); } catch (e) {}
        }

        let matchingSubs = 0;
        const opts = parseOptions(q.options, 'tf');
        const subKeys = opts.length > 0 ? opts.map(o => o.id.toLowerCase()) : ['a', 'b', 'c', 'd'];

        subKeys.forEach(k => {
          if (userAns[k] === correctTarget[k]) matchingSubs++;
        });

        let qEarned = 0;
        if (matchingSubs === 4) { qEarned = qPoints * 1.0; correctCount++; }
        else if (matchingSubs === 3) { qEarned = qPoints * 0.5; }
        else if (matchingSubs === 2) { qEarned = qPoints * 0.25; }
        else if (matchingSubs === 1) { qEarned = qPoints * 0.1; }

        earnedPoints += qEarned;
        part2Score += qEarned;
      } else if (qType === 'matching') {
        const mOpts = parseMatchingOptions(q.options);
        const correctTarget = parseMatchingAnswer(q.correct_answer);
        const totalPairs = mOpts.left.length || Object.keys(correctTarget).length;
        if (totalPairs > 0) {
          let matchedPairs = 0;
          mOpts.left.forEach(item => {
            if (String(userAns[item.id] || '').toUpperCase().trim() === (correctTarget[item.id] || '')) {
              matchedPairs++;
            }
          });
          if (matchedPairs === totalPairs) {
            correctCount++;
            earnedPoints += qPoints;
            part3Score += qPoints;
          } else if (matchedPairs > 0) {
            const partial = qPoints * (matchedPairs / totalPairs);
            earnedPoints += partial;
            part3Score += partial;
          }
        }
      } else if (qType === 'saq') {
        const cleanUser = String(userAns).trim().replace(/,/g, '.').toLowerCase();
        const cleanCorrect = String(q.correct_answer || '').trim().replace(/,/g, '.').toLowerCase();
        if (cleanUser === cleanCorrect) {
          correctCount++;
          earnedPoints += qPoints;
          part3Score += qPoints;
        }
      }
    });

    const totalCount = questions.length;
    const maxScoreScale = isVsat ? 150 : 10;
    const score = totalMaxScore > 0 
      ? Math.round((earnedPoints / totalMaxScore) * maxScoreScale * 100) / 100 
      : 0;
    const timeSpent = (exam.duration_minutes || 45) * 60 - timeLeftRef.current;

    try {
      if (!isTeacherPreview) {
        const resultPayload: any = {
          student_id: studentId,
          exam_id: exam.id,
          score,
          correct_answers: correctCount,
          total_questions: totalCount,
          time_spent_seconds: Math.max(0, timeSpent),
          answers: answers
        };

        let { error: insertErr } = await supabase
          .from('exam_results')
          .insert(resultPayload);

        if (insertErr && (insertErr.message?.includes('answers') || insertErr.message?.includes('schema cache'))) {
          const { answers: _unused, ...fallbackPayload } = resultPayload;
          const resFallback = await supabase
            .from('exam_results')
            .insert(fallbackPayload);
          if (resFallback.error) throw resFallback.error;
        } else if (insertErr) {
          throw insertErr;
        }
      }

      setResult({
        score,
        correctCount,
        totalCount,
        timeSpent: Math.max(0, timeSpent),
        part1Correct: part1Score,
        part2Correct: part2Score,
        part3Correct: part3Score
      });
      setIsSubmitted(true);
      setPendingAutoSubmit(false);
      setDraftRestoredNotice(null);
      if (!isTeacherPreview) {
        try { localStorage.removeItem(draftStorageKey); } catch (e) {}
      }
      setShowConfirmModal(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Lỗi khi nộp bài:', err);
      if (force) {
        setPendingAutoSubmit(true);
        setDraftRestoredNotice('Không thể kết nối máy chủ để nộp bài lúc hết giờ. Bài làm đã được lưu tạm và sẽ tự động nộp lại ngay khi có mạng!');
      } else {
        alert('Không thể lưu kết quả bài làm. Vui lòng kiểm tra kết nối mạng và thử lại!');
      }
    } finally {
      setSubmitting(false);
    }
  };
  submitTestRef.current = submitTest;

  const answeredQuestionsCount = questions.filter(q => isQuestionAnswered(q)).length;
  const unansweredQuestions = questions.filter(q => !isQuestionAnswered(q));
  const progressPercent = questions.length > 0 ? Math.round((answeredQuestionsCount / questions.length) * 100) : 0;

  // Lớp CSS cỡ chữ động
  const fontSizeClass = fontSize === 'lg' ? 'text-base sm:text-lg' : fontSize === 'sm' ? 'text-xs sm:text-sm' : 'text-sm sm:text-base';

  // =========================================================================
  // GIAO DIỆN 1: MÀN HÌNH BÁO CÁO KẾT QUẢ & XEM LẠI BÀI THI (REVIEW MODE)
  // =========================================================================
  if (isSubmitted && result) {
    // Phân loại câu đúng / sai cho bộ lọc review
    const filteredReviewQuestions = questions.filter(q => {
      const qType = getQuestionType(q);
      const userAns = answers[q.id];

      let isCorrect = false;
      if (qType === 'mcq') {
        const correctOpt = q.correct_answer 
          ? String(q.correct_answer).toUpperCase().trim() 
          : (q.correct_option_index !== undefined ? ['A', 'B', 'C', 'D'][q.correct_option_index] : 'A');
        isCorrect = String(userAns || '').toUpperCase().trim() === correctOpt;
      } else if (qType === 'tf') {
        let correctTarget: Record<string, boolean> = {};
        if (typeof q.correct_answer === 'object' && q.correct_answer !== null) correctTarget = q.correct_answer;
        else if (typeof q.correct_answer === 'string') {
          try { correctTarget = JSON.parse(q.correct_answer); } catch (e) {}
        }
        const opts = parseOptions(q.options, 'tf');
        const subKeys = opts.length > 0 ? opts.map(o => o.id.toLowerCase()) : ['a', 'b', 'c', 'd'];
        isCorrect = subKeys.every(k => userAns && userAns[k] === correctTarget[k]);
      } else if (qType === 'matching') {
        const mOpts = parseMatchingOptions(q.options);
        const correctTarget = parseMatchingAnswer(q.correct_answer);
        isCorrect = mOpts.left.length > 0 && mOpts.left.every(item =>
          userAns && String(userAns[item.id] || '').toUpperCase().trim() === (correctTarget[item.id] || '')
        );
      } else if (qType === 'saq') {
        const cleanUser = String(userAns || '').trim().replace(/,/g, '.').toLowerCase();
        const cleanCorrect = String(q.correct_answer || '').trim().replace(/,/g, '.').toLowerCase();
        isCorrect = cleanUser === cleanCorrect;
      }

      if (reviewFilter === 'correct') return isCorrect;
      if (reviewFilter === 'wrong') return !isCorrect;
      return true;
    });

    return (
      <div className="space-y-8 animate-fade-in w-full max-w-5xl mx-auto px-4 py-8 select-none">
        
        {/* BANNER TỔNG KẾT ĐIỂM SỐ */}
        <div className="rounded-3xl border border-border bg-card p-6 sm:p-10 text-center space-y-6 relative overflow-hidden shadow-xl bg-gradient-to-br from-primary/10 via-card to-card">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-4 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            {isTeacherPreview ? 'Chế độ Giáo viên Làm Thử (Không lưu vào bảng điểm)' : 'Đã hoàn thành bài làm'}
          </div>

          <div className="space-y-1.5 max-w-2xl mx-auto">
            <h1 className="text-2xl sm:text-3xl font-black text-foreground font-heading tracking-tight m-0">
              Kết Quả: {exam.title}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground font-semibold flex items-center justify-center gap-3 m-0">
              <span>Môn: <strong className="text-foreground">{exam.subjects?.name || 'Toán học'}</strong></span>
              <span>&bull;</span>
              <span>Thời gian làm bài: <strong className="text-foreground">{Math.floor(result.timeSpent / 60)} phút {result.timeSpent % 60}s</strong></span>
            </p>
          </div>

          {/* Bộ chọn lịch sử các lần làm bài nếu học sinh đã làm nhiều lần */}
          {previousResults && previousResults.length > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 max-w-2xl mx-auto">
              <span className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-primary" /> Lịch sử ({previousResults.length} lần làm):
              </span>
              {previousResults.map((att, attIdx) => {
                const isSelected = selectedAttemptIdx === attIdx;
                const dateStr = att.created_at ? new Date(att.created_at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : '';
                return (
                  <button
                    key={att.id || attIdx}
                    onClick={() => loadAttemptIntoReview(att, attIdx)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-primary text-white border-primary shadow-xs'
                        : 'bg-background/80 hover:bg-muted text-muted-foreground border-border'
                    }`}
                  >
                    Lần {previousResults.length - attIdx} ({att.score ?? 0}đ{dateStr ? ` - ${dateStr}` : ''})
                  </button>
                );
              })}
            </div>
          )}

          {/* Khối Điểm số & Chỉ số */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 max-w-3xl mx-auto">
            <div className="p-4 bg-background/80 dark:bg-muted/30 border border-border rounded-2xl flex flex-col justify-center">
              <span className="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Điểm số</span>
              <div className="flex items-baseline justify-center gap-1 mt-1">
                <span className={`text-4xl font-black ${
                  isVsat
                    ? (result.score >= 120 ? 'text-emerald-600 dark:text-emerald-400' : result.score >= 75 ? 'text-blue-600 dark:text-blue-400' : 'text-rose-500')
                    : (result.score >= 8 ? 'text-emerald-600 dark:text-emerald-400' : result.score >= 5 ? 'text-blue-600 dark:text-blue-400' : 'text-rose-500')
                }`}>
                  {result.score}
                </span>
                <span className="text-xs text-muted-foreground font-bold">/ {isVsat ? 150 : 10}</span>
              </div>
            </div>

            <div className="p-4 bg-background/80 dark:bg-muted/30 border border-border rounded-2xl flex flex-col justify-center">
              <span className="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Số câu đúng</span>
              <div className="text-2xl font-black text-foreground mt-1">
                {result.correctCount} <span className="text-xs font-bold text-muted-foreground">/ {result.totalCount}</span>
              </div>
            </div>

            <div className="p-4 bg-background/80 dark:bg-muted/30 border border-border rounded-2xl flex flex-col justify-center">
              <span className="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Tỷ lệ chính xác</span>
              <div className="text-2xl font-black text-primary mt-1">
                {result.totalCount > 0 ? Math.round((result.correctCount / result.totalCount) * 100) : 0}%
              </div>
            </div>

            <div className="p-4 bg-background/80 dark:bg-muted/30 border border-border rounded-2xl flex flex-col justify-center">
              <span className="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Thời gian</span>
              <div className="text-lg font-black text-foreground mt-1">
                {Math.floor(result.timeSpent / 60)}p {result.timeSpent % 60}s
              </div>
            </div>
          </div>

          {/* Nút điều hướng */}
          <div className="flex flex-wrap gap-3 justify-center pt-2">
            <button
              onClick={() => router.push(isTeacherPreview ? '/dashboard/teacher/exams' : '/dashboard/student/exams')}
              className="btn-primary text-xs py-2.5 px-6 shadow-md font-bold"
            >
              {isTeacherPreview ? 'Quay lại Quản lý Đề Thi' : 'Về Danh Sách Đề Thi'}
            </button>
            <button
              onClick={() => {
                const freshExpiresAt = Date.now() + totalDurationSeconds * 1000;
                setAnswers({});
                setFlaggedQuestions({});
                timeLeftRef.current = totalDurationSeconds;
                setTimerExpiresAt(freshExpiresAt);
                setTimerInitialSeconds(totalDurationSeconds);
                setPendingAutoSubmit(false);
                setDraftRestoredNotice(null);
                if (!isTeacherPreview) {
                  try {
                    localStorage.setItem(draftStorageKey, JSON.stringify({
                      answers: {},
                      flaggedQuestions: {},
                      currentQuestionIndex: 0,
                      startedAt: Date.now(),
                      expiresAt: freshExpiresAt,
                      pendingAutoSubmit: false,
                      updatedAt: Date.now()
                    }));
                  } catch (e) {}
                }
                setIsSubmitted(false);
                setResult(null);
                setCurrentQuestionIndex(0);
                setIsReviewingHistory(false);
              }}
              className="btn-secondary text-xs py-2.5 px-6 flex items-center gap-1.5 font-bold"
            >
              <RotateCcw className="h-4 w-4" /> Làm Lại Bài Này
            </button>
          </div>
        </div>

        {/* KHU VỰC ĐỐI CHIẾU ĐÁP ÁN & LỜI GIẢI CHI TIẾT */}
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
            <div>
              <h3 className="font-extrabold text-base uppercase tracking-wider flex items-center gap-2 text-foreground m-0">
                <ClipboardList className="h-5 w-5 text-primary" /> Hướng Dẫn Giải & Đối Chiếu Đáp Án
              </h3>
              <p className="text-xs text-muted-foreground m-0 mt-0.5 font-medium">
                Xem lại từng câu, phân tích lỗi sai và đối chiếu đáp án chuẩn.
              </p>
            </div>

            {/* Bộ lọc xem lại */}
            <div className="flex items-center gap-1.5 bg-muted/40 p-1 rounded-xl border border-border text-xs font-bold self-start sm:self-auto">
              <button
                onClick={() => setReviewFilter('all')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${reviewFilter === 'all' ? 'bg-primary text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
              >
                Tất cả ({questions.length})
              </button>
              <button
                onClick={() => setReviewFilter('wrong')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${reviewFilter === 'wrong' ? 'bg-rose-500 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
              >
                Câu Sai
              </button>
              <button
                onClick={() => setReviewFilter('correct')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${reviewFilter === 'correct' ? 'bg-emerald-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
              >
                Câu Đúng
              </button>
            </div>
          </div>

          {/* Danh sách câu hỏi đối chiếu */}
          <div className="space-y-5">
            {filteredReviewQuestions.map((q, qIndex) => {
              const qType = getQuestionType(q);
              const userAns = answers[q.id];
              const opts = parseOptions(q.options, qType);
              const isExplanationOpen = Boolean(expandedExplanations[q.id]);
              const qPoints = q.points !== undefined && q.points !== null && !isNaN(Number(q.points)) && Number(q.points) > 0
                ? Number(q.points)
                : (isVsat ? 6 : (qType === 'tf' || qType === 'matching' ? 1.0 : qType === 'saq' ? 0.5 : 0.25));

              let earnedForQ = 0;
              if (userAns !== undefined && userAns !== null) {
                if (qType === 'mcq') {
                  const correctOpt = q.correct_answer 
                    ? String(q.correct_answer).toUpperCase().trim() 
                    : (q.correct_option_index !== undefined ? ['A', 'B', 'C', 'D'][q.correct_option_index] : 'A');
                  if (String(userAns).toUpperCase().trim() === correctOpt) earnedForQ = qPoints;
                } else if (qType === 'tf') {
                  let correctTarget: Record<string, boolean> = {};
                  if (typeof q.correct_answer === 'object' && q.correct_answer !== null) correctTarget = q.correct_answer;
                  else if (typeof q.correct_answer === 'string') {
                    try { correctTarget = JSON.parse(q.correct_answer); } catch (e) {}
                  }
                  const subKeys = opts.length > 0 ? opts.map(o => o.id.toLowerCase()) : ['a', 'b', 'c', 'd'];
                  let match = 0;
                  subKeys.forEach(k => {
                    if (userAns[k] === correctTarget[k]) match++;
                  });
                  if (match === 4) earnedForQ = qPoints * 1.0;
                  else if (match === 3) earnedForQ = qPoints * 0.5;
                  else if (match === 2) earnedForQ = qPoints * 0.25;
                  else if (match === 1) earnedForQ = qPoints * 0.1;
                } else if (qType === 'matching') {
                  const mOpts = parseMatchingOptions(q.options);
                  const correctTarget = parseMatchingAnswer(q.correct_answer);
                  const totalPairs = mOpts.left.length || Object.keys(correctTarget).length;
                  if (totalPairs > 0) {
                    let matchedPairs = 0;
                    mOpts.left.forEach(item => {
                      if (String(userAns[item.id] || '').toUpperCase().trim() === (correctTarget[item.id] || '')) {
                        matchedPairs++;
                      }
                    });
                    earnedForQ = qPoints * (matchedPairs / totalPairs);
                  }
                } else if (qType === 'saq') {
                  const cleanUser = String(userAns).trim().replace(/,/g, '.').toLowerCase();
                  const cleanCorrect = String(q.correct_answer || '').trim().replace(/,/g, '.').toLowerCase();
                  if (cleanUser === cleanCorrect) earnedForQ = qPoints;
                }
              }
              earnedForQ = Math.round(earnedForQ * 100) / 100;

              return (
                <div 
                  key={q.id || qIndex}
                  className="rounded-2xl border border-border p-5 sm:p-6 bg-card space-y-4 shadow-xs relative overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-xs text-primary bg-primary/10 px-2.5 py-0.5 rounded-lg border border-primary/20">
                        Câu {q.order_index || qIndex + 1}
                      </span>
                      <span className="text-[10px] font-bold text-muted-foreground uppercase bg-muted/40 px-2 py-0.5 rounded border border-border">
                        {qType === 'mcq' ? 'Trắc nghiệm 4 lựa chọn' : qType === 'tf' ? 'Đúng / Sai' : qType === 'matching' ? 'Ghép cặp 2 cột' : 'Trả lời ngắn'}
                      </span>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded border ${
                        earnedForQ === qPoints && qPoints > 0
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                          : earnedForQ > 0
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-600'
                      }`}>
                        +{earnedForQ} / {qPoints} đ
                      </span>
                    </div>

                    <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                      {q.level || 'Thông hiểu'}
                    </span>
                  </div>

                  <div className="text-sm font-semibold text-foreground leading-relaxed">
                    <MathRenderer content={q.content} />
                  </div>

                  {/* Hiển thị MCQ */}
                  {qType === 'mcq' && (
                    <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
                      {opts.map((opt, optIdx) => {
                        const optKey = ['A', 'B', 'C', 'D'][optIdx] || opt.id.toUpperCase();
                        const isStudentChoice = String(userAns || '').toUpperCase() === optKey;
                        const correctOptKey = q.correct_answer 
                          ? String(q.correct_answer).toUpperCase().trim() 
                          : (q.correct_option_index !== undefined ? ['A', 'B', 'C', 'D'][q.correct_option_index] : 'A');
                        const isCorrectOption = correctOptKey === optKey;

                        let style = 'bg-background border-border text-muted-foreground';
                        if (isCorrectOption) {
                          style = 'bg-emerald-500/10 border-emerald-500/50 text-emerald-700 dark:text-emerald-300 font-bold';
                        } else if (isStudentChoice && !isCorrectOption) {
                          style = 'bg-rose-500/10 border-rose-500/50 text-rose-700 dark:text-rose-300 font-bold';
                        }

                        return (
                          <div 
                            key={opt.id || optIdx}
                            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${style}`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                                isCorrectOption ? 'bg-emerald-600 text-white' : isStudentChoice ? 'bg-rose-500 text-white' : 'bg-muted text-foreground'
                              }`}>
                                {optKey}
                              </span>
                              <div className="min-w-0 break-words">
                                <MathRenderer content={opt.text} />
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isStudentChoice && (
                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-foreground/10 text-foreground">
                                  Bạn chọn
                                </span>
                              )}
                              {isCorrectOption && (
                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-emerald-600 text-white flex items-center gap-0.5">
                                  <Check className="h-3 w-3" /> Đúng
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Hiển thị Đúng / Sai (Đã được làm sạch hoàn toàn) */}
                  {qType === 'tf' && (
                    <div className="space-y-2 pt-1">
                      {opts.map((opt, optIdx) => {
                        const subKey = ['a', 'b', 'c', 'd'][optIdx] || opt.id.toLowerCase();
                        let targetCorrect: any = {};
                        if (typeof q.correct_answer === 'object' && q.correct_answer !== null) targetCorrect = q.correct_answer;
                        else if (typeof q.correct_answer === 'string') {
                          try { targetCorrect = JSON.parse(q.correct_answer); } catch (e) {}
                        }
                        const isTrue = targetCorrect[subKey] === true;
                        const userVal = userAns ? userAns[subKey] : undefined;
                        const isMatch = userVal === isTrue;

                        return (
                          <div 
                            key={opt.id || optIdx} 
                            className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                              isMatch ? 'bg-emerald-500/[0.04] border-emerald-500/30' : 'bg-rose-500/[0.04] border-rose-500/30'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="font-extrabold text-primary uppercase shrink-0">{subKey})</span>
                              <div className="min-w-0 break-words">
                                <MathRenderer content={opt.text} />
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 text-[11px] font-bold self-end sm:self-center">
                              <span>Bạn chọn: <strong className={userVal === isTrue ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                                {userVal === true ? 'ĐÚNG' : userVal === false ? 'SAI' : 'Chưa làm'}
                              </strong></span>
                              <span>&bull;</span>
                              <span>Đáp án: <strong className="text-emerald-600 dark:text-emerald-400">{isTrue ? 'ĐÚNG' : 'SAI'}</strong></span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Hiển thị Ghép cặp (Matching) */}
                  {qType === 'matching' && (() => {
                    const mOpts = parseMatchingOptions(q.options);
                    const correctTarget = parseMatchingAnswer(q.correct_answer);
                    const rowCount = Math.max(mOpts.left.length, mOpts.right.length);
                    const avgLeft = mOpts.left.reduce((s, it) => s + (it.text || '').length, 0) / Math.max(1, mOpts.left.length);
                    const avgRight = mOpts.right.reduce((s, it) => s + (it.text || '').length, 0) / Math.max(1, mOpts.right.length);
                    const leftColClass =
                      avgLeft > avgRight * 1.4
                        ? 'md:col-span-8 lg:col-span-9'
                        : avgRight > avgLeft * 1.4
                          ? 'md:col-span-4 lg:col-span-3'
                          : 'md:col-span-6';
                    const rightColClass =
                      avgLeft > avgRight * 1.4
                        ? 'md:col-span-4 lg:col-span-3'
                        : avgRight > avgLeft * 1.4
                          ? 'md:col-span-8 lg:col-span-9'
                          : 'md:col-span-6';
                    return (
                      <div className="space-y-3 pt-1">
                        <div className="rounded-xl border border-border overflow-hidden divide-y divide-border/60 text-xs">
                          {Array.from({ length: rowCount }).map((_, rowIdx) => {
                            const leftItem = mOpts.left[rowIdx];
                            const rightItem = mOpts.right[rowIdx];
                            return (
                              <div
                                key={rowIdx}
                                className={`grid grid-cols-1 md:grid-cols-12 items-center ${rowIdx % 2 === 0 ? 'bg-muted/35' : 'bg-background'}`}
                              >
                                <div className={`${leftColClass} px-3.5 py-2.5 flex items-start gap-2.5`}>
                                  {leftItem ? (
                                    <>
                                      <span className="font-black text-foreground shrink-0 w-5">{leftItem.id}.</span>
                                      <div className="min-w-0 flex-1"><MathRenderer content={leftItem.text} /></div>
                                    </>
                                  ) : (
                                    <span className="hidden md:block">&nbsp;</span>
                                  )}
                                </div>
                                <div className={`${rightColClass} px-3.5 py-2.5 flex items-start gap-2 border-t border-border/40 md:border-t-0 md:border-l md:border-border/40`}>
                                  {rightItem ? (
                                    <>
                                      <span className="font-black text-foreground shrink-0 w-5">{rightItem.id}.</span>
                                      <div className="min-w-0 flex-1"><MathRenderer content={rightItem.text} /></div>
                                    </>
                                  ) : null}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {mOpts.left.map(item => {
                            const uVal = userAns && typeof userAns === 'object' ? String(userAns[item.id] || '').toUpperCase().trim() : '';
                            const cVal = correctTarget[item.id] || '';
                            const isPairMatch = Boolean(uVal) && uVal === cVal;
                            return (
                              <div
                                key={item.id}
                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                                  isPairMatch ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-rose-500/10 border-rose-500/40'
                                }`}
                              >
                                <span className="font-black text-foreground">Ý {item.id}:</span>
                                <div className="flex items-center gap-2 font-bold">
                                  <span>Bạn chọn: <strong className={isPairMatch ? 'text-emerald-600' : 'text-rose-600'}>{uVal || 'Chưa chọn'}</strong></span>
                                  <span>&bull;</span>
                                  <span>Đáp án: <strong className="text-emerald-600">{cVal || '—'}</strong></span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Hiển thị SAQ */}
                  {qType === 'saq' && (
                    <div className="p-4 bg-muted/20 border border-border rounded-xl space-y-1.5 text-xs">
                      <p className="text-muted-foreground font-semibold m-0">
                        Câu trả lời của bạn: <strong className={String(userAns || '').trim().replace(/,/g, '.').toLowerCase() === String(q.correct_answer || '').trim().replace(/,/g, '.').toLowerCase() ? 'text-emerald-600 text-sm' : 'text-rose-600 text-sm'}>
                          {userAns || '(Bỏ trống)'}
                        </strong>
                      </p>
                      <p className="font-bold text-emerald-600 dark:text-emerald-400 m-0">
                        Đáp án chuẩn: {String(q.correct_answer || '').replace(/^([+-]?\d+)\.(\d+)$/, '$1,$2')}
                      </p>
                    </div>
                  )}

                  {/* Lời giải chi tiết */}
                  {q.explanation && (
                    <div className="pt-3 border-t border-border/50">
                      <button
                        onClick={() => setExpandedExplanations(prev => ({ ...prev, [q.id]: !prev[q.id] }))}
                        className="text-xs font-bold text-primary flex items-center gap-1.5 hover:underline"
                      >
                        <BookOpen className="h-4 w-4" />
                        <span>{isExplanationOpen ? 'Thu gọn lời giải chi tiết' : 'Xem hướng dẫn giải chi tiết'}</span>
                      </button>

                      {isExplanationOpen && (
                        <div className="mt-3 p-4 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 text-xs sm:text-sm font-medium leading-relaxed animate-fade-in">
                          <MathRenderer content={q.explanation} />
                        </div>
                      )}
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        </div>

      </div>
    );
  }

  // =========================================================================
  // GIAO DIỆN 2: PHÒNG THI CHUẨN HIỆN ĐẠI (DUAL MODE: FOCUS / LIST)
  // =========================================================================
  const activeQuestion = questions[currentQuestionIndex] || questions[0];
  const activeQuestionType = activeQuestion ? getQuestionType(activeQuestion) : 'mcq';

  return (
    <div className="w-full min-h-screen flex flex-col bg-[#f8fafc] dark:bg-background text-foreground select-none">
      
      {/* =====================================================================
          1. HEADER PHÒNG THI HIỆN ĐẠI (STICKY TOP BAR - KHÔNG BLUR ĐỂ TRÁNH LAG IPAD/MOBILE)
          ===================================================================== */}
      <header className="sticky top-0 z-40 bg-white dark:bg-card border-b border-border shadow-xs px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        
        {/* Cột trái: Thoát & Tiêu đề đề thi */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => {
              if (isTeacherPreview) {
                router.push('/dashboard/teacher/exams');
                return;
              }
              if (confirm('Bạn muốn tạm rời khỏi phòng thi? Bài làm và thời gian còn lại đã được lưu tạm trên thiết bị để bạn vào làm tiếp.')) {
                router.push('/dashboard/student/exams');
              }
            }}
            className="p-2 rounded-xl border border-border hover:bg-muted bg-background text-muted-foreground hover:text-foreground transition-colors shrink-0 touch-manipulation"
            title={isTeacherPreview ? 'Quay lại Quản lý Đề Thi' : 'Thoát phòng thi'}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            <h1 className="font-extrabold text-xs sm:text-sm text-foreground truncate leading-snug m-0" title={exam.title}>
              {exam.title}
            </h1>
            <p className="text-[10px] sm:text-[11px] text-muted-foreground font-semibold flex items-center gap-1.5 m-0 mt-0.5">
              <span>Môn: {exam.subjects?.name || 'Toán học'}</span>
              <span>&bull;</span>
              <span>{questions.length} câu hỏi</span>
            </p>
          </div>
        </div>

        {/* Cột giữa: Đồng hồ đếm ngược nổi bật (Cô lập state để không re-render đề thi) */}
        <div className="flex items-center gap-2 shrink-0">
          <ExamTimer
            initialSeconds={timerInitialSeconds}
            expiresAt={timerExpiresAt}
            isSubmitted={isSubmitted}
            onTimeUp={handleAutoSubmit}
            onTick={handleTick}
          />
          {!isTeacherPreview && (
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border ${
                isOnline
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300 animate-pulse'
              }`}
              title={isOnline ? 'Đang tự động lưu bài làm trên thiết bị' : 'Đang mất kết nối mạng - Bài làm được lưu tạm trên thiết bị'}
            >
              <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {isOnline ? 'Đã lưu nháp' : 'Mất mạng (đang lưu tạm)'}
            </span>
          )}
        </div>

        {/* Cột phải: Bộ điều khiển chế độ xem & Nút nộp bài */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          
          {/* Cỡ chữ A- / A+ */}
          <div className="hidden sm:flex items-center gap-1 bg-muted/40 p-1 rounded-xl border border-border">
            <button
              onClick={() => setFontSize(prev => prev === 'lg' ? 'base' : 'sm')}
              className={`p-1.5 rounded-lg hover:bg-background text-xs font-bold transition-colors ${fontSize === 'sm' ? 'text-primary' : 'text-muted-foreground'}`}
              title="Cỡ chữ nhỏ hơn"
            >
              A-
            </button>
            <button
              onClick={() => setFontSize(prev => prev === 'sm' ? 'base' : 'lg')}
              className={`p-1.5 rounded-lg hover:bg-background text-xs font-bold transition-colors ${fontSize === 'lg' ? 'text-primary' : 'text-muted-foreground'}`}
              title="Cỡ chữ lớn hơn"
            >
              A+
            </button>
          </div>

          {/* Bộ chọn 2 chế độ học: Luyện đề vs Có hướng dẫn */}
          <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-xl border border-border">
            <button
              type="button"
              onClick={() => setStudyMode('practice')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                studyMode === 'practice' ? 'bg-primary text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
              title="Chế độ 1: Luyện đề chuẩn"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Luyện đề</span>
            </button>
            <button
              type="button"
              onClick={() => setStudyMode('guided')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                studyMode === 'guided' ? 'bg-amber-500 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
              title="Chế độ 2: Luyện đề có hướng dẫn (Gợi ý & Công thức, không có đáp án)"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Có hướng dẫn</span>
            </button>
          </div>

          {/* Nút chuyển đổi Focus Mode vs List Mode */}
          <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-xl border border-border">
            <button
              onClick={() => setViewMode('focus')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'focus' ? 'bg-primary text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
              title="Chế độ làm từng câu (Tập trung)"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Từng câu</span>
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'list' ? 'bg-primary text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
              title="Chế độ cuộn toàn bộ đề thi"
            >
              <ListFilter className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Toàn bộ</span>
            </button>
          </div>

          {/* Nút nộp bài */}
          <button
            onClick={() => setShowConfirmModal(true)}
            disabled={submitting}
            className="btn-primary text-xs py-2 px-3.5 sm:px-4 shadow-md font-black flex items-center gap-1.5"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Nộp Bài</span>
          </button>
        </div>

      </header>

      {/* =====================================================================
          2. BODY KHU VỰC LÀM BÀI
          ===================================================================== */}
      <main className="flex-1 w-full max-w-[1550px] mx-auto px-3 sm:px-6 py-6 grid gap-6 lg:grid-cols-12 items-start">
        
        {/* CỘT CHÍNH (COL-SPAN-8 / 9): NỘI DUNG BÀI LÀM */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-6">

          {/* Thông báo khôi phục bài làm / mất kết nối mạng */}
          {!isTeacherPreview && (!isOnline || draftRestoredNotice) && (
            <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
              !isOnline
                ? 'bg-amber-500/15 border-amber-500/35 text-amber-900 dark:text-amber-200'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
            }`}>
              <span>
                {!isOnline
                  ? 'Bạn đang mất kết nối mạng. Đáp án vẫn được lưu tự động trên máy để làm tiếp và sẽ tự động nộp khi hết giờ nếu có mạng trở lại.'
                  : draftRestoredNotice}
              </span>
              {draftRestoredNotice && isOnline && (
                <button
                  type="button"
                  onClick={() => setDraftRestoredNotice(null)}
                  className="px-2.5 py-1 rounded-lg bg-white/70 dark:bg-black/20 hover:bg-white text-[11px] font-extrabold shrink-0 cursor-pointer"
                >
                  Đóng
                </button>
              )}
            </div>
          )}

          {/* Banner Chế độ Giáo viên Làm Thử & Kiểm tra đề */}
          {isTeacherPreview && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-sky-500/10 border border-sky-500/30 rounded-2xl">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 border border-sky-500/25">
                  <Eye className="h-5 w-5" />
                </div>
                <div className="text-xs">
                  <p className="font-extrabold text-sky-900 dark:text-sky-200 m-0">
                    Chế độ Giáo viên Kiểm tra &amp; Làm thử như Học sinh
                  </p>
                  <p className="text-sky-800/90 dark:text-sky-300/90 m-0 mt-0.5 font-medium">
                    Bạn đang xem đúng giao diện học sinh làm bài, có thể chọn đáp án và bấm <strong>Nộp bài</strong> để kiểm tra chấm điểm &amp; lời giải (không lưu vào bảng điểm học sinh).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => router.push('/dashboard/teacher/exams')}
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shrink-0 transition-colors cursor-pointer"
              >
                Quay lại Quản lý đề
              </button>
            </div>
          )}

          {/* Banner thông báo khi đang ở Chế độ 2: Luyện đề có hướng dẫn */}
          {studyMode === 'guided' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-500/40 rounded-2xl">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/25">
                  <Lightbulb className="h-5 w-5" />
                </div>
                <div className="text-xs">
                  <p className="font-extrabold text-amber-900 dark:text-amber-200 m-0">
                    Chế độ 2: Luyện đề có hướng dẫn
                  </p>
                  <p className="text-amber-800/90 dark:text-amber-300/90 m-0 mt-0.5 font-medium">
                    Nhấn <strong>&ldquo;Gợi ý &amp; Công thức&rdquo;</strong> ở từng câu hỏi để xem phương pháp giải và công thức trọng tâm (không hiển thị đáp án).
                  </p>
                </div>
              </div>
            </div>
          )}
          
          {/* Thông báo bài đã từng nộp & nút xem lại lịch sử */}
          {previousResults && previousResults.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 rounded-2xl">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <History className="h-5 w-5" />
                </div>
                <div className="text-xs">
                  <p className="font-bold text-foreground m-0">
                    Bạn đã từng làm bài thi này ({previousResults.length} lần nộp bài)
                  </p>
                  <p className="text-muted-foreground m-0 mt-0.5">
                    Lần làm gần nhất: <strong className="text-primary">{previousResults[0].score ?? 0}/{isVsat ? 150 : 10} điểm</strong> ({new Date(previousResults[0].created_at).toLocaleDateString('vi-VN')})
                  </p>
                </div>
              </div>
              <button
                onClick={() => loadAttemptIntoReview(previousResults[0], 0)}
                className="btn-secondary text-xs py-2 px-4 flex items-center justify-center gap-1.5 font-bold border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 shrink-0 cursor-pointer"
              >
                <ClipboardList className="h-4 w-4" /> Xem lại bài đã làm
              </button>
            </div>
          )}

          {/* Thanh chỉ báo tiến trình nhanh */}
          <div className="flex items-center justify-between bg-card border border-border rounded-2xl p-4 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                <CheckSquare className="h-5 w-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-foreground block">
                  Đã hoàn thành: <strong className="text-primary">{answeredQuestionsCount}/{questions.length}</strong> câu
                </span>
                <span className="text-[11px] text-muted-foreground font-semibold">
                  {progressPercent}% khối lượng bài thi
                </span>
              </div>
            </div>

            <div className="w-32 sm:w-48 bg-muted rounded-full h-2 overflow-hidden">
              <div 
                className="bg-primary h-full rounded-full transition-all duration-500" 
                style={{ width: `${progressPercent}%` }} 
              />
            </div>
          </div>

          {/* CHẾ ĐỘ 1: FOCUS MODE (LÀM TỪNG CÂU HỎI TRỌNG TÂM) */}
          {viewMode === 'focus' && activeQuestion && (
            <div className="space-y-6 animate-fade-in">
              <QuestionCard
                q={activeQuestion}
                qIndex={currentQuestionIndex}
                userAns={answers[activeQuestion.id]}
                isFlagged={Boolean(flaggedQuestions[activeQuestion.id])}
                fontSizeClass={fontSizeClass}
                isVsat={isVsat}
                isGuidedMode={studyMode === 'guided'}
                isHintOpen={Boolean(openHints[activeQuestion.id])}
                subjectName={exam.subjects?.name}
                onSelectMcq={handleSelectMcq}
                onSelectTf={handleSelectTf}
                onSelectMatching={handleSelectMatching}
                onUpdateSaq={handleUpdateSaq}
                onToggleFlag={toggleFlag}
                onClearAnswer={handleClearAnswer}
                onToggleHint={toggleHint}
              />

              {/* Thanh điều hướng câu trước / câu sau */}
              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => jumpToQuestion(Math.max(0, currentQuestionIndex - 1))}
                  disabled={currentQuestionIndex === 0}
                  className="btn-secondary text-xs sm:text-sm py-2.5 px-4 sm:px-6 font-bold flex items-center gap-2 disabled:opacity-40 touch-manipulation"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Câu Trước</span>
                </button>

                <div className="text-xs font-black text-muted-foreground">
                  Câu <span className="text-foreground">{currentQuestionIndex + 1}</span> / {questions.length}
                </div>

                <button
                  type="button"
                  onClick={() => jumpToQuestion(Math.min(questions.length - 1, currentQuestionIndex + 1))}
                  disabled={currentQuestionIndex === questions.length - 1}
                  className="btn-primary text-xs sm:text-sm py-2.5 px-4 sm:px-6 font-bold flex items-center gap-2 disabled:opacity-40 touch-manipulation"
                >
                  <span>Câu Tiếp Theo</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* CHẾ ĐỘ 2: LIST MODE (DANH SÁCH CUỘN TOÀN BỘ ĐỀ THEO PHẦN CHUẨN) */}
          {viewMode === 'list' && (
            <div className="space-y-8 animate-fade-in">
              {(isVsat
                ? [
                    {
                      key: 'part1',
                      label: 'PHẦN I. CÂU HỎI ĐÚNG – SAI',
                      desc: part1Questions.length > 0
                        ? `Từ câu hỏi 01 đến ${String(part1Questions.length).padStart(2, '0')}, thí sinh hãy cho biết các phát biểu sau đúng hay sai. Tích vào ô tương ứng.`
                        : 'Thí sinh hãy cho biết các phát biểu sau đúng hay sai. Tích vào ô tương ứng.',
                      items: part1Questions,
                      offset: 0,
                      bannerClass: 'bg-sky-500/15 border-sky-400/40',
                      tagClass: 'text-sky-700 dark:text-sky-300'
                    },
                    {
                      key: 'part2',
                      label: 'PHẦN II. CÂU HỎI TRẮC NGHIỆM 4 LỰA CHỌN',
                      desc: part2Questions.length > 0
                        ? `Từ câu hỏi ${part1Questions.length + 1} đến ${part1Questions.length + part2Questions.length}, thí sinh chọn phương án đúng trong 4 phương án A, B, C, D đã cho.`
                        : 'Thí sinh chọn phương án đúng trong 4 phương án A, B, C, D đã cho.',
                      items: part2Questions,
                      offset: part1Questions.length,
                      bannerClass: 'bg-sky-500/15 border-sky-400/40',
                      tagClass: 'text-sky-700 dark:text-sky-300'
                    },
                    {
                      key: 'part3',
                      label: 'PHẦN III. CÂU HỎI GHÉP CẶP',
                      desc: part3Questions.length > 0
                        ? `Từ câu hỏi ${part1Questions.length + part2Questions.length + 1} đến ${part1Questions.length + part2Questions.length + part3Questions.length}, thí sinh ghép mỗi nội dung ở cột bên trái với một nội dung ở cột bên phải thành nội dung đúng.`
                        : 'Thí sinh ghép mỗi nội dung ở cột bên trái với một nội dung ở cột bên phải thành nội dung đúng.',
                      items: part3Questions,
                      offset: part1Questions.length + part2Questions.length,
                      bannerClass: 'bg-sky-500/15 border-sky-400/40',
                      tagClass: 'text-sky-700 dark:text-sky-300'
                    },
                    {
                      key: 'part4',
                      label: 'PHẦN IV. CÂU HỎI MỞ TRẢ LỜI NGẮN',
                      desc: part4Questions.length > 0
                        ? `Từ câu hỏi ${part1Questions.length + part2Questions.length + part3Questions.length + 1} đến ${part1Questions.length + part2Questions.length + part3Questions.length + part4Questions.length}, thí sinh điền đáp án tương ứng với câu hỏi.`
                        : 'Thí sinh điền đáp án tương ứng với câu hỏi vào ô trả lời.',
                      items: part4Questions,
                      offset: part1Questions.length + part2Questions.length + part3Questions.length,
                      bannerClass: 'bg-sky-500/15 border-sky-400/40',
                      tagClass: 'text-sky-700 dark:text-sky-300'
                    }
                  ]
                : [
                    {
                      key: 'part1',
                      label: 'PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN',
                      desc: 'Mỗi câu chỉ chọn một phương án duy nhất.',
                      items: part1Questions,
                      offset: 0,
                      bannerClass: 'bg-primary/10 border-primary/20',
                      tagClass: 'text-primary'
                    },
                    {
                      key: 'part2',
                      label: 'PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG / SAI',
                      desc: 'Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
                      items: part2Questions,
                      offset: part1Questions.length,
                      bannerClass: 'bg-emerald-500/10 border-emerald-500/20',
                      tagClass: 'text-emerald-600 dark:text-emerald-400'
                    },
                    {
                      key: 'part3',
                      label: 'PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN',
                      desc: 'Thí sinh điền kết quả vào ô trống tương ứng.',
                      items: part3Questions,
                      offset: part1Questions.length + part2Questions.length,
                      bannerClass: 'bg-purple-500/10 border-purple-500/20',
                      tagClass: 'text-purple-600 dark:text-purple-400'
                    },
                    {
                      key: 'part4',
                      label: 'PHẦN IV. CÂU HỎI GHÉP CẶP',
                      desc: 'Ghép mỗi nội dung ở cột bên trái với phương án tương ứng ở cột bên phải.',
                      items: part4Questions,
                      offset: part1Questions.length + part2Questions.length + part3Questions.length,
                      bannerClass: 'bg-sky-500/10 border-sky-500/20',
                      tagClass: 'text-sky-600 dark:text-sky-400'
                    }
                  ]
              ).map(part => {
                if (part.items.length === 0) return null;
                return (
                  <div key={part.key} className="space-y-4">
                    <div className={`p-4 rounded-2xl border space-y-1 ${part.bannerClass}`}>
                      <h2 className={`text-sm sm:text-base font-black font-heading m-0 ${part.tagClass}`}>
                        {part.label}
                      </h2>
                      <p className="text-xs text-muted-foreground font-medium m-0">{part.desc}</p>
                    </div>
                    <div className="space-y-4">
                      {part.items.map((q, idx) => (
                        <QuestionCard
                          key={q.id}
                          q={q}
                          qIndex={part.offset + idx}
                          userAns={answers[q.id]}
                          isFlagged={Boolean(flaggedQuestions[q.id])}
                          fontSizeClass={fontSizeClass}
                          isVsat={isVsat}
                          isGuidedMode={studyMode === 'guided'}
                          isHintOpen={Boolean(openHints[q.id])}
                          subjectName={exam.subjects?.name}
                          onSelectMcq={handleSelectMcq}
                          onSelectTf={handleSelectTf}
                          onSelectMatching={handleSelectMatching}
                          onUpdateSaq={handleUpdateSaq}
                          onToggleFlag={toggleFlag}
                          onClearAnswer={handleClearAnswer}
                          onToggleHint={toggleHint}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>

        {/* CỘT PHẢI (COL-SPAN-4 / 3): PHIẾU TRẢ LỜI TRƯỢT THÔNG MINH (DESKTOP) */}
        <aside className="hidden lg:flex lg:col-span-4 xl:col-span-3 sticky top-[72px] self-start max-h-[calc(100vh-5.5rem)] flex-col space-y-3 z-30">
          
          <div className="flat-card p-4 sm:p-5 space-y-3.5 shadow-md bg-card border-border flex flex-col flex-1 overflow-hidden rounded-2xl">
            
            <div className="flex items-center justify-between border-b border-border pb-2.5 shrink-0">
              <h3 className="font-black text-xs uppercase tracking-wider text-foreground flex items-center gap-1.5 m-0">
                <CheckSquare className="h-4 w-4 text-primary" /> Phiếu Trả Lời
              </h3>
              <span className="text-xs font-bold text-primary font-mono">
                {answeredQuestionsCount} / {questions.length}
              </span>
            </div>

            {/* Bộ lọc trạng thái câu */}
            <div className="grid grid-cols-4 gap-1 text-[11px] font-bold text-center shrink-0">
              <button
                onClick={() => setGridFilter('all')}
                className={`py-1.5 rounded-xl transition-all ${gridFilter === 'all' ? 'bg-primary text-white shadow-xs' : 'bg-muted/40 text-muted-foreground hover:bg-muted'}`}
              >
                Tất cả
              </button>
              <button
                onClick={() => setGridFilter('done')}
                className={`py-1.5 rounded-xl transition-all ${gridFilter === 'done' ? 'bg-blue-600 text-white shadow-xs' : 'bg-muted/40 text-muted-foreground hover:bg-muted'}`}
              >
                Đã làm
              </button>
              <button
                onClick={() => setGridFilter('undone')}
                className={`py-1.5 rounded-xl transition-all ${gridFilter === 'undone' ? 'bg-rose-500 text-white shadow-xs' : 'bg-muted/40 text-muted-foreground hover:bg-muted'}`}
              >
                Chưa làm
              </button>
              <button
                onClick={() => setGridFilter('flagged')}
                className={`py-1.5 rounded-xl transition-all ${gridFilter === 'flagged' ? 'bg-amber-500 text-white shadow-xs' : 'bg-muted/40 text-muted-foreground hover:bg-muted'}`}
              >
                Gắn cờ
              </button>
            </div>

            {/* Lưới các câu hỏi phân nhóm theo từng Phần */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-3 min-h-0">
              <div className="space-y-3.5 p-1">
                {(isVsat
                  ? [
                      { title: 'Phần I: Đúng – Sai', items: part1Questions },
                      { title: 'Phần II: 4 Lựa chọn', items: part2Questions },
                      { title: 'Phần III: Ghép cặp', items: part3Questions },
                      { title: 'Phần IV: Trả lời ngắn', items: part4Questions }
                    ]
                  : [
                      { title: 'Phần I: Trắc nghiệm', items: part1Questions },
                      { title: 'Phần II: Đúng – Sai', items: part2Questions },
                      { title: 'Phần III: Trả lời ngắn', items: part3Questions },
                      { title: 'Phần IV: Ghép cặp', items: part4Questions }
                    ]
                ).map(group => {
                  const visibleItems = group.items.filter(q => {
                    const isDone = isQuestionAnswered(q);
                    const isFlagged = Boolean(flaggedQuestions[q.id]);
                    if (gridFilter === 'done' && !isDone) return false;
                    if (gridFilter === 'undone' && isDone) return false;
                    if (gridFilter === 'flagged' && !isFlagged) return false;
                    return true;
                  });
                  if (visibleItems.length === 0) return null;

                  return (
                    <div key={group.title} className="space-y-1.5">
                      <span className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300 block px-0.5">
                        {group.title}
                      </span>
                      <div className="grid grid-cols-5 gap-2">
                        {visibleItems.map(q => {
                          const idx = questions.findIndex(item => item.id === q.id);
                          const isDone = isQuestionAnswered(q);
                          const isFlagged = Boolean(flaggedQuestions[q.id]);
                          const isCurrent = viewMode === 'focus' && currentQuestionIndex === idx;

                          let btnStyle = 'bg-background border border-border text-foreground hover:border-sky-500/60 hover:bg-muted/40';
                          if (isCurrent && isDone) {
                            btnStyle = 'bg-sky-600 text-white font-black border-2 border-sky-300 shadow-md scale-105 z-10';
                          } else if (isCurrent && !isDone) {
                            btnStyle = 'bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 font-black border-2 border-sky-600 shadow-md scale-105 z-10';
                          } else if (!isCurrent && isDone) {
                            btnStyle = 'bg-sky-600 text-white font-black border border-sky-600 shadow-xs hover:bg-sky-700';
                          }

                          return (
                            <button
                              key={q.id}
                              onClick={() => jumpToQuestion(idx)}
                              className={`h-9 rounded-xl font-bold text-xs relative flex items-center justify-center transition-all ${btnStyle}`}
                            >
                              <span>{q.order_index || idx + 1}</span>
                              {isFlagged && (
                                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-card shadow-xs" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chú giải & Nút Nộp Bài */}
            <div className="pt-3 border-t border-border space-y-3 shrink-0">
              <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold px-0.5">
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0" /> Đã làm</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full border-2 border-muted-foreground/40 bg-background shrink-0" /> Chưa làm</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" /> Gắn cờ</span>
              </div>

              <button
                onClick={() => setShowConfirmModal(true)}
                disabled={submitting}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2"
              >
                <Send className="h-4 w-4" />
                <span>NỘP BÀI THI</span>
              </button>
            </div>

          </div>

        </aside>

      </main>

      {/* =====================================================================
          3. THANH NỔI DƯỚI CÙNG CHO MOBILE (BOTTOM FLOATING BAR)
          ===================================================================== */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-card border-t border-border p-3 flex items-center justify-between gap-3 shadow-lg">
        <button
          onClick={() => setIsMobileDrawerOpen(true)}
          className="flex items-center gap-2 px-3 py-2 rounded-xl bg-muted/60 text-xs font-bold text-foreground touch-manipulation"
        >
          <Menu className="h-4 w-4" />
          <span>Phiếu câu ({answeredQuestionsCount}/{questions.length})</span>
        </button>

        <button
          onClick={() => setShowConfirmModal(true)}
          className="btn-primary text-xs py-2 px-5 font-black flex items-center gap-1.5 shadow-md touch-manipulation"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Nộp bài</span>
        </button>
      </div>

      {/* MOBILE BOTTOM SHEET DRAWER */}
      {isMobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/60 flex flex-col justify-end animate-fade-in">
          <div className="bg-card border-t border-border rounded-t-3xl p-5 max-h-[80vh] flex flex-col space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <h3 className="text-sm font-black text-foreground uppercase tracking-wider flex items-center gap-2 m-0">
                <CheckSquare className="h-4 w-4 text-primary" /> Phiếu Trả Lời ({answeredQuestionsCount}/{questions.length})
              </h3>
              <button
                onClick={() => setIsMobileDrawerOpen(false)}
                className="p-1 rounded-lg hover:bg-muted text-muted-foreground touch-manipulation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 space-y-3">
              {(isVsat
                ? [
                    { title: 'Phần I: Đúng – Sai', items: part1Questions },
                    { title: 'Phần II: 4 Lựa chọn', items: part2Questions },
                    { title: 'Phần III: Ghép cặp', items: part3Questions },
                    { title: 'Phần IV: Trả lời ngắn', items: part4Questions }
                  ]
                : [
                    { title: 'Phần I: Trắc nghiệm', items: part1Questions },
                    { title: 'Phần II: Đúng – Sai', items: part2Questions },
                    { title: 'Phần III: Trả lời ngắn', items: part3Questions },
                    { title: 'Phần IV: Ghép cặp', items: part4Questions }
                  ]
              ).map(group => {
                if (group.items.length === 0) return null;
                return (
                  <div key={group.title} className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300 block">
                      {group.title}
                    </span>
                    <div className="grid grid-cols-6 gap-2">
                      {group.items.map(q => {
                        const idx = questions.findIndex(item => item.id === q.id);
                        const isDone = isQuestionAnswered(q);
                        const isFlagged = Boolean(flaggedQuestions[q.id]);
                        const isCurrent = viewMode === 'focus' && currentQuestionIndex === idx;

                        let btnStyle = 'bg-background border border-border text-foreground';
                        if (isCurrent && isDone) {
                          btnStyle = 'bg-sky-600 text-white font-black border-2 border-sky-300 shadow-md';
                        } else if (isCurrent && !isDone) {
                          btnStyle = 'bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 font-black border-2 border-sky-600 shadow-md';
                        } else if (!isCurrent && isDone) {
                          btnStyle = 'bg-sky-600 text-white font-black border border-sky-600';
                        }

                        return (
                          <button
                            key={q.id}
                            onClick={() => jumpToQuestion(idx)}
                            className={`h-10 rounded-xl font-bold text-xs relative flex items-center justify-center transition-colors touch-manipulation ${btnStyle}`}
                          >
                            <span>{q.order_index || idx + 1}</span>
                            {isFlagged && (
                              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-card shadow-xs" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              onClick={() => setIsMobileDrawerOpen(false)}
              className="w-full py-2.5 rounded-xl bg-muted text-foreground font-bold text-xs touch-manipulation"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          4. MODAL XÁC NHẬN NỘP BÀI THÔNG MINH
          ===================================================================== */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-card border border-border rounded-3xl p-6 sm:p-8 max-w-lg w-full space-y-6 shadow-2xl relative">
            <div className="flex items-start gap-4">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                unansweredQuestions.length > 0 ? 'bg-amber-500/15 text-amber-600 border border-amber-500/25' : 'bg-primary/15 text-primary border border-primary/25'
              }`}>
                {unansweredQuestions.length > 0 ? <AlertTriangle className="h-6 w-6" /> : <CheckCircle2 className="h-6 w-6" />}
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-black text-foreground font-heading m-0">
                  Xác Nhận Nộp Bài Thi?
                </h3>
                <p className="text-xs text-muted-foreground font-medium m-0">
                  Sau khi nộp bài, hệ thống sẽ chấm điểm và hiển thị kết quả chi tiết ngay lập tức.
                </p>
              </div>
            </div>

            {/* Thống kê tiến độ */}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-2xl bg-muted/30 border border-border">
                <span className="text-[10px] font-bold text-muted-foreground block uppercase">Đã làm</span>
                <span className="text-lg font-black text-primary">{answeredQuestionsCount} câu</span>
              </div>
              <div className="p-3 rounded-2xl bg-muted/30 border border-border">
                <span className="text-[10px] font-bold text-muted-foreground block uppercase">Chưa làm</span>
                <span className={`text-lg font-black ${unansweredQuestions.length > 0 ? 'text-rose-500' : 'text-foreground'}`}>
                  {unansweredQuestions.length} câu
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-muted/30 border border-border">
                <span className="text-[10px] font-bold text-muted-foreground block uppercase">Gắn cờ</span>
                <span className="text-lg font-black text-amber-500">
                  {Object.values(flaggedQuestions).filter(Boolean).length} câu
                </span>
              </div>
            </div>

            {/* Cảnh báo câu chưa làm nếu có */}
            {unansweredQuestions.length > 0 && (
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 space-y-2">
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" /> Bạn còn {unansweredQuestions.length} câu chưa hoàn thành:
                </span>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                  {unansweredQuestions.map(q => {
                    const qIdx = questions.findIndex(item => item.id === q.id);
                    return (
                      <button
                        key={q.id}
                        onClick={() => {
                          setShowConfirmModal(false);
                          jumpToQuestion(qIdx);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-card border border-rose-500/30 text-rose-600 text-xs font-black hover:bg-rose-500 hover:text-white transition-colors"
                      >
                        Câu {q.order_index || qIdx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Nút thao tác */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="btn-secondary text-xs px-5 py-2.5 font-bold"
              >
                Làm Tiếp
              </button>
              <button
                type="button"
                onClick={() => submitTest(true)}
                disabled={submitting}
                className="btn-primary text-xs px-6 py-2.5 font-black flex items-center gap-2"
              >
                {submitting ? 'Đang Nộp Bài...' : 'Đồng Ý Nộp Bài'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
