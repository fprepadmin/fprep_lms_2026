export interface ElectiveSubjectOption {
  id: string;
  name: string;
  group_type?: string;
}

export const CANONICAL_GDKTPL_NAME = 'Giáo dục kinh tế & phát luật';

export const FALLBACK_ELECTIVES: ElectiveSubjectOption[] = [
  { id: '__phys__', name: 'Vật lý', group_type: 'T' },
  { id: '__chem__', name: 'Hóa học', group_type: 'T' },
  { id: '__bio__', name: 'Sinh học', group_type: 'T' },
  { id: '__eng__', name: 'Tiếng Anh', group_type: 'ENG' },
  { id: '__hist__', name: 'Lịch sử', group_type: 'X' },
  { id: '__geo__', name: 'Địa lý', group_type: 'X' },
  { id: '__it__', name: 'Tin học', group_type: 'T' },
  { id: '__gdktpl__', name: CANONICAL_GDKTPL_NAME, group_type: 'X' },
];

export function isMathSubjectName(name: string): boolean {
  return (name || '').toLowerCase().includes('toán');
}

export function isLiteratureSubjectName(name: string): boolean {
  const n = (name || '').toLowerCase();
  return n.includes('ngữ văn') || n === 'văn' || n.includes('văn học');
}

export function isGdktPlSubjectName(name: string): boolean {
  const n = (name || '').toLowerCase();
  return (
    n.includes('kinh tế') ||
    n.includes('pháp luật') ||
    n.includes('phát luật') ||
    n.includes('gdkt') ||
    n.includes('ktpl')
  );
}

export function normalizeSubjectName(name: string): string {
  return (name || '').trim().toLowerCase().replace(/lí/g, 'lý');
}

export function getElectiveCanonicalKey(name: string): string {
  if (isGdktPlSubjectName(name)) return '__gdktpl_group__';
  return normalizeSubjectName(name);
}

/**
 * Gộp danh sách môn tự chọn từ DB và danh sách chuẩn dự phòng (FALLBACK_ELECTIVES),
 * đảm bảo GDKT & PL và Giáo dục kinh tế & phát luật được gộp thành 1 môn duy nhất
 * và toàn bộ ID cũ/bí danh (như __gdktpl__) đều ánh xạ về môn chuẩn.
 */
export function buildElectiveCatalog(allSubjects: any[]): {
  electivePool: ElectiveSubjectOption[];
  subjectById: Map<string, ElectiveSubjectOption>;
  aliasToCanonicalId: Map<string, string>;
} {
  const dbElectives: ElectiveSubjectOption[] = (allSubjects || [])
    .filter((s: any) => s && !isMathSubjectName(s.name) && !isLiteratureSubjectName(s.name))
    .map((s: any) => ({
      id: String(s.id),
      name: String(s.name || '').trim(),
      group_type: s.group_type,
    }));

  const grouped = new Map<string, ElectiveSubjectOption[]>();

  for (const sub of dbElectives) {
    const key = getElectiveCanonicalKey(sub.name);
    const arr = grouped.get(key) || [];
    arr.push(sub);
    grouped.set(key, arr);
  }

  for (const fb of FALLBACK_ELECTIVES) {
    const key = getElectiveCanonicalKey(fb.name);
    const arr = grouped.get(key) || [];
    arr.push(fb);
    grouped.set(key, arr);
  }

  const electivePool: ElectiveSubjectOption[] = [];
  const subjectById = new Map<string, ElectiveSubjectOption>();
  const aliasToCanonicalId = new Map<string, string>();

  for (const [key, groupItems] of grouped.entries()) {
    const dbItems = groupItems.filter((item) => !item.id.startsWith('__'));

    let canonical: ElectiveSubjectOption;
    if (key === '__gdktpl_group__') {
      // Ưu tiên bản ghi DB có tên đầy đủ "Giáo dục kinh tế..."; nếu DB chỉ có tên viết tắt "GDKT & PL" thì giữ ID DB nhưng chuẩn hóa tên hiển thị
      const fullDbItem = dbItems.find((item) =>
        item.name.toLowerCase().includes('giáo dục kinh tế')
      );
      const chosen = fullDbItem || dbItems[0] || groupItems[0];
      canonical = {
        ...chosen,
        name: fullDbItem ? chosen.name : CANONICAL_GDKTPL_NAME,
      };
    } else {
      canonical = dbItems[0] || groupItems[0];
    }

    electivePool.push(canonical);

    for (const item of groupItems) {
      subjectById.set(item.id, canonical);
      aliasToCanonicalId.set(item.id, canonical.id);
    }
  }

  return { electivePool, subjectById, aliasToCanonicalId };
}

/**
 * Chuyển đổi danh sách ID môn tự chọn học sinh đã lưu (bao gồm ID cũ như __gdktpl__)
 * sang ID chuẩn đã gộp, giữ nguyên thứ tự và loại bỏ trùng lặp.
 */
export function resolveElectiveSubjectIds(
  rawIds: unknown,
  subjectById: Map<string, ElectiveSubjectOption>
): string[] {
  if (!Array.isArray(rawIds)) return [];
  const resolved: string[] = [];
  for (const raw of rawIds) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const mapped = subjectById.get(trimmed);
    if (mapped && !resolved.includes(mapped.id)) {
      resolved.push(mapped.id);
    }
  }
  return resolved.slice(0, 2);
}

/**
 * Lấy tối đa 2 môn tự chọn (ưu tiên giữ các môn hợp lệ đã chọn, bổ sung theo phân ban nếu thiếu).
 */
export function pickElectiveIdsWithDefaults(
  initialValidIds: string[],
  electivePool: ElectiveSubjectOption[],
  groupType: string
): string[] {
  const picked: string[] = [...initialValidIds];
  if (picked.length >= 2) return picked.slice(0, 2);

  const preferredOrder =
    groupType === 'X'
      ? ['tiếng anh', 'lịch sử', 'địa', 'kinh tế', 'gdkt']
      : ['vật l', 'hóa', 'tiếng anh', 'sinh', 'tin'];

  for (const kw of preferredOrder) {
    if (picked.length >= 2) break;
    const found = electivePool.find(
      (s) =>
        normalizeSubjectName(s.name).includes(kw) &&
        !picked.includes(s.id)
    );
    if (found) picked.push(found.id);
  }

  for (const s of electivePool) {
    if (picked.length >= 2) break;
    if (!picked.includes(s.id)) picked.push(s.id);
  }

  return picked.slice(0, 2);
}

/**
 * Sắp xếp danh sách môn học theo thứ tự ưu tiên:
 * 1. Toán học
 * 2. Ngữ văn
 * 3. 2 môn tự chọn của học sinh
 * 4. Các môn còn lại (theo bảng chữ cái tiếng Việt)
 */
export function sortSubjectsForStudent<T extends { id: string; name: string; group_type?: string | null }>(
  subjects: T[],
  rawElectiveIds: any[] = [],
  groupType: string = 'T'
): T[] {
  if (!subjects || subjects.length === 0) return [];

  const { electivePool, subjectById } = buildElectiveCatalog(subjects);
  const resolved = resolveElectiveSubjectIds(rawElectiveIds, subjectById);
  const topElectiveIds = pickElectiveIdsWithDefaults(resolved, electivePool, groupType);

  const getPriority = (sub: T): number => {
    if (isMathSubjectName(sub.name)) return 0;
    if (isLiteratureSubjectName(sub.name)) return 1;
    const electiveIdx = topElectiveIds.indexOf(String(sub.id));
    if (electiveIdx !== -1) return 2 + electiveIdx;
    return 100;
  };

  return [...subjects].sort((a, b) => {
    const pA = getPriority(a);
    const pB = getPriority(b);
    if (pA !== pB) return pA - pB;
    return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
  });
}
