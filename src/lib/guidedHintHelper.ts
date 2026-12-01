export interface GuidedQuestionInput {
  id: string;
  content: string;
  question_type?: 'mcq' | 'tf' | 'saq' | string;
  options?: any;
  correct_option_index?: number;
  correct_answer?: any;
  explanation?: string;
  level?: string;
}

export interface GuidedHintResult {
  topicLabel: string;
  formulas: string[];
  hints: string[];
  methodTip?: string;
}

interface KnowledgeRule {
  id: string;
  topicLabel: string;
  keywords: string[];
  formulas: string[];
  hints: string[];
}

const KNOWLEDGE_BANK: KnowledgeRule[] = [
  // ================= TOÁN HỌC =================
  {
    id: 'math_derivative_extrema',
    topicLabel: 'Đạo hàm, Đơn điệu & Cực trị',
    keywords: ['đạo hàm', 'cực trị', 'cực đại', 'cực tiểu', 'đồng biến', 'nghịch biến', "f'(x)", "y'"],
    formulas: [
      'Hàm số đồng biến trên $K \\Leftrightarrow f\'(x) \\ge 0$ (chỉ bằng $0$ tại hữu hạn điểm); nghịch biến $\\Leftrightarrow f\'(x) \\le 0$.',
      'Điểm cực trị là nghiệm bội lẻ của $f\'(x) = 0$ (hoặc nơi $f\'(x)$ đổi dấu).',
      'Quy tắc đạo hàm cơ bản: $(u^n)\' = n u^{n-1} u\'$, $\\left(\\dfrac{u}{v}\\right)\' = \\dfrac{u\'v - uv\'}{v^2}$.'
    ],
    hints: [
      'Bước 1: Tìm tập xác định $D$ của hàm số.',
      'Bước 2: Tính đạo hàm $f\'(x)$ và giải phương trình $f\'(x) = 0$ (hoặc tìm điểm $f\'(x)$ không xác định).',
      'Bước 3: Lập bảng biến thiên xét dấu $f\'(x)$ để kết luận khoảng đơn điệu hoặc điểm cực trị.'
    ]
  },
  {
    id: 'math_minmax',
    topicLabel: 'Giá trị lớn nhất & nhỏ nhất',
    keywords: ['giá trị lớn nhất', 'giá trị nhỏ nhất', 'gtln', 'gtnn', '\\max', '\\min'],
    formulas: [
      'Trên đoạn $[a; b]$: tìm các điểm $x_i \\in (a; b)$ mà $f\'(x_i) = 0$ hoặc không xác định, rồi so sánh $f(a), f(b), f(x_i)$.',
      '$\\max_{[a;b]} f(x) = \\max\\{f(a), f(b), f(x_i)\\}$; $\\min_{[a;b]} f(x) = \\min\\{f(a), f(b), f(x_i)\\}$.'
    ],
    hints: [
      'Xác định đúng đoạn/khoảng đang xét và tính đạo hàm $f\'(x)$.',
      'Chỉ giữ lại các nghiệm $x_i$ nằm trong khoảng/đoạn đề bài yêu cầu trước khi tính giá trị $f(x_i)$.'
    ]
  },
  {
    id: 'math_asymptote',
    topicLabel: 'Đường tiệm cận của đồ thị',
    keywords: ['tiệm cận', 'tiệm cận đứng', 'tiệm cận ngang', 'tiệm cận xiên'],
    formulas: [
      'Tiệm cận ngang: $y = y_0$ nếu $\\lim_{x \\to +\\infty} y = y_0$ hoặc $\\lim_{x \\to -\\infty} y = y_0$.',
      'Tiệm cận đứng: $x = x_0$ nếu $\\lim_{x \\to x_0^+} y = \\pm\\infty$ hoặc $\\lim_{x \\to x_0^-} y = \\pm\\infty$.',
      'Tiệm cận xiên $y = ax + b$: $a = \\lim_{x \\to \\pm\\infty} \\dfrac{f(x)}{x}$, $b = \\lim_{x \\to \\pm\\infty} [f(x) - ax]$.'
    ],
    hints: [
      'Kiểm tra tập xác định của mẫu số để khoanh vùng ứng viên tiệm cận đứng (lưu ý rút gọn nghiệm trùng với tử số nếu có).',
      'Tính giới hạn khi $x \\to \\pm\\infty$ để tìm tiệm cận ngang hoặc tiệm cận xiên.'
    ]
  },
  {
    id: 'math_log_exp',
    topicLabel: 'Hàm số Mũ & Lôgarit',
    keywords: ['log', '\\ln', 'lôgarit', 'logarit', 'phương trình mũ', 'bất phương trình mũ', 'a^x', 'e^x'],
    formulas: [
      'Điều kiện xác định: $\\log_a b$ có nghĩa khi $0 < a \\neq 1$ và $b > 0$.',
      '$\\log_a(MN) = \\log_a M + \\log_a N$; $\\log_a\\left(\\dfrac{M}{N}\\right) = \\log_a M - \\log_a N$; $\\log_{a^k} b^m = \\dfrac{m}{k}\\log_a b$.',
      'Đạo hàm: $(a^x)\' = a^x \\ln a$; $(\\log_a x)\' = \\dfrac{1}{x \\ln a}$.'
    ],
    hints: [
      'Luôn đặt điều kiện xác định cho biểu thức trong dấu $\\log$ trước khi biến đổi.',
      'Đưa các số hạng về cùng cơ số hoặc đặt ẩn phụ $t = a^x$ ($t > 0$) hay $t = \\log_a x$.',
      'Khi giải bất phương trình, chú ý chiều bất đẳng thức giữ nguyên nếu cơ số $a > 1$ và đảo chiều nếu $0 < a < 1$.'
    ]
  },
  {
    id: 'math_integral',
    topicLabel: 'Nguyên hàm & Tích phân',
    keywords: ['nguyên hàm', 'tích phân', '\\int', 'diện tích hình phẳng', 'thể tích vật thể', 'tròn xoay'],
    formulas: [
      '$\\int_a^b f(x)\\,dx = F(b) - F(a)$ với $F\'(x) = f(x)$.',
      'Diện tích hình phẳng giới hạn bởi $y=f(x), y=g(x), x=a, x=b$: $S = \\int_a^b |f(x) - g(x)|\\,dx$.',
      'Thể tích khối tròn xoay quanh $Ox$: $V = \\pi \\int_a^b [f(x)]^2\\,dx$.'
    ],
    hints: [
      'Xác định dạng tích phân: dùng bảng nguyên hàm cơ bản, đổi biến số ($u = u(x)$) hay từng phần ($\\int u\\,dv = uv - \\int v\\,du$).',
      'Nếu tính diện tích hoặc thể tích, hãy tìm hoành độ giao điểm trước để xác định đúng cận $a, b$.'
    ]
  },
  {
    id: 'math_oxyz',
    topicLabel: 'Hình học không gian Oxyz',
    keywords: ['oxyz', 'tọa độ', 'vectơ', '\\overrightarrow', 'mặt phẳng', 'đường thẳng', 'tích có hướng', 'tích vô hướng', 'mặt cầu'],
    formulas: [
      'Tích vô hướng: $\\overrightarrow{a}\\cdot\\overrightarrow{b} = x_1x_2 + y_1y_2 + z_1z_2 = |\\overrightarrow{a}|\\cdot|\\overrightarrow{b}|\\cos(\\overrightarrow{a}, \\overrightarrow{b})$.',
      'Khoảng cách từ điểm $M(x_0; y_0; z_0)$ đến mặt phẳng $(P): Ax+By+Cz+D=0$: $d(M, (P)) = \\dfrac{|Ax_0+By_0+Cz_0+D|}{\\sqrt{A^2+B^2+C^2}}$.',
      'Mặt cầu tâm $I(a; b; c)$ bán kính $R$: $(x-a)^2 + (y-b)^2 + (z-c)^2 = R^2$.'
    ],
    hints: [
      'Đọc kỹ đề để xác định vectơ pháp tuyến $\\overrightarrow{n}$ (của mặt phẳng) hoặc vectơ chỉ phương $\\overrightarrow{u}$ (của đường thẳng).',
      'Khi cần tìm vectơ vuông góc với hai vectơ không cùng phương, hãy sử dụng tích có hướng $[\\overrightarrow{a}, \\overrightarrow{b}]$.'
    ]
  },
  {
    id: 'math_solid_geometry',
    topicLabel: 'Hình học không gian & Thể tích',
    keywords: ['khối chóp', 'lăng trụ', 'hình nón', 'hình trụ', 'diện tích xung quanh', 'thể tích khối', 'góc giữa đường thẳng', 'khoảng cách từ'],
    formulas: [
      'Thể tích khối chóp: $V = \\dfrac{1}{3} S_{\\text{đáy}} \\cdot h$; Khối lăng trụ: $V = S_{\\text{đáy}} \\cdot h$.',
      'Hình nón: $V = \\dfrac{1}{3}\\pi r^2 h$, $S_{xq} = \\pi r l$ với $l = \\sqrt{r^2 + h^2}$.',
      'Hình trụ: $V = \\pi r^2 h$, $S_{xq} = 2\\pi r h$; Mặt cầu: $V = \\dfrac{4}{3}\\pi R^3$, $S = 4\\pi R^2$.'
    ],
    hints: [
      'Xác định chân đường cao hạ từ đỉnh xuống mặt đáy để tính chiều cao $h$.',
      'Tính diện tích đáy $S_{\\text{đáy}}$ theo dữ kiện tam giác/tứ giác rồi áp dụng công thức thể tích tương ứng.'
    ]
  },
  {
    id: 'math_probability',
    topicLabel: 'Tổ hợp & Xác suất',
    keywords: ['xác suất', 'biến cố', 'tổ hợp', 'chỉnh hợp', 'hoán vị', 'bayes', 'xác suất có điều kiện'],
    formulas: [
      'Xác suất cổ điển: $P(A) = \\dfrac{n(A)}{n(\\Omega)}$, biến cố đối: $P(\\overline{A}) = 1 - P(A)$.',
      'Xác suất có điều kiện: $P(A|B) = \\dfrac{P(A \\cap B)}{P(B)}$; Công thức nhân: $P(A \\cap B) = P(B)\\cdot P(A|B)$.',
      'Công thức xác suất toàn phần: $P(A) = P(B)P(A|B) + P(\\overline{B})P(A|\\overline{B})$.'
    ],
    hints: [
      'Xác định rõ không gian mẫu $n(\\Omega)$ và phân biệt chọn có thứ tự (chỉnh hợp $A_n^k$) hay không thứ tự (tổ hợp $C_n^k$).',
      'Nếu bài toán hỏi "ít nhất một...", hãy cân nhắc tính thông qua biến cố đối.'
    ]
  },
  {
    id: 'math_sequence',
    topicLabel: 'Cấp số cộng & Cấp số nhân',
    keywords: ['cấp số cộng', 'cấp số nhân', 'công sai', 'công bội'],
    formulas: [
      'Cấp số cộng: $u_n = u_1 + (n-1)d$; $S_n = \\dfrac{n(u_1 + u_n)}{2}$.',
      'Cấp số nhân: $u_n = u_1 \\cdot q^{n-1}$; $S_n = u_1 \\dfrac{1 - q^n}{1 - q}$ ($q \\neq 1$).'
    ],
    hints: [
      'Biểu diễn các số hạng đề bài cho theo $u_1$ và công sai $d$ (hoặc công bội $q$) để lập hệ phương trình.'
    ]
  },
  {
    id: 'math_statistics',
    topicLabel: 'Thống kê & Mẫu số liệu ghép nhóm',
    keywords: ['phương sai', 'độ lệch chuẩn', 'trung vị', 'tứ phân vị', 'số trung bình', 'ghép nhóm', 'khoảng biến thiên', 'khoảng tứ phân vị'],
    formulas: [
      'Số trung bình: $\\overline{x} = \\dfrac{1}{n}\\sum n_i c_i$ (với $c_i$ là giá trị đại diện của nhóm).',
      'Phương sai: $s^2 = \\dfrac{1}{n}\\sum n_i (c_i - \\overline{x})^2$; Độ lệch chuẩn: $s = \\sqrt{s^2}$.',
      'Khoảng tứ phân vị: $\\Delta_Q = Q_3 - Q_1$; Khoảng biến thiên: $R = x_{\\max} - x_{\\min}$.'
    ],
    hints: [
      'Tính giá trị đại diện $c_i = \\dfrac{a_i + b_i}{2}$ của từng nhóm và tổng cỡ mẫu $n = \\sum n_i$.',
      'Với tứ phân vị $Q_1, Q_3$ hoặc trung vị $M_e$, xác định nhóm chứa vị trí $\\dfrac{n}{4}, \\dfrac{n}{2}, \\dfrac{3n}{4}$ dựa vào tần số tích lũy.'
    ]
  },

  // ================= VẬT LÝ =================
  {
    id: 'phys_oscillation',
    topicLabel: 'Dao động điều hòa',
    keywords: ['dao động điều hòa', 'con lắc', 'tần số góc', 'chu kì', 'biên độ', 'vận tốc cực đại', 'gia tốc cực đại'],
    formulas: [
      '$x = A\\cos(\\omega t + \\varphi)$; $v = x\' = -\\omega A\\sin(\\omega t + \\varphi)$; $a = -\\omega^2 x$.',
      'Hệ thức độc lập thời gian: $A^2 = x^2 + \\dfrac{v^2}{\\omega^2}$.',
      'Con lắc lò xo: $\\omega = \\sqrt{\\dfrac{k}{m}}$; Con lắc đơn: $\\omega = \\sqrt{\\dfrac{g}{l}}$.'
    ],
    hints: [
      'Đổi đơn vị chuẩn SI trước khi tính ($x, A$ ra mét hoặc cm đồng nhất với $v$, thời gian ra giây).',
      'Dùng hệ thức độc lập thời gian khi đề bài cho li độ và vận tốc tại cùng một thời điểm.'
    ]
  },
  {
    id: 'phys_waves',
    topicLabel: 'Sóng cơ & Giao thoa sóng',
    keywords: ['bước sóng', 'giao thoa', 'sóng dừng', 'tần số sóng', 'vận tốc truyền sóng'],
    formulas: [
      'Bước sóng: $\\lambda = v \\cdot T = \\dfrac{v}{f}$.',
      'Cực đại giao thoa cùng pha: $d_2 - d_1 = k\\lambda$; Cực tiểu: $d_2 - d_1 = (k + 0{,}5)\\lambda$.'
    ],
    hints: [
      'Xác định bước sóng $\\lambda$ trước, sau đó kiểm tra điều kiện cùng pha / ngược pha của nguồn sóng.'
    ]
  },
  {
    id: 'phys_thermo',
    topicLabel: 'Vật lý nhiệt & Khí lý tưởng',
    keywords: ['nhiệt lượng', 'nội năng', 'khí lí tưởng', 'khí lý tưởng', 'kelvin', 'nhiệt dung riêng', 'nhiệt nóng chảy', 'áp suất'],
    formulas: [
      'Nhiệt lượng: $Q = m c \\Delta T$; Nóng chảy/hóa hơi: $Q = \\lambda m$ hoặc $Q = L m$.',
      'Nguyên lý I nhiệt động lực học: $\\Delta U = A + Q$.',
      'Phương trình trạng thái khí lý tưởng: $\\dfrac{p_1 V_1}{T_1} = \\dfrac{p_2 V_2}{T_2}$ hoặc $pV = nRT$ ($T(K) = t(^\\circ C) + 273$).'
    ],
    hints: [
      'Nhớ đổi nhiệt độ từ độ C sang Kelvin: $T = t + 273$ khi dùng phương trình khí lý tưởng.',
      'Chú ý quy ước dấu của $Q$ (nhận nhiệt $>0$, tỏa nhiệt $<0$) và $A$ (nhận công $>0$, sinh công $<0$).'
    ]
  },
  {
    id: 'phys_electric_magnet',
    topicLabel: 'Điện từ & Cảm ứng điện từ',
    keywords: ['từ thông', 'suất điện động', 'cảm ứng từ', 'lực từ', 'dòng điện xoay chiều', 'công suất', 'điện trở'],
    formulas: [
      'Từ thông: $\\Phi = N B S \\cos\\alpha$; Suất điện động cảm ứng: $e_c = -\\dfrac{\\Delta \\Phi}{\\Delta t}$.',
      'Lực từ tác dụng lên dây dẫn: $F = B I l \\sin\\alpha$.',
      'Định luật Ôm & Công suất: $I = \\dfrac{U}{R}$, $P = U I \\cos\\varphi$.'
    ],
    hints: [
      'Xác định đúng góc $\\alpha$ giữa vectơ cảm ứng từ $\\overrightarrow{B}$ và vectơ pháp tuyến $\\overrightarrow{n}$ của mặt phẳng khung dây.'
    ]
  },
  {
    id: 'phys_nuclear',
    topicLabel: 'Vật lý hạt nhân',
    keywords: ['phóng xạ', 'chu kì bán rã', 'độ hụt khối', 'năng lượng liên kết', 'hạt nhân'],
    formulas: [
      'Định luật phóng xạ: $N = N_0 \\cdot 2^{-\\frac{t}{T}} = N_0 e^{-\\lambda t}$ với $\\lambda = \\dfrac{\\ln 2}{T}$.',
      'Độ hụt khối: $\\Delta m = Z m_p + (A - Z) m_n - m_X$; Năng lượng liên kết: $W_{lk} = \\Delta m \\cdot c^2$.'
    ],
    hints: [
      'Kiểm tra xem đề bài hỏi số hạt nhân còn lại ($N$) hay số hạt nhân đã bị phân rã ($\\Delta N = N_0 - N$).'
    ]
  },

  // ================= HÓA HỌC =================
  {
    id: 'chem_ester_carb',
    topicLabel: 'Hóa học Hữu cơ (Este, Cacbohidrat, Amin)',
    keywords: ['este', 'xà phòng hóa', 'lipit', 'glucozơ', 'saccarozơ', 'tinh bột', 'amin', 'amino axit', 'peptit'],
    formulas: [
      'Este no, đơn chức, mạch hở: $C_nH_{2n}O_2$ ($n \\ge 2$). Phản ứng xà phòng hóa: $RCOOR\' + NaOH \\to RCOONa + R\'OH$.',
      'Bảo toàn khối lượng: $m_{\\text{chất tham gia}} = m_{\\text{sản phẩm}}$.'
    ],
    hints: [
      'Tính số mol các chất đã biết ($n = \\dfrac{m}{M}$ hoặc $n = C_M \\cdot V$), viết phương trình hóa học cân bằng hoặc dùng bảo toàn khối lượng / bảo toàn nguyên tố.',
      'Chú ý tỉ lệ phản ứng với $NaOH$ hoặc $AgNO_3/NH_3$ (tráng bạc) theo từng nhóm chức.'
    ]
  },
  {
    id: 'chem_electro',
    topicLabel: 'Điện hóa học & Phản ứng oxi hóa - khử',
    keywords: ['điện phân', 'pin điện', 'suất điện động', 'anot', 'catot', 'faraday', 'oxi hóa'],
    formulas: [
      'Định luật Faraday: $m = \\dfrac{A \\cdot I \\cdot t}{n \\cdot F}$ với $F = 96500\\text{ C/mol}$, số mol electron trao đổi $n_e = \\dfrac{I \\cdot t}{F}$.',
      'Suất điện động chuẩn của pin: $E^\\circ_{\\text{pin}} = E^\\circ_{\\text{catot}} - E^\\circ_{\\text{anot}}$.'
    ],
    hints: [
      'Xác định thứ tự điện phân ở catot (ion kim loại mạnh yếu) và anot (anion hoặc nước).',
      'Áp dụng bảo toàn electron: $\\sum n_{e\\text{ nhường}} = \\sum n_{e\\text{ nhận}}$.'
    ]
  },

  // ================= SINH HỌC =================
  {
    id: 'bio_genetics',
    topicLabel: 'Di truyền học & Sinh học phân tử',
    keywords: ['adn', 'arn', 'mrna', 'phiên mã', 'dịch mã', 'nuclêôtit', 'nucleotit', 'alen', 'kiểu gen', 'quần thể', 'hardy'],
    formulas: [
      'Nguyên tắc bổ sung ADN: $A = T$, $G = X$; Tổng số nuclêôtit $N = 2A + 2G$; Chiều dài $L = \\dfrac{N}{2} \\cdot 3{,}4\\text{ (\\AA)}$.',
      'Quần thể cân bằng Hardy-Weinberg: $p^2 AA + 2pq Aa + q^2 aa = 1$ với $p + q = 1$.'
    ],
    hints: [
      'Đọc kỹ đơn vị chiều dài ($1\\text{ \\mu m} = 10^4\\text{ \\AA}$, $1\\text{ nm} = 10\\text{ \\AA}$) và phân biệt mạch khuôn với mạch bổ sung.',
      'Với bài toán quần thể, tính tần số alen lặn $q = \\sqrt{\\text{tỉ lệ } aa}$ trước nếu quần thể đạt cân bằng di truyền.'
    ]
  }
];

const ANSWER_SPOILER_LINE_PATTERNS: RegExp[] = [
  /^\s*(?:suy\s+ra|vậy|do\s+đó|từ\s+đó|kết\s+luận|=>|→)?\s*(?:ta\s+)?(?:chọn|khoanh|đáp\s+án|đáp\s+số|kết\s+quả\s+là)\b/i,
  /\b(?:chọn\s+(?:ngay\s+)?(?:đáp\s+án|phương\s+án)?\s*[A-D])\b/i,
  /\bđáp\s+án\s*(?:đúng|chuẩn)?\s*(?:là|:)\s*[A-D0-9,.\-]+/i,
  /\b(?:giá\s+trị|kết\s+quả|số)\s+cần\s+điền\b/i,
  /(?:->|=>|→)\s*(?:đúng|sai)\s*\.?$/i,
  /\blà\s+mệnh\s+đề\s+(?:đúng|sai)\b/i,
  /^\s*[a-d]\)\s*.*(?:đúng|sai)\s*\.?$/i
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Loại bỏ hoàn toàn mọi dấu hiệu tiết lộ đáp án từ trường explanation (nếu có),
 * chỉ giữ lại tối đa 2 dòng gợi ý phương pháp/bước thiết lập ban đầu.
 */
function sanitizeExplanationToHint(q: GuidedQuestionInput): string | undefined {
  if (!q.explanation || typeof q.explanation !== 'string') return undefined;
  const raw = q.explanation.trim();
  if (!raw) return undefined;

  const lines = raw
    .split(/\r?\n+/)
    .map(l => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return undefined;

  // Chuẩn bị danh sách giá trị đáp án cần chặn tuyệt đối
  const forbiddenTokens: string[] = [];
  if (q.correct_answer !== undefined && q.correct_answer !== null) {
    if (typeof q.correct_answer === 'string' || typeof q.correct_answer === 'number') {
      const ansStr = String(q.correct_answer).trim();
      if (ansStr && ansStr.length >= 2) {
        forbiddenTokens.push(ansStr);
        forbiddenTokens.push(ansStr.replace(/,/g, '.'));
        forbiddenTokens.push(ansStr.replace(/\./g, ','));
      }
    }
  }

  const safeLines: string[] = [];
  // Bỏ qua dòng cuối cùng nếu có nhiều hơn 1 dòng (dòng cuối thường là kết luận đáp án)
  const candidateLines = lines.length > 1 ? lines.slice(0, Math.min(2, lines.length - 1)) : lines;

  for (const line of candidateLines) {
    // Bỏ qua dòng chứa mẫu tiết lộ đáp án
    if (ANSWER_SPOILER_LINE_PATTERNS.some(rx => rx.test(line))) {
      continue;
    }

    let cleaned = line
      // Xóa phần đuôi "=> chọn A", "-> Đúng", "(chọn B)"...
      .replace(/(?:=>|->|→)\s*(?:chọn\s*)?(?:đáp\s+án\s*)?[A-D]\b\.?/gi, '')
      .replace(/(?:=>|->|→)\s*(?:Đúng|Sai)\b\.?/gi, '')
      .replace(/\(\s*(?:chọn|đáp\s+án)\s*[A-D]\s*\)/gi, '')
      .trim();

    // Với câu trả lời ngắn, nếu dòng chứa chính xác đáp án ở dạng kết quả "= <ans>" thì che đi
    for (const token of forbiddenTokens) {
      const eqPattern = new RegExp(`(=|là|:)\\s*${escapeRegExp(token)}\\b`, 'gi');
      cleaned = cleaned.replace(eqPattern, '$1 [...]');
    }

    if (cleaned.length >= 12) {
      safeLines.push(cleaned);
    }
  }

  if (safeLines.length === 0) return undefined;
  return safeLines.join('\n');
}

function getDefaultStrategyHints(qType: string, subjectName?: string): string[] {
  const sub = (subjectName || '').toLowerCase();

  if (qType === 'tf') {
    return [
      'Với dạng Đúng/Sai, hãy kiểm tra độc lập từng mệnh đề a), b), c), d) bằng cách thay giá trị cụ thể hoặc áp dụng định nghĩa/công thức.',
      'Chỉ cần tìm được 1 trường hợp phản ví dụ là có thể kết luận mệnh đề đó không tổng quát.'
    ];
  }
  if (qType === 'saq') {
    return [
      'Đọc kỹ yêu cầu làm tròn (nếu có) và đơn vị đo trước khi tính toán kết quả cuối cùng.',
      'Viết lại các đại lượng đã cho và ẩn cần tìm để chọn đúng công thức liên hệ.'
    ];
  }
  if (sub.includes('anh') || sub.includes('english')) {
    return [
      'Xác định từ loại, thì của động từ và các dấu hiệu nhận biết ngữ cảnh trong câu.',
      'Loại trừ các phương án sai về cấu trúc ngữ pháp trước khi xét nghĩa.'
    ];
  }
  if (sub.includes('văn') || sub.includes('sử') || sub.includes('địa')) {
    return [
      'Gạch chân các từ khóa chính (mốc thời gian, đối tượng, phạm vi) trong câu hỏi.',
      'So sánh sự khác biệt cốt lõi giữa các phương án để loại trừ đáp án gây nhiễu.'
    ];
  }

  return [
    'Tóm tắt các giả thiết quan trọng từ đề bài và xác định đại lượng cần tìm.',
    'Áp dụng công thức hoặc định lý liên quan, đồng thời kiểm tra lại điều kiện xác định/đơn vị.'
  ];
}

export function generateGuidedHint(
  question: GuidedQuestionInput,
  subjectName?: string
): GuidedHintResult {
  const qType = question.question_type || 'mcq';
  const haystack = `${question.content || ''} ${question.explanation || ''}`.toLowerCase();

  // Tìm chủ đề khớp nhiều từ khóa nhất trong ngân hàng kiến thức
  let bestRule: KnowledgeRule | null = null;
  let bestScore = 0;

  for (const rule of KNOWLEDGE_BANK) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (haystack.includes(kw.toLowerCase())) {
        score += kw.length > 5 ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  const methodTip = sanitizeExplanationToHint(question);

  if (bestRule) {
    return {
      topicLabel: bestRule.topicLabel,
      formulas: bestRule.formulas,
      hints: bestRule.hints,
      methodTip
    };
  }

  return {
    topicLabel: subjectName ? `Phương pháp giải (${subjectName})` : 'Gợi ý phương pháp giải',
    formulas: [],
    hints: getDefaultStrategyHints(qType, subjectName),
    methodTip
  };
}
