import { parseAndRepairJson } from '@/lib/jsonRepair';

export type QuestionType = 'mcq' | 'tf' | 'saq' | 'matching';

export interface OptionItem {
  id: string;
  text: string;
}

export interface MatchingOptions {
  left: OptionItem[];
  right: OptionItem[];
}

/**
 * Kiểm tra đề thi có thuộc kỳ thi V-SAT (ĐH Cần Thơ) hay không.
 */
export function isVsatExam(exam?: { exam_type?: string; title?: string } | null): boolean {
  if (!exam) return false;
  if (exam.exam_type === 'vsat') return true;
  const title = (exam.title || '').toLowerCase();
  return title.includes('vsat') || title.includes('v-sat');
}

/**
 * Làm sạch và giải mã đệ quy các tầng JSON stringified lồng nhau cho nội dung phương án.
 */
export function cleanOptionText(raw: any): string {
  if (raw === null || raw === undefined) return '';
  let cur: any = raw;

  let objectDepth = 0;
  while (typeof cur === 'object' && cur !== null && objectDepth < 12) {
    if (cur.text !== undefined) cur = cur.text;
    else if (cur.content !== undefined) cur = cur.content;
    else if (cur.label !== undefined) cur = cur.label;
    else break;
    objectDepth++;
  }

  let stringDepth = 0;
  while (typeof cur === 'string' && stringDepth < 12) {
    const trimmed = cur.trim();
    if (
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      try {
        const parsed = JSON.parse(trimmed);
        if (typeof parsed === 'object' && parsed !== null) {
          cur = Array.isArray(parsed)
            ? (parsed.length > 0 ? parsed[0] : '')
            : (parsed.text ?? parsed.content ?? parsed.label ?? parsed);
          stringDepth++;
          continue;
        }
      } catch {
        try {
          const repaired = parseAndRepairJson(trimmed);
          if (typeof repaired === 'object' && repaired !== null) {
            cur = (repaired as any).text ?? (repaired as any).content ?? (repaired as any).label ?? repaired;
            stringDepth++;
            continue;
          }
        } catch {}
        break;
      }
    }
    break;
  }

  if (typeof cur === 'object' && cur !== null) {
    cur = (cur as any).text ?? (cur as any).content ?? (cur as any).label ?? '';
  }

  return typeof cur === 'string' ? cur : String(cur ?? '');
}

/**
 * Chuẩn hóa 1 phần tử phương án (tránh bọc JSON lồng nhau khi lưu/tải lại từ Postgres text[]).
 */
export function normalizeOptionItem(opt: any, fallbackId: string, lowercaseId = false): OptionItem {
  let obj: any = opt;
  if (typeof opt === 'string') {
    const trimmed = opt.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        obj = JSON.parse(trimmed);
      } catch {
        try {
          obj = parseAndRepairJson(trimmed);
        } catch {
          obj = opt;
        }
      }
    }
  }
  const rawId = obj && typeof obj === 'object' && obj.id ? String(obj.id) : fallbackId;
  return {
    id: lowercaseId ? rawId.toLowerCase() : rawId.toUpperCase(),
    text: cleanOptionText(obj),
  };
}

function unwrapItemObject(item: any): any {
  if (item && typeof item === 'object') return item;
  if (typeof item === 'string') {
    const trimmed = item.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        try {
          return parseAndRepairJson(trimmed);
        } catch {
          return item;
        }
      }
    }
  }
  return item;
}

/**
 * Kiểm tra dữ liệu options có phải dạng ghép nối (object { left, right } hoặc mảng có trường side) hay không.
 */
export function isMatchingOptionsData(rawOptions: any): boolean {
  if (!rawOptions) return false;
  let obj: any = rawOptions;
  if (typeof obj === 'string') {
    try {
      obj = parseAndRepairJson(obj);
    } catch {
      return false;
    }
  }
  if (Array.isArray(obj)) {
    const unwrapped = obj.map(unwrapItemObject);
    const hasSide = unwrapped.some((item: any) => item && typeof item === 'object' && (item.side === 'left' || item.side === 'right'));
    if (hasSide) return true;
    const hasNumericLeft = unwrapped.some((item: any) => item && typeof item === 'object' && /^\d+$/.test(String(item.id || '').trim()));
    const hasAlphaRight = unwrapped.some((item: any) => item && typeof item === 'object' && /^[A-Z]$/i.test(String(item.id || '').trim()));
    return hasNumericLeft && hasAlphaRight;
  }
  if (typeof obj === 'object' && obj !== null) {
    return (
      Array.isArray(obj.left) ||
      Array.isArray(obj.right) ||
      Array.isArray(obj.column_a) ||
      Array.isArray(obj.column_b) ||
      Array.isArray(obj.columnA) ||
      Array.isArray(obj.columnB) ||
      Array.isArray(obj.cot_trai) ||
      Array.isArray(obj.cot_phai)
    );
  }
  return false;
}

/**
 * Chuẩn hóa dữ liệu 2 cột (left: 1..N, right: A..Z) cho câu hỏi ghép nối (matching).
 * Hỗ trợ cả định dạng Object { left, right } và Array [{ side, id, text }] lưu trong DB.
 */
export function parseMatchingOptions(rawOptions: any): MatchingOptions {
  if (!rawOptions) return { left: [], right: [] };

  let obj: any = rawOptions;
  if (typeof obj === 'string') {
    try {
      obj = parseAndRepairJson(obj);
    } catch {
      return { left: [], right: [] };
    }
  }

  if (!obj || typeof obj !== 'object') {
    return { left: [], right: [] };
  }

  let rawLeft: any[] = [];
  let rawRight: any[] = [];

  if (Array.isArray(obj)) {
    const unwrapped = obj.map(unwrapItemObject);
    const hasSide = unwrapped.some((item: any) => item && typeof item === 'object' && (item.side === 'left' || item.side === 'right'));
    if (hasSide) {
      rawLeft = unwrapped.filter((item: any) => item && typeof item === 'object' && item.side === 'left');
      rawRight = unwrapped.filter((item: any) => item && typeof item === 'object' && item.side === 'right');
    } else {
      rawLeft = unwrapped.filter((item: any) => item && typeof item === 'object' && /^\d+$/.test(String(item.id || '').trim()));
      rawRight = unwrapped.filter((item: any) => item && typeof item === 'object' && /^[A-Z]$/i.test(String(item.id || '').trim()));
    }
  } else {
    rawLeft = Array.isArray(obj.left)
      ? obj.left
      : Array.isArray(obj.column_a)
        ? obj.column_a
        : Array.isArray(obj.columnA)
          ? obj.columnA
          : Array.isArray(obj.cot_trai)
            ? obj.cot_trai
            : Array.isArray(obj.items)
              ? obj.items
              : [];

    rawRight = Array.isArray(obj.right)
      ? obj.right
      : Array.isArray(obj.column_b)
        ? obj.column_b
        : Array.isArray(obj.columnB)
          ? obj.columnB
          : Array.isArray(obj.cot_phai)
            ? obj.cot_phai
            : Array.isArray(obj.choices)
              ? obj.choices
              : [];
  }

  const rightLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let left: OptionItem[] = rawLeft.map((item: any, idx: number) => {
    if (typeof item === 'object' && item !== null) {
      return {
        id: String(item.id ?? idx + 1).trim(),
        text: cleanOptionText(item.text ?? item.content ?? item.label ?? '')
      };
    }
    return {
      id: String(idx + 1),
      text: cleanOptionText(item)
    };
  });

  let right: OptionItem[] = rawRight.map((item: any, idx: number) => {
    if (typeof item === 'object' && item !== null) {
      return {
        id: String(item.id ?? rightLetters[idx] ?? String(idx + 1)).trim().toUpperCase(),
        text: cleanOptionText(item.text ?? item.content ?? item.label ?? '')
      };
    }
    return {
      id: rightLetters[idx] || String(idx + 1),
      text: cleanOptionText(item)
    };
  });

  // Nếu cột trái và cột phải bị đảo ngược (VD: cột trái có >4 giá trị ngắn và cột phải có 4 mệnh đề dài hơn)
  // thì tự động hoán đổi và đánh số lại 1..N (trái) và A..Z (phải) chuẩn V-SAT
  if (left.length > right.length && right.length > 0) {
    const avgLeftLen = left.reduce((s, it) => s + it.text.length, 0) / left.length;
    const avgRightLen = right.reduce((s, it) => s + it.text.length, 0) / right.length;
    if (avgRightLen >= avgLeftLen || left[0]?.id !== '1') {
      const origLeft = left;
      const origRight = right;
      left = origRight.map((it, idx) => ({ id: String(idx + 1), text: it.text }));
      right = origLeft.map((it, idx) => ({ id: rightLetters[idx] || String(idx + 1), text: it.text }));
    }
  }

  return { left, right };
}

/**
 * Chuyển đổi options ghép nối sang mảng JSON chuẩn để lưu an toàn vào cột JSONB của Postgres
 * (tránh lỗi "expected JSON array" nếu DB có ràng buộc options là JSON array).
 */
export function serializeMatchingOptionsToArray(
  rawOptions: any
): { side: 'left' | 'right'; id: string; text: string }[] {
  const { left, right } = parseMatchingOptions(rawOptions);
  return [
    ...left.map(item => ({ side: 'left' as const, id: item.id, text: item.text })),
    ...right.map(item => ({ side: 'right' as const, id: item.id, text: item.text }))
  ];
}

/**
 * Kiểm tra correct_answer có dạng ghép cặp { "1": "A", "2": "B", ... } hay không.
 */
export function isMatchingAnswerData(rawAnswer: any): boolean {
  const parsed = parseMatchingAnswer(rawAnswer);
  const entries = Object.entries(parsed);
  if (entries.length === 0) return false;
  return entries.every(([k, v]) => /^\d+$/.test(k) && /^[A-Z]$/.test(v));
}

/**
 * Chuẩn hóa đáp án ghép nối về dạng { "1": "A", "2": "B", ... }.
 */
export function parseMatchingAnswer(rawAnswer: any): Record<string, string> {
  if (!rawAnswer) return {};
  let obj: any = rawAnswer;

  if (typeof obj === 'string') {
    try {
      obj = parseAndRepairJson(obj);
    } catch {
      return {};
    }
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return {};
  }

  const normalized: Record<string, string> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (typeof v === 'boolean') return;
    const cleanKey = String(k).trim();
    const cleanVal = String(v ?? '').trim().toUpperCase();
    if (cleanKey && cleanVal && cleanVal !== 'TRUE' && cleanVal !== 'FALSE') {
      normalized[cleanKey] = cleanVal;
    }
  });
  return normalized;
}
