'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  X, Plus, Trash2, Check, Sparkles, Copy, 
  FileCode2, CheckCircle2, Clock, 
  BookOpen, HelpCircle, Layers, Eye, Image as ImageIcon,
  Upload, Link as LinkIcon, SlidersHorizontal, Calculator,
  Scale, Percent, Hash, ArrowRight, Edit3, AlertCircle,
  RefreshCw, CheckSquare, TrendingUp
} from 'lucide-react';
import MathRenderer, { cleanMathContent, fixDoubleEscapedLatex } from '@/components/MathRenderer';
import { uploadImageToCloudinary, getImageFromClipboardEvent } from '@/lib/cloudinary';
import { parseAndRepairJson } from '@/lib/jsonRepair';
import { QuestionType, parseMatchingOptions, parseMatchingAnswer, isMatchingOptionsData, isMatchingAnswerData } from '@/lib/examUtils';

const AI_PROMPT_FPREP = `Bạn là một chuyên gia giáo dục và kỹ sư dữ liệu khảo thí cấp cao của hệ thống FPREP LMS. 
Nhiệm vụ: Chuyển đổi chính xác 100% đề thi dưới đây sang định dạng mảng JSON chuẩn khảo thí 2026 của Bộ GD&ĐT.

CÁC NGUYÊN TẮC BẮT BUỘC TUYỆT ĐỐI KHÔNG ĐƯỢC VI PHẠM (CRITICAL STRICT RULES):

1. BẢO TOÀN CHÍNH XÁC 100% THỨ TỰ NHƯ ĐỀ GỐC (TUYỆT ĐỐI KHÔNG ĐẢO LỘN HAY XÁO TRỘN):
   - Thứ tự các câu hỏi trong mảng JSON BẮT BUỘC PHẢI GIỮ ĐÚNG NGUYÊN VẸN 100% THỨ TỰ XUẤT HIỆN TỪ ĐẦU ĐẾN CUỐI CỦA ĐỀ GỐC (từ Câu 1, Câu 2, Câu 3... cho đến Câu cuối cùng).
   - TUYỆT ĐỐI KHÔNG ĐƯỢC ĐẢO LỘN, XÁO TRỘN HAY THAY ĐỔI VỊ TRÍ CỦA BẤT KỲ CÂU NÀO: Không được tự ý gom nhóm lại theo độ khó/dễ, không được nhảy cóc câu, không được thay đổi vị trí của bất kỳ câu hỏi nào.
   - THỨ TỰ CÁC PHƯƠNG ÁN ĐÁP ÁN BẮT BUỘC GIỮ ĐÚNG THỨ TỰ ĐỀ GỐC:
     + Trắc nghiệm 4 lựa chọn (MCQ): Thứ tự các phương án bắt buộc phải là A, B, C, D y hệt như đề gốc. TUYỆT ĐỐI KHÔNG xáo trộn thứ tự các đáp án (không đảo B lên trước A hay D lên đầu).
     + Trắc nghiệm Đúng/Sai (TF): Thứ tự các ý bắt buộc là a, b, c, d y hệt như đề gốc.

2. BÓC TÁCH BẠCH - TUYỆT ĐỐI KHÔNG ĐƯỢC TRỘN LẪN CÂU HỎI VÀ ĐÁP ÁN:
   - TRƯỜNG "content" (NỘI DUNG ĐỀ BÀI):
     + CHỈ CHỨA DUY NHẤT LỜI DẪN / NỘI DUNG ĐỀ BÀI CỦA CÂU HỎI.
     + TUYỆT ĐỐI KHÔNG ĐƯỢC ĐƯA CÁC PHƯƠNG ÁN ĐÁP ÁN (A. ..., B. ..., C. ..., D. ...) VÀO TRƯỜNG "content". Mọi nội dung của phương án A, B, C, D BẮT BUỘC PHẢI ĐƯỢC TÁCH RIÊNG vào mảng "options".
     + TUYỆT ĐỐI KHÔNG để đáp án đúng (ví dụ: "Chọn A", "Đáp án: B") hay lời giải dính vào trường "content".
   - MẢNG "options" (CÁC PHƯƠNG ÁN LỰA CHỌN):
     + Chứa danh sách các lựa chọn được bóc tách độc lập.
     + Trường "id" lưu định danh: "A", "B", "C", "D" (với MCQ) hoặc "a", "b", "c", "d" (với Đúng/Sai).
     + Trường "text" CHỈ CHỨA NỘI DUNG của phương án đó. TUYỆT ĐỐI KHÔNG lặp lại tiền tố "A. ", "B. ", "C. ", "D. " hay "a) ", "b) " trong trường "text".
   - TRƯỜNG "correct_answer" & "explanation" (ĐÁP ÁN VÀ LỜI GIẢI):
     + Phải bóc tách riêng biệt, khớp chính xác 100% với từng câu, tuyệt đối không để lẫn lộn giữa câu này sang câu khác.
     + ĐÁP ÁN CỦA ĐỀ GỐC/GIÁO VIÊN LÀ CHÂN LÝ TUYỆT ĐỐI: Bạn PHẢI trích xuất chính xác đáp án giáo viên đã cung cấp trong đề (gạch chân, in đậm, đánh dấu *, khoanh tròn hoặc bảng đáp án ở cuối đề) làm "correct_answer". TUYỆT ĐỐI KHÔNG tự ý giải lại rồi chọn đáp án khác với chỉ định của đề gốc.
     + Lời giải ("explanation") phải lập luận sư phạm logic, chặt chẽ để chứng minh và dẫn về ĐÚNG đáp án mà đề gốc đã chọn.

3. BẢO LƯU NGUYÊN BẢN 100% (KHÔNG ĐƯỢC PHÉP THAY ĐỔI CÂU CHỮ):
   - TUYỆT ĐỐI KHÔNG ĐƯỢC TỰ Ý THAY ĐỔI, viết lại, biên tập lại, tóm tắt hay diễn giải lại câu chữ, câu dẫn, cách hỏi trong trường "content".
   - TUYỆT ĐỐI KHÔNG ĐƯỢC THAY ĐỔI văn phong, dữ liệu số và nội dung các phương án ("options").

4. QUY TẮC BẢNG BIẾN THIÊN, ĐỒ THỊ VÀ HÌNH ẢNH:
   - VỀ BẢNG BIẾN THIÊN: BẢNG BIẾN THIÊN LUÔN LUÔN PHẢI ĐƯA VỀ DẠNG HÌNH ẢNH NHƯ TRONG FILE GỐC (nếu trích xuất trực tiếp được ảnh gốc thì dùng link ảnh hoặc đặt ký hiệu giữ chỗ \`[Hình vẽ: Bảng biến thiên]\`, nếu không được thì giáo viên/AI chụp ảnh/chuyển thành ảnh dán vào). TUYỆT ĐỐI KHÔNG tự ý gõ lại bảng biến thiên bằng bảng text hay ký tự thô sơ để tránh lệch mũi tên và lỗi định dạng.
   - VỚI HÌNH VẼ, ĐỒ THỊ, HÌNH HỌC KHÔNG GIAN, TRANH ẢNH MINH HỌA:
     + TUYỆT ĐỐI KHÔNG tự ý bỏ qua hay tự bịa lời văn mô tả thay thế hình.
     + Đặt đúng vị trí hình ảnh bằng ký hiệu giữ chỗ rõ ràng: \`[Hình vẽ: Mô tả vị trí xuất hiện trong đề]\` (hoặc \`[Đồ thị hàm số]\`, \`[Bảng biến thiên]\`, hoặc nếu có link ảnh thì giữ nguyên \`![Hình vẽ](link_anh)\`).
     + Hình vẽ phải được đặt CHÍNH XÁC tại vị trí xuất hiện trong đề bài hoặc trong các phương án, lời giải. Hệ thống FPREP sẽ tự động nhận diện vị trí này để hiển thị và cắt sát ảnh tương ứng.

5. QUY ƯỚC CÔNG THỨC TOÁN HỌC & LATEX:
   - VỀ VECTOR: BẮT BUỘC 100% DÙNG \\overrightarrow (ví dụ: \\overrightarrow{a}, \\overrightarrow{b}, \\overrightarrow{AB}, \\overrightarrow{u}), TUYỆT ĐỐI KHÔNG DÙNG \\vec{...} hoặc \\vec a. Mọi ký hiệu \\vec{a} PHẢI LUÔN LUÔN ĐỔI THÀNH \\overrightarrow{a}.
   - VỀ PHÂN SỐ: BẮT BUỘC 100% DÙNG \\dfrac (ví dụ: \\dfrac{a}{b}), TUYỆT ĐỐI KHÔNG DÙNG \\frac để đảm bảo phân số hiển thị to rõ, cân đối và chuẩn thẩm mỹ toán học trên web.
   - VỀ GIỚI HẠN (LIM): BẮT BUỘC DÙNG \\lim\\limits_{...} (ví dụ: $\\lim\\limits_{x\\to-\\infty}f(x)=-1$) để phần cận luôn nằm ngay dưới chữ lim theo chuẩn SGK.
   - VỀ DẤU KHÁC: BẮT BUỘC DÙNG \\neq (ví dụ: $x \\neq 2$, $(ac \\neq 0)$), TUYỆT ĐỐI KHÔNG DÙNG \\ne, \\not=, /=, / =, != hoặc <>.
   - VỀ ĐÁP ÁN TRẢ LỜI NGẮN (type "saq"): BẮT BUỘC số thập phân dùng dấu phẩy "," theo chuẩn Bộ GD&ĐT Việt Nam (ví dụ: "10,1", "12,5", "-3,25"), TUYỆT ĐỐI KHÔNG DÙNG dấu chấm "." (không dùng "10.1", "12.5"). Cả trường "correct_answer" và câu kết luận trong "explanation" đều phải dùng dấu phẩy "," cho số thập phân.
   - Mọi công thức toán học PHẢI đặt trong cặp dấu $ cho công thức nội dòng (ví dụ: $y = f(x)$) hoặc $$ cho công thức độc lập.
   - Vector: \\overrightarrow{a}, \\overrightarrow{AB}, căn bậc hai: \\sqrt{...}, tích vô hướng: \\overrightarrow{a} \\cdot \\overrightarrow{b}.
   - Trong chuỗi JSON, dùng đúng 2 dấu gạch chéo ngược để escape cho 1 dấu \\ của LaTeX (ví dụ trong JSON là "\\\\dfrac{1}{2}", "\\\\sqrt{3}", "\\\\overrightarrow{AD}" để khi parse ra đúng là \\dfrac{1}{2}, \\sqrt{3}, \\overrightarrow{AD}; TUYỆT ĐỐI KHÔNG để dư thành \\\\overrightarrow{AD} sau khi parse).

6. ĐỊNH DẠNG XUỐNG DÒNG DỄ ĐỌC TRONG LỜI GIẢI ("explanation"):
   - Các bước giải, lập luận phân tích PHẢI được ngắt dòng rõ ràng bằng ký tự xuống dòng \\n hoặc \\n\\n, không viết dồn thành một khối chữ đặc.
   - Trắc nghiệm Đúng/Sai (type "tf"): Bắt buộc ngắt dòng riêng biệt cho từng ý:
     Ý a) ... -> Đúng.\\n\\nÝ b) ... -> Sai.\\n\\nÝ c) ... -> Đúng.\\n\\nÝ d) ... -> Sai.
   - Trả lời ngắn (type "saq"): Trình bày từng bước tính, dòng cuối ghi rõ kết luận giá trị cần điền là số nguyên hoặc số thập phân dùng dấu phẩy "," (ví dụ: "\\\\n\\\\nVậy giá trị cần điền vào ô đáp án là: 10,1").

7. CẤU TRÚC JSON CHUẨN 2026 (MẪU 3 DẠNG THỨC):
[
  // Dạng 1: Trắc nghiệm 4 lựa chọn (type: "mcq", points: 0.25)
  {
    "type": "mcq",
    "level": "Nhận biết",
    "points": 6,
    "content": "Nội dung câu hỏi nguyên văn không đổi...",
    "options": [
      {"id": "A", "text": "Phương án A nguyên văn..."},
      {"id": "B", "text": "Phương án B nguyên văn..."},
      {"id": "C", "text": "Phương án C nguyên văn..."},
      {"id": "D", "text": "Phương án D nguyên văn..."}
    ],
    "correct_answer": "A",
    "explanation": "Bước 1: ...\\nBước 2: ...\\nSuy ra chọn đáp án A."
  },
  // Dạng 2: Trắc nghiệm Đúng/Sai (type: "tf", points: 1.0)
  {
    "type": "tf",
    "level": "Thông hiểu",
    "points": 6,
    "content": "Lời dẫn câu hỏi nguyên văn không đổi...",
    "options": [
      {"id": "a", "text": "Mệnh đề a nguyên văn..."},
      {"id": "b", "text": "Mệnh đề b nguyên văn..."},
      {"id": "c", "text": "Mệnh đề c nguyên văn..."},
      {"id": "d", "text": "Mệnh đề d nguyên văn..."}
    ],
    "correct_answer": { "a": true, "b": false, "c": true, "d": false },
    "explanation": "a) Lời giải mệnh đề a... -> Đúng.\\n\\nb) Lời giải mệnh đề b... -> Sai.\\n\\nc) Lời giải mệnh đề c... -> Đúng.\\n\\nd) Lời giải mệnh đề d... -> Sai."
  },
  // Dạng 3: Trắc nghiệm Trả lời ngắn (type: "saq", points: 0.5)
  {
    "type": "saq",
    "level": "Vận dụng",
    "points": 6,
    "content": "Nội dung câu hỏi nguyên văn không đổi...",
    "options": [],
    "correct_answer": "10,1",
    "explanation": "Bước 1: ...\\nBước 2: ...\\n\\nVậy giá trị cần điền vào ô đáp án là: 10,1"
  }
]

YÊU CẦU ĐẦU RA:
- CHỈ TRẢ VỀ DUY NHẤT MẢNG JSON HỢP LỆ (Bắt đầu bằng [ và kết thúc bằng ]).
- Đảm bảo đủ tất cả các dấu đóng ngoặc nhọn } của các object con trước khi đóng ngoặc vuông ].
- Không thêm bất kỳ lời dẫn giải, ghi chú thừa nào ngoài mảng JSON.

ĐỀ THI VÀ ĐÁP ÁN:
[DÁN NỘI DUNG ĐỀ THI VÀ BẢNG ĐÁP ÁN VÀO ĐÂY]`;

const AI_PROMPT_VSAT = `Bạn là một chuyên gia giáo dục và kỹ sư dữ liệu khảo thí cấp cao của hệ thống FPREP LMS.
Nhiệm vụ: Chuyển đổi chính xác 100% đề thi V-SAT (Đánh giá đầu vào đại học trên máy tính - ĐH Cần Thơ) dưới đây sang định dạng mảng JSON chuẩn V-SAT của FPREP.

CẤU TRÚC ĐỀ THI V-SAT CHUẨN GỒM 4 PHẦN (GIỮ ĐÚNG THỨ TỰ CÂU HỎI TỪ ĐỀ GỐC):
- PHẦN I. CÂU HỎI ĐÚNG – SAI (type: "tf"):
  + Mỗi câu có phần dẫn ("content") và 4 mệnh đề ở "options" với id "a", "b", "c", "d" (tương ứng 4 dòng trong bảng Đúng | Sai | Mệnh đề).
  + "correct_answer": object {"a": true, "b": false, "c": true, "d": false}.
- PHẦN II. CÂU HỎI TRẮC NGHIỆM 4 LỰA CHỌN (type: "mcq"):
  + Nếu có đoạn dẫn chung cho nhóm câu (VD: "Câu 10 - 12: Một vật di chuyển..."), hãy chèn ngắn gọn phần ngữ cảnh dẫn chung đó vào đầu trường "content" của từng câu liên quan để học sinh đọc độc lập không bị thiếu dữ kiện.
  + "options": mảng 4 phần tử id "A", "B", "C", "D".
  + "correct_answer": "A" (hoặc "B", "C", "D").
- PHẦN III. CÂU HỎI GHÉP CẶP / GHÉP NỐI 2 CỘT (type: "matching", points: 6):
  + BẮT BUỘC dùng "type": "matching" (TUYỆT ĐỐI KHÔNG dùng "tf" cho phần ghép cặp).
  + Cột trái gồm các ý đánh số 1, 2, 3, 4 ("left").
  + Cột phải gồm các phương án đánh chữ cái A, B, C, D, E, F... ("right" - đề V-SAT thường có 5 hoặc 6 phương án ở cột phải cho 4 ý ở cột trái).
  + "options": BẮT BUỘC là object gồm 2 mảng { "left": [{"id": "1", "text": "..."}, ...], "right": [{"id": "A", "text": "..."}, ...] }.
  + TUYỆT ĐỐI KHÔNG lặp lại tiền tố "1. ", "2. " hay "A. ", "B. " trong trường "text".
  + "correct_answer": object ánh xạ từng ý cột trái sang chữ cái cột phải, ví dụ: {"1": "A", "2": "F", "3": "C", "4": "B"}.
- PHẦN IV. CÂU HỎI MỞ TRẢ LỜI NGẮN (type: "saq"):
  + "options": []
  + "correct_answer": chuỗi đáp án số nguyên hoặc số thập phân (chấp nhận dấu phẩy "," hoặc dấu chấm ".", khuyến nghị chuẩn Việt Nam dùng dấu phẩy "," ví dụ "10,5" hoặc "-12").

NGUYÊN TẮC BẮT BUỘC:
1. Bảo toàn 100% thứ tự câu hỏi và câu chữ nguyên bản của đề gốc. Không trộn lẫn đáp án hay lời giải vào "content".
2. Bảng biến thiên / đồ thị / hình vẽ: giữ nguyên link ảnh markdown nếu có, hoặc đặt placeholder [Hình vẽ: Mô tả] / [Bảng biến thiên] đúng vị trí.
3. Công thức LaTeX:
   - Vector dùng \\overrightarrow{...} (không dùng \\vec).
   - Phân số dùng \\dfrac{...}{...} (không dùng \\frac).
   - Giới hạn dùng \\lim\\limits_{...}, dấu khác dùng \\neq.
   - Đặt công thức trong $...$ hoặc $$...$$. Trong JSON escape đúng 2 dấu gạch chéo ngược (\\\\dfrac, \\\\sqrt, \\\\overrightarrow).
4. Lời giải ("explanation"): ngắt dòng rõ ràng bằng \\n\\n, giải thích chi tiết từng ý/từng cặp ghép nối/từng bước tính.

MẪU JSON CHUẨN V-SAT:
[
  {
    "type": "tf",
    "level": "Thông hiểu",
    "points": 6,
    "content": "Cho dãy số $(u_n)$ biết $u_n = 2n + 3, \\forall n \\in \\mathbb{N}^*$.",
    "options": [
      {"id": "a", "text": "Dãy số $(u_n)$ bị chặn dưới."},
      {"id": "b", "text": "Dãy số $(u_n)$ bị chặn trên."},
      {"id": "c", "text": "Dãy số $(u_n)$ là dãy tăng."},
      {"id": "d", "text": "Dãy số $(u_n)$ là cấp số cộng."}
    ],
    "correct_answer": {"a": true, "b": false, "c": true, "d": true},
    "explanation": "a) ... -> Đúng.\\n\\nb) ... -> Sai.\\n\\nc) ... -> Đúng.\\n\\nd) ... -> Đúng."
  },
  {
    "type": "mcq",
    "level": "Nhận biết",
    "points": 6,
    "content": "Nội dung câu hỏi trắc nghiệm 4 lựa chọn...",
    "options": [
      {"id": "A", "text": "Phương án A"},
      {"id": "B", "text": "Phương án B"},
      {"id": "C", "text": "Phương án C"},
      {"id": "D", "text": "Phương án D"}
    ],
    "correct_answer": "A",
    "explanation": "Giải thích chi tiết..."
  },
  {
    "type": "matching",
    "level": "Thông hiểu",
    "points": 6,
    "content": "Cho hàm số $y = f(x)$ có bảng biến thiên... Ghép mỗi nội dung ở cột bên trái với một nội dung ở cột bên phải thành nội dung đúng.",
    "options": {
      "left": [
        {"id": "1", "text": "Hàm số $f(x)$ đạt cực đại tại điểm $x_{cd} =$"},
        {"id": "2", "text": "Hàm số $f(x)$ đạt cực tiểu tại điểm $x_{ct} =$"},
        {"id": "3", "text": "Giá trị cực đại của hàm số $f(x)$ là $y_{cd} =$"},
        {"id": "4", "text": "Giá trị cực tiểu của hàm số $f(x)$ là $y_{ct} =$"}
      ],
      "right": [
        {"id": "A", "text": "$-1$"},
        {"id": "B", "text": "$-26$"},
        {"id": "C", "text": "$6$"},
        {"id": "D", "text": "$-2$"},
        {"id": "E", "text": "$-19$"},
        {"id": "F", "text": "$3$"}
      ]
    },
    "correct_answer": {"1": "A", "2": "F", "3": "C", "4": "B"},
    "explanation": "Ý 1 ghép A vì ...\\n\\nÝ 2 ghép F vì ...\\n\\nÝ 3 ghép C vì ...\\n\\nÝ 4 ghép B vì ..."
  },
  {
    "type": "saq",
    "level": "Vận dụng",
    "points": 6,
    "content": "Nội dung câu hỏi trả lời ngắn...",
    "options": [],
    "correct_answer": "10,5",
    "explanation": "Bước 1: ...\\n\\nVậy đáp án là: 10,5"
  }
]

YÊU CẦU ĐẦU RA: CHỈ TRẢ VỀ DUY NHẤT MẢNG JSON HỢP LỆ (bắt đầu bằng [ và kết thúc bằng ]), không thêm văn bản thừa.

ĐỀ THI VÀ ĐÁP ÁN V-SAT:
[DÁN NỘI DUNG ĐỀ THI VÀ BẢNG ĐÁP ÁN VÀO ĐÂY]`;

export interface QuestionData {
  id?: string;
  type: QuestionType;
  level: 'Nhận biết' | 'Thông hiểu' | 'Vận dụng' | 'Vận dụng cao';
  content: string;
  options: any;
  correct_answer: any;
  explanation: string;
  points?: number;
}

interface ExamEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  exam: any;
  initialQuestions: any[];
  onSave: (examData: any, questionsData: QuestionData[]) => Promise<void>;
  lessonTitle?: string;
  subjectName?: string;
}

export const getDefaultQuestionPoints = (type: QuestionType): number => {
  if (type === 'tf' || type === 'matching') return 1.0;
  if (type === 'saq') return 0.5;
  return 0.25;
};

export default function ExamEditorModal({
  isOpen,
  onClose,
  exam,
  initialQuestions,
  onSave,
  lessonTitle,
  subjectName
}: ExamEditorModalProps) {
  const [examTitle, setExamTitle] = useState(exam?.title || 'Bài tập luyện tập theo bài');
  const [examDuration, setExamDuration] = useState<number>(exam?.duration_minutes || 15);
  const [examType, setExamType] = useState<string>(exam?.exam_type || 'lesson');
  
  // Danh sách câu hỏi
  const [questions, setQuestions] = useState<QuestionData[]>(() => {
    if (initialQuestions && initialQuestions.length > 0) {
      return initialQuestions.map((q, idx) => {
        let qType: QuestionType = q.question_type || q.type || 'mcq';
        let rawOpts = q.options;
        if (typeof rawOpts === 'string') {
          try { rawOpts = parseAndRepairJson(rawOpts); } catch (e) {}
        }

        // Nhận diện dạng matching nếu options có { left, right }, mảng có side, hoặc correct_answer dạng {"1":"A",...}
        if (
          qType === 'matching' ||
          isMatchingOptionsData(rawOpts) ||
          isMatchingAnswerData(q.correct_answer)
        ) {
          qType = 'matching';
          const mOpts = parseMatchingOptions(rawOpts);
          const mCa = parseMatchingAnswer(q.correct_answer);
          const rawPt = q.points !== undefined && q.points !== null && !isNaN(Number(q.points))
            ? Number(q.points)
            : (q.point !== undefined ? Number(q.point) : (q.score !== undefined ? Number(q.score) : getDefaultQuestionPoints('matching')));
          return {
            id: q.id || `temp-${idx}`,
            type: 'matching',
            level: q.level || 'Thông hiểu',
            content: q.content || '',
            points: rawPt,
            options: mOpts.left.length > 0 || mOpts.right.length > 0 ? mOpts : {
              left: [
                { id: '1', text: '' },
                { id: '2', text: '' },
                { id: '3', text: '' },
                { id: '4', text: '' }
              ],
              right: [
                { id: 'A', text: '' },
                { id: 'B', text: '' },
                { id: 'C', text: '' },
                { id: 'D', text: '' },
                { id: 'E', text: '' }
              ]
            },
            correct_answer: mCa,
            explanation: q.explanation || ''
          };
        }

        let parsedOptions = Array.isArray(rawOpts) ? rawOpts : [];

        // Tự động suy luận dạng câu hỏi nếu chưa rõ
        const contentLower = (q.content || '').toLowerCase();
        if (
          contentLower.includes('đúng hoặc sai') || 
          contentLower.includes('đúng sai') || 
          contentLower.includes('tính đúng/sai') || 
          contentLower.includes('tính đúng sai') || 
          contentLower.includes('xét tính đúng') ||
          contentLower.includes('mệnh đề sau')
        ) {
          qType = 'tf';
        } else if (typeof q.correct_answer === 'object' && q.correct_answer !== null && !Array.isArray(q.correct_answer)) {
          qType = 'tf';
        } else if (parsedOptions.length === 0 && qType !== 'tf') {
          qType = 'saq';
        }

        const isTf = qType === 'tf';
        const defaultKeys = isTf ? ['a', 'b', 'c', 'd'] : ['A', 'B', 'C', 'D'];

        if (parsedOptions.length > 0) {
          parsedOptions = parsedOptions.map((opt: any, optIdx: number) => {
            if (typeof opt === 'object' && opt !== null) {
              return {
                id: isTf ? String(opt.id || defaultKeys[optIdx] || String(optIdx + 1)).toLowerCase() : String(opt.id || defaultKeys[optIdx] || String(optIdx + 1)).toUpperCase(),
                text: String(opt.text || opt.content || '')
              };
            }
            return {
              id: defaultKeys[optIdx] || String(optIdx + 1),
              text: String(opt)
            };
          });
        }

        let ca = q.correct_answer;
        if (qType === 'mcq') {
          if (q.correct_option_index !== undefined && q.correct_option_index !== null) {
            ca = ['A', 'B', 'C', 'D'][q.correct_option_index] || 'A';
          }
          if (!ca || typeof ca !== 'string') ca = 'A';
        } else if (qType === 'tf') {
          if (!ca || typeof ca !== 'object' || Array.isArray(ca)) {
            ca = { a: true, b: false, c: true, d: false };
          }
        } else if (qType === 'saq') {
          if (ca === undefined || ca === null) ca = '';
          else ca = String(ca).trim().replace(/^([+-]?\d+)\.(\d+)$/, '$1,$2');
        }

        const rawPt = q.points !== undefined && q.points !== null && !isNaN(Number(q.points))
          ? Number(q.points)
          : (q.point !== undefined ? Number(q.point) : (q.score !== undefined ? Number(q.score) : getDefaultQuestionPoints(qType)));

        return {
          id: q.id || `temp-${idx}`,
          type: qType,
          level: q.level || (qType === 'saq' ? 'Vận dụng' : qType === 'tf' ? 'Thông hiểu' : 'Nhận biết'),
          content: q.content || '',
          points: rawPt,
          options: qType === 'saq' ? [] : (parsedOptions.length > 0 ? parsedOptions : isTf ? [
            { id: 'a', text: '' },
            { id: 'b', text: '' },
            { id: 'c', text: '' },
            { id: 'd', text: '' }
          ] : [
            { id: 'A', text: '' },
            { id: 'B', text: '' },
            { id: 'C', text: '' },
            { id: 'D', text: '' }
          ]),
          correct_answer: ca,
          explanation: q.explanation || ''
        };
      });
    }

    // Mặc định tạo sẵn 1 câu hỏi trống
    return [{
      id: 'temp-0',
      type: 'mcq',
      level: 'Nhận biết',
      points: 0.25,
      content: '',
      options: [
        { id: 'A', text: '' },
        { id: 'B', text: '' },
        { id: 'C', text: '' },
        { id: 'D', text: '' }
      ],
      correct_answer: 'A',
      explanation: ''
    }];
  });

  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [promptMode, setPromptMode] = useState<'bgd2026' | 'vsat'>(() =>
    (exam?.exam_type === 'vsat' || (exam?.title || '').toLowerCase().includes('vsat') || (exam?.title || '').toLowerCase().includes('v-sat'))
      ? 'vsat'
      : 'bgd2026'
  );
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [aiBatchImages, setAiBatchImages] = useState<{ id: string; url: string; name: string }[]>([]);
  const [isUploadingBatchImages, setIsUploadingBatchImages] = useState(false);

  // Modal Phân Bổ & Chia Điểm
  const [showPointModal, setShowPointModal] = useState(false);
  const [pointModalTab, setPointModalTab] = useState<'auto' | 'manual'>('auto');
  const [autoModeType, setAutoModeType] = useState<'bgd' | 'equal' | 'type' | 'level'>('bgd');
  const [targetTotalScore, setTargetTotalScore] = useState<number>(10);
  const [customTypePoints, setCustomTypePoints] = useState({
    mcq: 0.25,
    tf: 1.0,
    saq: 0.5,
    matching: 1.0
  });
  const [customLevelPoints, setCustomLevelPoints] = useState({
    'Nhận biết': 0.25,
    'Thông hiểu': 0.5,
    'Vận dụng': 0.75,
    'Vận dụng cao': 1.0
  });
  const [batchPointInput, setBatchPointInput] = useState<number>(0.25);

  // Hidden File Input Refs
  const questionImageInputRef = useRef<HTMLInputElement>(null);
  const explanationImageInputRef = useRef<HTMLInputElement>(null);
  const optionImageInputRef = useRef<HTMLInputElement>(null);
  const aiBatchImageInputRef = useRef<HTMLInputElement>(null);
  const targetOptionIdxRef = useRef<number>(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (examType === 'vsat' || (examTitle || '').toLowerCase().includes('vsat') || (examTitle || '').toLowerCase().includes('v-sat')) {
      setPromptMode('vsat');
    }
  }, [examType, examTitle]);

  if (!isOpen || !mounted) return null;

  const currentQ = questions[activeQuestionIdx] || questions[0];

  // Tính toán thống kê điểm số
  const totalExamPoints = Math.round(
    questions.reduce((sum, q) => sum + (q.points !== undefined && !isNaN(Number(q.points)) ? Number(q.points) : getDefaultQuestionPoints(q.type)), 0) * 100
  ) / 100;

  const mcqCount = questions.filter(q => q.type === 'mcq').length;
  const tfCount = questions.filter(q => q.type === 'tf').length;
  const saqCount = questions.filter(q => q.type === 'saq').length;
  const matchingCount = questions.filter(q => q.type === 'matching').length;

  const handleUpdateCurrentQ = (field: keyof QuestionData, value: any) => {
    setQuestions(prev => {
      const next = [...prev];
      if (next[activeQuestionIdx]) {
        next[activeQuestionIdx] = { ...next[activeQuestionIdx], [field]: value };
      }
      return next;
    });
  };

  const handleAddQuestion = () => {
    const newQ: QuestionData = {
      id: `temp-${Date.now()}`,
      type: 'mcq',
      level: 'Nhận biết',
      points: examType === 'vsat' ? 6 : 0.25,
      content: '',
      options: [
        { id: 'A', text: '' },
        { id: 'B', text: '' },
        { id: 'C', text: '' },
        { id: 'D', text: '' }
      ],
      correct_answer: 'A',
      explanation: ''
    };
    setQuestions(prev => [...prev, newQ]);
    setActiveQuestionIdx(questions.length);
  };

  // =========================================================================
  // CÁC HÀM XỬ LÝ CHIA ĐIỂM TỰ ĐỘNG & THỦ CÔNG
  // =========================================================================

  // 1. Chia đều theo thang điểm tổng
  const handleAutoDistributeEqual = (targetTotal: number = targetTotalScore) => {
    if (questions.length === 0) return;
    const ptPerQ = Math.round((targetTotal / questions.length) * 100) / 100;
    setQuestions(prev => prev.map(q => ({ ...q, points: ptPerQ })));
  };

  // 2. Cấu trúc chuẩn Bộ GD&ĐT 2026
  const handleApplyBgdPreset = () => {
    setQuestions(prev => prev.map(q => ({
      ...q,
      points: getDefaultQuestionPoints(q.type)
    })));
  };

  // 3. Tùy chỉnh theo từng dạng câu hỏi (MCQ / TF / SAQ)
  const handleApplyCustomTypePoints = () => {
    setQuestions(prev => prev.map(q => ({
      ...q,
      points: customTypePoints[q.type] !== undefined ? Number(customTypePoints[q.type]) : getDefaultQuestionPoints(q.type)
    })));
  };

  // 4. Tùy chỉnh theo Mức độ nhận thức (Bloom Levels)
  const handleApplyCustomLevelPoints = () => {
    setQuestions(prev => prev.map(q => ({
      ...q,
      points: customLevelPoints[q.level] !== undefined ? Number(customLevelPoints[q.level]) : 0.25
    })));
  };

  // 5. Cân đối làm tròn về đúng 10.0 điểm
  const handleBalancePoints = (target: number = 10) => {
    if (questions.length === 0) return;
    const currentTotal = questions.reduce((s, q) => s + (Number(q.points) || getDefaultQuestionPoints(q.type)), 0);
    const diff = Math.round((target - currentTotal) * 100) / 100;
    if (Math.abs(diff) < 0.001) {
      alert('Tổng điểm của đề thi đã chính xác bằng ' + target + ' điểm!');
      return;
    }
    setQuestions(prev => {
      const next = [...prev];
      const lastIdx = next.length - 1;
      const curLastPt = Number(next[lastIdx].points) || getDefaultQuestionPoints(next[lastIdx].type);
      const newLastPt = Math.max(0.05, Math.round((curLastPt + diff) * 100) / 100);
      next[lastIdx] = { ...next[lastIdx], points: newLastPt };
      return next;
    });
  };

  // 6. Gán điểm nhanh cho toàn bộ câu thuộc một dạng câu hỏi
  const handleSetPointsByType = (targetType: QuestionType, pt: number) => {
    setQuestions(prev => prev.map(q => q.type === targetType ? { ...q, points: pt } : q));
  };

  // 7. Gán điểm hàng loạt cho tất cả câu
  const handleSetAllPoints = (pt: number) => {
    setQuestions(prev => prev.map(q => ({ ...q, points: pt })));
  };

  // 8. Cập nhật điểm cho câu hỏi cụ thể
  const handleUpdateQuestionPoint = (idx: number, pt: number) => {
    setQuestions(prev => {
      const next = [...prev];
      if (next[idx]) {
        next[idx] = { ...next[idx], points: Math.max(0, pt) };
      }
      return next;
    });
  };

  // 1. Tải ảnh cho Câu hỏi
  const handleQuestionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingImage(true);
    try {
      const imgUrl = await uploadImageToCloudinary(file, 'fprep_exams', true);
      const imgMarkdown = `![Hình vẽ đề bài](${imgUrl})`;
      const updatedText = insertImageIntoText(currentQ.content || '', imgMarkdown, 'Hình vẽ đề bài');
      handleUpdateCurrentQ('content', updatedText);
    } catch (err: any) {
      alert('Không thể tải ảnh lên Cloudinary: ' + err.message);
    } finally {
      setIsUploadingImage(false);
      if (questionImageInputRef.current) questionImageInputRef.current.value = '';
    }
  };

  // 2. Tải ảnh cho Từng phương án
  const handleTriggerOptionImage = (idx: number) => {
    targetOptionIdxRef.current = idx;
    optionImageInputRef.current?.click();
  };

  const handleOptionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetIdx = targetOptionIdxRef.current;
    setIsUploadingImage(true);
    try {
      const imgUrl = await uploadImageToCloudinary(file, 'fprep_exams', true);
      const optTag = currentQ.options[targetIdx]?.id || ['A', 'B', 'C', 'D'][targetIdx] || 'Đáp án';
      const imgMarkdown = `![Hình ${optTag}](${imgUrl})`;
      const newOpts = [...currentQ.options];
      const curText = newOpts[targetIdx]?.text || '';
      const updatedText = insertImageIntoText(curText, imgMarkdown, `Hình ${optTag}`);
      newOpts[targetIdx] = { 
        id: newOpts[targetIdx]?.id || optTag, 
        text: updatedText
      };
      handleUpdateCurrentQ('options', newOpts);
    } catch (err: any) {
      alert('Không thể tải ảnh đáp án lên Cloudinary: ' + err.message);
    } finally {
      setIsUploadingImage(false);
      if (optionImageInputRef.current) optionImageInputRef.current.value = '';
    }
  };

  // 3. Tải ảnh cho Lời giải
  const handleExplanationImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingImage(true);
    try {
      const imgUrl = await uploadImageToCloudinary(file, 'fprep_exams', true);
      const imgMarkdown = `![Hình vẽ lời giải](${imgUrl})`;
      const updatedText = insertImageIntoText(currentQ.explanation || '', imgMarkdown, 'Hình vẽ lời giải');
      handleUpdateCurrentQ('explanation', updatedText);
    } catch (err: any) {
      alert('Không thể tải ảnh lời giải lên Cloudinary: ' + err.message);
    } finally {
      setIsUploadingImage(false);
      if (explanationImageInputRef.current) explanationImageInputRef.current.value = '';
    }
  };

  // 4. Xử lý dán ảnh từ Clipboard (Ctrl + V) trực tiếp vào textarea / input
  // Tự động thay thế vị trí giữ chỗ [Hình vẽ], [Hình minh họa], [Đồ thị], [Bảng biến thiên]
  const insertImageIntoText = (currentText: string, imgMarkdown: string, defaultLabel: string): string => {
    let text = currentText || '';
    
    // Tìm các vị trí placeholder thường gặp do AI sinh ra hoặc giáo viên ghi chú:
    // [Hình vẽ], [Hình minh họa], [Đồ thị], [Bảng biến thiên], [Hình 1], [Hình 2], [Hình vẽ câu ...], (Hình vẽ)...
    const placeholderRegex = /\[(?:Hình vẽ|Hình minh họa|Đồ thị|Bảng biến thiên|Bảng số liệu|Hình ảnh|Hình \d+|Hình vẽ câu \d+)\]|\((?:Hình vẽ|Đồ thị|Bảng biến thiên)\)/i;
    
    if (placeholderRegex.test(text)) {
      // Thay thế chính xác vị trí placeholder đầu tiên tìm thấy
      return text.replace(placeholderRegex, `\n\n${imgMarkdown.trim()}\n\n`).trim();
    }
    
    // Nếu không có placeholder cụ thể:
    // Tự động chèn xuống dòng cuối cùng một cách hợp lý
    return text.trim() ? `${text.trim()}\n\n${imgMarkdown.trim()}\n` : `${imgMarkdown.trim()}\n`;
  };

  const handlePasteImage = async (field: 'content' | 'explanation', file: File) => {
    setIsUploadingImage(true);
    try {
      const imgUrl = await uploadImageToCloudinary(file, 'fprep_exams', true);
      const label = field === 'content' ? 'Hình vẽ đề bài' : 'Hình vẽ lời giải';
      const imgMarkdown = `![${label}](${imgUrl})`;
      
      const updatedText = insertImageIntoText(currentQ[field] || '', imgMarkdown, label);
      handleUpdateCurrentQ(field, updatedText);
    } catch (err: any) {
      alert('Không thể tải ảnh từ Clipboard lên Cloudinary: ' + err.message);
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handlePasteImageOption = async (optIdx: number, file: File) => {
    setIsUploadingImage(true);
    try {
      const imgUrl = await uploadImageToCloudinary(file, 'fprep_exams', true);
      const optTag = currentQ.options[optIdx]?.id || ['A', 'B', 'C', 'D'][optIdx] || 'Đáp án';
      const imgMarkdown = `![Hình ${optTag}](${imgUrl})`;
      const newOpts = [...currentQ.options];
      const curText = newOpts[optIdx]?.text || '';
      
      const updatedText = insertImageIntoText(curText, imgMarkdown, `Hình ${optTag}`);
      newOpts[optIdx] = { 
        id: newOpts[optIdx]?.id || optTag, 
        text: updatedText
      };
      handleUpdateCurrentQ('options', newOpts);
    } catch (err: any) {
      alert('Không thể tải ảnh phương án lên Cloudinary: ' + err.message);
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleDeleteQuestion = (idx: number) => {
    if (questions.length <= 1) {
      alert('Đề thi phải có ít nhất 1 câu hỏi!');
      return;
    }
    setQuestions(prev => prev.filter((_, i) => i !== idx));
    if (activeQuestionIdx >= idx && activeQuestionIdx > 0) {
      setActiveQuestionIdx(activeQuestionIdx - 1);
    }
  };

  const handleBatchAiImageFiles = async (files: File[]) => {
    const imageFiles = files.filter(f => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    setIsUploadingBatchImages(true);
    try {
      const uploaded: { id: string; url: string; name: string }[] = [];
      for (const file of imageFiles) {
        const url = await uploadImageToCloudinary(file, 'fprep_exams', true);
        uploaded.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url,
          name: file.name || `Hinh-${aiBatchImages.length + uploaded.length + 1}`
        });
      }
      setAiBatchImages(prev => [...prev, ...uploaded]);
    } catch (err: any) {
      alert('Không thể tải ảnh lên Cloudinary: ' + (err?.message || 'Lỗi không xác định'));
    } finally {
      setIsUploadingBatchImages(false);
    }
  };

  const handleBatchAiImageInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      await handleBatchAiImageFiles(files);
    }
    if (aiBatchImageInputRef.current) aiBatchImageInputRef.current.value = '';
  };

  const handleBatchAiImagePaste = async (e: React.ClipboardEvent) => {
    const pastedFile = getImageFromClipboardEvent(e);
    if (pastedFile) {
      e.preventDefault();
      await handleBatchAiImageFiles([pastedFile]);
    }
  };

  const handleCopyPrompt = () => {
    const basePrompt = promptMode === 'vsat' ? AI_PROMPT_VSAT : AI_PROMPT_FPREP;
    let promptText = basePrompt;
    if (aiBatchImages.length > 0) {
      const imageLines = aiBatchImages
        .map((img, i) => `- Ảnh ${i + 1}: ![Hình vẽ đề bài](${img.url})`)
        .join('\n');
      promptText = `${basePrompt}\n\nDANH SÁCH HÌNH ẢNH ĐÃ TẢI LÊN SẴN (HÃY CHÈN ĐÚNG CÚ PHÁP MARKDOWN DƯỚI ĐÂY VÀO VỊ TRÍ TƯƠNG ỨNG TRONG "content", "options" HOẶC "explanation", KHÔNG DÙNG PLACEHOLDER [Hình vẽ] NỮA):\n${imageLines}`;
    }
    navigator.clipboard.writeText(promptText);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2500);
  };

  const handleImportJson = () => {
    if (!jsonInput.trim()) {
      alert('Vui lòng dán chuỗi JSON vào ô nhập liệu!');
      return;
    }

    try {
      let parsed = parseAndRepairJson<any>(jsonInput);

      // 1. Tự động nhận diện nếu dữ liệu được bọc trong object wrapper hoặc object theo số thứ tự câu
      if (parsed && !Array.isArray(parsed)) {
        if (Array.isArray(parsed.questions)) {
          parsed = parsed.questions;
        } else if (Array.isArray(parsed.data)) {
          parsed = parsed.data;
        } else if (parsed.exam && Array.isArray(parsed.exam.questions)) {
          parsed = parsed.exam.questions;
        } else {
          // Kiểm tra xem object có dạng { "1": {...}, "2": {...} } hoặc { "cau1": {...}, "cau2": {...} } không
          const keys = Object.keys(parsed);
          const hasNumericKeys = keys.length > 1 && keys.every(k => /^(?:c[aâ]u\s*)?\d+$/i.test(k.trim()));
          if (hasNumericKeys) {
            keys.sort((a, b) => {
              const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
              const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
              return numA - numB;
            });
            parsed = keys.map(k => parsed[k]);
          } else if (parsed.content || parsed.type || parsed.options) {
            parsed = [parsed];
          }
        }
      }

      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error('Dữ liệu sau khi xử lý phải là một danh sách các câu hỏi!');
      }

      // 2. BẢO TOÀN CHÍNH XÁC 100% THỨ TỰ CÂU HỎI NHƯ ĐỀ GỐC (Câu 1 -> Câu 2 -> ... -> Câu N)
      // Nếu các phần tử có trường thứ tự rõ ràng (question_number, order_index, number, cau, index...)
      // thì sắp xếp đúng trật tự tăng dần để không bao giờ bị nhảy câu hay đảo lộn.
      const hasOrderField = parsed.length > 1 && parsed.some((item: any) => 
        item && typeof item === 'object' && (
          item.question_number !== undefined || item.order_index !== undefined || 
          item.order !== undefined || item.number !== undefined || 
          item.index !== undefined || item.cau !== undefined
        )
      );
      if (hasOrderField) {
        parsed.sort((a: any, b: any) => {
          const getOrder = (item: any) => {
            if (!item || typeof item !== 'object') return 0;
            const val = item.question_number ?? item.order_index ?? item.order ?? item.number ?? item.index ?? item.cau;
            if (val !== undefined && val !== null) {
              const num = typeof val === 'number' ? val : parseInt(String(val).replace(/\D/g, ''), 10);
              if (!isNaN(num) && num > 0) return num;
            }
            return 0;
          };
          const orderA = getOrder(a);
          const orderB = getOrder(b);
          if (orderA > 0 && orderB > 0) return orderA - orderB;
          return 0; // Giữ nguyên thứ tự ban đầu nếu không có số thứ tự
        });
      }

      let batchImgCursor = 0;
      const replaceImagePlaceholders = (text: string, label: string = 'Hình vẽ đề bài'): string => {
        if (!text) return text;
        // 1. Chuyển placeholder có sẵn link ảnh [Hình vẽ: https://...] thành Markdown ảnh chuẩn
        let out = text.replace(/\[(?:Hình vẽ|Đồ thị|Bảng biến thiên|Ảnh minh họa)[^\]]*?(https?:\/\/[^\s\]\)]+)[^\]]*\]/gi, (_m, url) => {
          return `![${label}](${url})`;
        });
        // 2. Chuyển link ảnh Cloudinary trần (chưa nằm trong ![...](...)) thành Markdown ảnh chuẩn
        out = out.replace(/(?<!\]\()(https?:\/\/res\.cloudinary\.com\/[^\s\)"'<>]+\.(?:webp|png|jpe?g|gif|svg))/gi, (url) => {
          return `![${label}](${url})`;
        });
        // 3. Tự động thay thế lần lượt các placeholder [Hình vẽ...], [Đồ thị...], [Bảng biến thiên...] bằng ảnh đã tải sẵn
        if (aiBatchImages.length > 0) {
          out = out.replace(/\[(?:Hình vẽ|Đồ thị[^\]]*|Bảng biến thiên[^\]]*|Ảnh minh họa[^\]]*)(?::[^\]]*)?\]/gi, (match) => {
            if (batchImgCursor < aiBatchImages.length) {
              const imgUrl = aiBatchImages[batchImgCursor++].url;
              return `![${label}](${imgUrl})`;
            }
            return match;
          });
        }
        return out;
      };

      const enforceDfracAndMath = (str: any, label: string = 'Hình vẽ đề bài'): string => {
        if (!str || typeof str !== 'string') return String(str || '');
        const normalized = fixDoubleEscapedLatex(str)
          .replace(/(\$\$[^\$]+\$\$|\$[^\$]+\$)/g, (m) => m.replace(/\\+_/g, '_'))
          .replace(/\\frac\b/g, '\\dfrac')
          .replace(/(?<![a-zA-Z])(?:\\+lim|(?<!\\)lim|\\(?:mathrm|text)\{lim\})\s*(?:\\(?:no)?limits\s*)?(?=[_^])/g, '\\lim\\limits')
          .replace(/\\ne\b/g, '\\neq')
          .replace(/\\not\s*=/g, '\\neq')
          .replace(/\s*\/\s*=\s*/g, ' \\neq ')
          .replace(/\s*!=\s*/g, ' \\neq ')
          .replace(/\s*<>\s*/g, ' \\neq ')
          .replace(/\\{2,}overrightarrow/g, '\\overrightarrow')
          .replace(/\\+vec\{([^}]+)\}/g, '\\overrightarrow{$1}')
          .replace(/\\+vec\s*([a-zA-Z0-9])/g, '\\overrightarrow{$1}');
        return replaceImagePlaceholders(normalized, label);
      };

      const formattedQuestions: QuestionData[] = parsed.map((item: any, idx: number) => {
        const rawTypeStr = String(item.type || item.question_type || 'mcq').toLowerCase().trim();
        let qType: QuestionType =
          rawTypeStr === 'matching' || rawTypeStr === 'match' || rawTypeStr === 'ghep_cap' || rawTypeStr === 'ghép cặp' || rawTypeStr === 'ghép nối'
            ? 'matching'
            : rawTypeStr === 'tf' || rawTypeStr === 'saq'
              ? rawTypeStr
              : 'mcq';

        let rawContent = String(item.content || '').trim();
        // Bóc tách bỏ phần đáp án/lời giải thừa bị dính ở cuối content (nếu AI dán nhầm vào)
        rawContent = rawContent.replace(/(?:\n|^)\s*(?:Đáp án|ĐÁP ÁN|Key|LỜI GIẢI|Lời giải|Hướng dẫn giải)\s*[:.-]\s*[\s\S]*$/i, '').trim();

        // Xử lý riêng cho câu hỏi GHÉP CẶP (matching)
        const rawOptionsObj = item.options;
        const isMatchingShape =
          qType === 'matching' ||
          isMatchingOptionsData(rawOptionsObj) ||
          isMatchingAnswerData(item.correct_answer) ||
          (Array.isArray(item.left) && Array.isArray(item.right));

        if (isMatchingShape) {
          const sourceMatching = isMatchingOptionsData(rawOptionsObj)
            ? rawOptionsObj
            : (rawOptionsObj && typeof rawOptionsObj === 'object' && !Array.isArray(rawOptionsObj))
              ? rawOptionsObj
              : { left: item.left || [], right: item.right || [] };
          const mOpts = parseMatchingOptions(sourceMatching);
          const cleanLeft = mOpts.left.map(o => ({
            id: o.id,
            text: enforceDfracAndMath(o.text.replace(/^\d+[\.\)\:\-]\s*/, '').trim())
          }));
          const cleanRight = mOpts.right.map(o => ({
            id: o.id,
            text: enforceDfracAndMath(o.text.replace(/^[A-Z][\.\)\:\-]\s*/i, '').trim())
          }));
          const mCa = parseMatchingAnswer(item.correct_answer);
          const defaultPt = (examType === 'vsat' || promptMode === 'vsat') ? 6 : getDefaultQuestionPoints('matching');
          const parsedPt = item.points !== undefined && item.points !== null && !isNaN(Number(item.points))
            ? Number(item.points)
            : (item.point !== undefined ? Number(item.point) : (item.score !== undefined ? Number(item.score) : defaultPt));

          return {
            id: `imported-${idx}`,
            type: 'matching',
            level: item.level || 'Thông hiểu',
            content: enforceDfracAndMath(rawContent),
            points: parsedPt,
            options: { left: cleanLeft, right: cleanRight },
            correct_answer: mCa,
            explanation: enforceDfracAndMath(cleanMathContent(item.explanation || ''))
          };
        }

        let opts = Array.isArray(item.options) ? item.options : [];
        
        // Tự động suy luận dạng câu hỏi
        const contentLower = rawContent.toLowerCase();
        if (
          contentLower.includes('đúng hoặc sai') || 
          contentLower.includes('đúng sai') || 
          contentLower.includes('tính đúng/sai') || 
          contentLower.includes('tính đúng sai') || 
          contentLower.includes('xét tính đúng') ||
          contentLower.includes('mệnh đề sau')
        ) {
          qType = 'tf';
        } else if (typeof item.correct_answer === 'object' && item.correct_answer !== null && !Array.isArray(item.correct_answer)) {
          qType = 'tf';
        } else if (opts.length === 0 && qType !== 'tf') {
          const hasOptionsInContent = /(?:^|\n)\s*[A-D][\.\)]\s+/i.test(rawContent);
          if (!hasOptionsInContent) {
            qType = 'saq';
          }
        }

        const isTf = qType === 'tf';
        const defaultKeys = isTf ? ['a', 'b', 'c', 'd'] : ['A', 'B', 'C', 'D'];

        // 3. TÁCH BẠCH TRIỆT ĐỂ CÂU HỎI VÀ ĐÁP ÁN (KHÔNG ĐỂ BỊ TRỘN LẪN):
        // 3.1. Nếu options rỗng mà trong content lại dính A. ... B. ... C. ... D. ...
        if (opts.length === 0 && qType === 'mcq') {
          const mcqRegex = /(?:^|\n)\s*([A-D])[\.\)]\s+([\s\S]*?)(?=(?:\n\s*[A-D][\.\)]\s+)|$)/gi;
          const extracted: { id: string; text: string }[] = [];
          let m: RegExpExecArray | null;
          while ((m = mcqRegex.exec(rawContent)) !== null) {
            extracted.push({
              id: m[1].toUpperCase(),
              text: m[2].trim()
            });
          }
          if (extracted.length >= 2) {
            opts = extracted;
            const firstOptIdx = rawContent.search(/(?:^|\n)\s*[A-D][\.\)]\s+/i);
            if (firstOptIdx !== -1) {
              rawContent = rawContent.slice(0, firstOptIdx).trim();
            }
          }
        } else if (opts.length >= 2 && qType === 'mcq') {
          // 3.2. Nếu options đã có, nhưng content VẪN BỊ DÍNH các phương án A. ... B. ... ở cuối
          const firstOptIdx = rawContent.search(/(?:\n|^)\s*[A-D][\.\)]\s+[\s\S]*?(?:\n\s*[B-D][\.\)]\s+)/i);
          if (firstOptIdx !== -1) {
            rawContent = rawContent.slice(0, firstOptIdx).trim();
          }
        }

        // Bóc tách bỏ phần đáp án/lời giải thừa bị dính ở cuối content (nếu AI dán nhầm vào)
        rawContent = rawContent.replace(/(?:\n|^)\s*(?:Đáp án|ĐÁP ÁN|Key|LỜI GIẢI|Lời giải|Hướng dẫn giải)\s*[:.-]\s*[\s\S]*$/i, '').trim();

        // 4. CHUẨN HÓA VÀ BẢO TOÀN THỨ TỰ PHƯƠNG ÁN (A, B, C, D hoặc a, b, c, d)
        let formattedOpts: { id: string; text: string }[] = [];
        if (qType !== 'saq') {
          if (opts.length > 0) {
            formattedOpts = opts.map((t: any, i: number) => {
              let id = defaultKeys[i];
              let text = '';
              if (typeof t === 'object' && t !== null) {
                id = isTf ? String(t.id || defaultKeys[i]).toLowerCase() : String(t.id || defaultKeys[i]).toUpperCase();
                text = String(t.text || t.content || '');
              } else {
                text = String(t || '');
              }
              // Gọt bỏ tiền tố "A. ", "A) ", "a. ", "a) " thừa
              text = text.replace(/^[A-Da-d][\.\)\:\-]\s*/, '').trim();
              return {
                id,
                text: enforceDfracAndMath(text)
              };
            });

            // Đảm bảo thứ tự options chuẩn A -> B -> C -> D hoặc a -> b -> c -> d
            formattedOpts.sort((a, b) => defaultKeys.indexOf(a.id) - defaultKeys.indexOf(b.id));
          } else {
            formattedOpts = defaultKeys.map(k => ({ id: k, text: '' }));
          }
        }

        let ca = item.correct_answer;
        if (qType === 'mcq') {
          if (!ca || typeof ca !== 'string') ca = 'A';
          else ca = String(ca).trim().toUpperCase();
        } else if (qType === 'tf') {
          if (!ca || typeof ca !== 'object' || Array.isArray(ca)) {
            ca = { a: true, b: false, c: true, d: false };
          }
        } else if (qType === 'saq') {
          if (ca === undefined || ca === null) ca = '';
          else ca = String(ca).trim().replace(/^([+-]?\d+)\.(\d+)$/, '$1,$2');
        }

        const defaultPt = (examType === 'vsat' || promptMode === 'vsat') ? 6 : getDefaultQuestionPoints(qType);
        const parsedPt = item.points !== undefined && item.points !== null && !isNaN(Number(item.points))
          ? Number(item.points)
          : (item.point !== undefined ? Number(item.point) : (item.score !== undefined ? Number(item.score) : defaultPt));

        return {
          id: `imported-${idx}`,
          type: qType,
          level: item.level || (qType === 'saq' ? 'Vận dụng' : qType === 'tf' ? 'Thông hiểu' : 'Nhận biết'),
          content: enforceDfracAndMath(rawContent),
          points: parsedPt,
          options: formattedOpts,
          correct_answer: ca,
          explanation: enforceDfracAndMath(cleanMathContent(item.explanation || ''))
        };
      });

      setQuestions(formattedQuestions);
      setActiveQuestionIdx(0);
      setShowAiModal(false);
      setJsonInput('');
      setAiBatchImages([]);
      alert(`Đã tự động chuẩn hóa, tách bạch câu hỏi - đáp án và nạp thành công ${formattedQuestions.length} câu hỏi theo đúng thứ tự đề gốc!`);
    } catch (err: any) {
      alert('Không thể tự động phân tích JSON: ' + err.message);
    }
  };

  const handleSaveExam = async () => {
    if (!examTitle.trim()) {
      alert('Vui lòng nhập tên đề thi!');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(
        {
          title: examTitle.trim(),
          duration_minutes: Number(examDuration),
          exam_type: examType
        },
        questions.map(q => {
          let ca = q.correct_answer;
          if (q.type === 'saq' && ca !== undefined && ca !== null) {
            ca = String(ca).trim().replace(/^([+-]?\d+)\.(\d+)$/, '$1,$2');
          }
          return {
            ...q,
            correct_answer: ca,
            points: q.points !== undefined && !isNaN(Number(q.points)) ? Number(q.points) : getDefaultQuestionPoints(q.type)
          };
        })
      );
      onClose();
    } catch (err: any) {
      alert('Lỗi lưu đề thi: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[999999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden">
      <div className="bg-card border border-border rounded-2xl w-full max-w-7xl h-[92vh] max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-fade-in">
        
        {/* =========================================================================
            1. HEADER MODAL (CỐ ĐỊNH TRÊN CÙNG)
            ========================================================================= */}
        <header className="px-5 py-3.5 border-b border-border bg-muted/20 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-muted-foreground font-semibold">
                <span className="text-primary font-bold">{lessonTitle ? `Bài học: ${lessonTitle}` : subjectName || 'Soạn Đề Thi'}</span>
                <span>•</span>
                <span>{questions.length} câu hỏi</span>
                <span>•</span>
                <span className={`font-bold ${Math.abs(totalExamPoints - 10) < 0.01 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                  Tổng: {totalExamPoints} đ
                </span>
              </div>
              <h3 className="font-bold text-base sm:text-lg text-foreground tracking-tight truncate m-0">
                Biên Soạn & Quản Lý Đề Thi / Luyện Tập
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Nút Mở Bộ Phân Bổ & Chia Điểm */}
            <button
              onClick={() => setShowPointModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors shadow-xs"
              title="Phân bổ và chia điểm tự động hoặc thủ công"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Chia Điểm ({totalExamPoints}đ)</span>
            </button>

            <button
              onClick={() => {
                if (examType === 'vsat' || (examTitle || '').toLowerCase().includes('vsat') || (examTitle || '').toLowerCase().includes('v-sat')) {
                  setPromptMode('vsat');
                }
                setShowAiModal(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-bold text-xs hover:opacity-90 transition-opacity shadow-xs"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Nhập AI / JSON</span>
            </button>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-xl border border-border flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              title="Đóng cửa sổ"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* =========================================================================
            2. CẤU HÌNH THÔNG TIN CHUNG CỦA ĐỀ THI & THANH ĐIỂM
            ========================================================================= */}
        <div className="px-5 py-3 border-b border-border bg-card grid gap-4 sm:grid-cols-12 text-xs shrink-0 items-center">
          <div className="sm:col-span-5 space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground">Tiêu đề đề thi / bài tập</label>
            <input
              type="text"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 font-bold text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
              placeholder="VD: Bài tập luyện tập: Tính đơn điệu..."
            />
          </div>

          <div className="sm:col-span-3 space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground">Phân loại đề</label>
            <select
              value={examType}
              onChange={(e) => {
                const nextType = e.target.value;
                setExamType(nextType);
                setPromptMode(nextType === 'vsat' ? 'vsat' : 'bgd2026');
              }}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 font-semibold text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="topic">Đề luyện theo chủ đề</option>
              <option value="regular">Kiểm tra thường xuyên</option>
              <option value="mid_term_1">Kiểm tra giữa kỳ 1</option>
              <option value="final_term_1">Kiểm tra cuối kỳ 1</option>
              <option value="mid_term_2">Kiểm tra giữa kỳ 2</option>
              <option value="final_term_2">Kiểm tra cuối kỳ 2</option>
              <option value="thptqg">Đề thi thử tốt nghiệp THPT</option>
              <option value="vsat">Kỳ thi VSAT</option>
              <option value="dgnl">Đánh giá Năng lực (ĐGNL / TSA)</option>
            </select>
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground">Thời lượng</label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                value={examDuration}
                onChange={(e) => setExamDuration(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-bold text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              <span className="font-bold text-muted-foreground text-xs shrink-0">phút</span>
            </div>
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground">Tổng điểm đề</label>
            <button
              onClick={() => setShowPointModal(true)}
              className={`w-full py-2 px-3 rounded-xl border font-black text-sm flex items-center justify-between transition-all ${
                Math.abs(totalExamPoints - (examType === 'vsat' ? 150 : 10)) < 0.01 
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20' 
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20'
              }`}
              title="Click để mở cấu hình chia điểm"
            >
              <span className="flex items-center gap-1">
                <Calculator className="h-4 w-4" /> {totalExamPoints} đ
              </span>
              <span className="text-[10px] font-bold underline opacity-80">Chia lại</span>
            </button>
          </div>
        </div>

        {/* =========================================================================
            3. WORKSPACE SOẠN CÂU HỎI (SPLIT VIEW CHI TIẾT & THÔNG THOÁNG)
            ========================================================================= */}
        <div className="flex-1 overflow-hidden grid md:grid-cols-12 min-h-0">
          
          {/* CỘT TRÁI: DANH SÁCH CÂU HỎI */}
          <aside className="md:col-span-4 lg:col-span-3.5 border-r border-border bg-muted/10 flex flex-col h-full overflow-hidden">
            <div className="p-3.5 border-b border-border/80 flex items-center justify-between gap-2 shrink-0 bg-card">
              <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-primary" /> Danh sách câu ({questions.length})
              </span>
              <button
                onClick={handleAddQuestion}
                className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1 shadow-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm câu
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {questions.map((q, idx) => {
                const isSelected = activeQuestionIdx === idx;
                const qPoint = q.points !== undefined && !isNaN(Number(q.points)) ? Number(q.points) : getDefaultQuestionPoints(q.type);

                return (
                  <div
                    key={q.id || idx}
                    onClick={() => setActiveQuestionIdx(idx)}
                    className={`p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-start justify-between gap-3 ${
                      isSelected 
                        ? 'bg-primary text-primary-foreground border-primary shadow-xs font-bold' 
                        : 'bg-card border-border hover:bg-muted/40 text-foreground'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'
                        }`}>
                          Câu {idx + 1}
                        </span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground'
                        }`}>
                          {q.type === 'mcq' ? 'Trắc nghiệm' : q.type === 'tf' ? 'Đúng/Sai' : q.type === 'matching' ? 'Ghép cặp' : 'Điền số'}
                        </span>
                        {/* Point Badge */}
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-black ${
                          isSelected ? 'bg-emerald-400/30 text-emerald-100' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                        }`}>
                          {qPoint} đ
                        </span>
                      </div>
                      <p className={`text-xs line-clamp-2 leading-relaxed m-0 ${isSelected ? 'text-white/95' : 'text-muted-foreground'}`}>
                        {q.content || '(Chưa nhập nội dung câu hỏi)'}
                      </p>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteQuestion(idx);
                      }}
                      className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                        isSelected 
                          ? 'text-white hover:bg-white/20' 
                          : 'text-muted-foreground hover:text-red-600 hover:bg-red-500/10'
                      }`}
                      title="Xóa câu hỏi này"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* CỘT PHẢI: TRÌNH SOẠN THẢO CÂU HỎI ĐANG CHỌN */}
          <main className="md:col-span-8 lg:col-span-8.5 p-5 sm:p-7 space-y-6 overflow-y-auto h-full bg-background">
            {currentQ && (
              <div className="space-y-6 max-w-4xl mx-auto animate-fade-in">
                
                {/* THANH CẤU HÌNH LOẠI CÂU HỎI, MỨC ĐỘ & ĐIỂM SỐ */}
                <div className="grid gap-4 sm:grid-cols-12 p-4 bg-muted/20 rounded-2xl border border-border">
                  {/* 1. Dạng câu hỏi */}
                  <div className="sm:col-span-5 space-y-1.5">
                    <label className="text-xs font-bold text-foreground">Dạng câu hỏi</label>
                    <select
                      value={currentQ.type}
                      onChange={(e) => {
                        const newType = e.target.value as any;
                        let newOpts = currentQ.options;
                        let newCa = currentQ.correct_answer;
                        if (newType === 'mcq') {
                          newOpts = [
                            { id: 'A', text: currentQ.options[0]?.text || '' },
                            { id: 'B', text: currentQ.options[1]?.text || '' },
                            { id: 'C', text: currentQ.options[2]?.text || '' },
                            { id: 'D', text: currentQ.options[3]?.text || '' }
                          ];
                          newCa = 'A';
                        } else if (newType === 'tf') {
                          newOpts = [
                            { id: 'a', text: currentQ.options[0]?.text || 'Ý a...' },
                            { id: 'b', text: currentQ.options[1]?.text || 'Ý b...' },
                            { id: 'c', text: currentQ.options[2]?.text || 'Ý c...' },
                            { id: 'd', text: currentQ.options[3]?.text || 'Ý d...' }
                          ];
                          newCa = { a: true, b: false, c: false, d: false };
                        } else if (newType === 'saq') {
                          newOpts = [];
                          newCa = '0';
                        } else if (newType === 'matching') {
                          newOpts = {
                            left: [
                              { id: '1', text: '' },
                              { id: '2', text: '' },
                              { id: '3', text: '' },
                              { id: '4', text: '' }
                            ],
                            right: [
                              { id: 'A', text: '' },
                              { id: 'B', text: '' },
                              { id: 'C', text: '' },
                              { id: 'D', text: '' },
                              { id: 'E', text: '' }
                            ]
                          };
                          newCa = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
                        }
                        handleUpdateCurrentQ('type', newType);
                        handleUpdateCurrentQ('options', newOpts);
                        handleUpdateCurrentQ('correct_answer', newCa);
                        if (currentQ.points === undefined || currentQ.points === getDefaultQuestionPoints(currentQ.type)) {
                          handleUpdateCurrentQ('points', getDefaultQuestionPoints(newType));
                        }
                      }}
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2 font-bold text-sm text-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="mcq">1. Trắc nghiệm 4 lựa chọn (MCQ)</option>
                      <option value="tf">2. Trắc nghiệm Đúng / Sai 4 ý (TF)</option>
                      <option value="saq">3. Trả lời ngắn (SAQ)</option>
                      <option value="matching">4. Ghép cặp 2 cột (V-SAT)</option>
                    </select>
                  </div>

                  {/* 2. Mức độ nhận thức */}
                  <div className="sm:col-span-3 space-y-1.5">
                    <label className="text-xs font-bold text-foreground">Mức độ nhận thức</label>
                    <select
                      value={currentQ.level}
                      onChange={(e) => handleUpdateCurrentQ('level', e.target.value)}
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2 font-semibold text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="Nhận biết">Nhận biết</option>
                      <option value="Thông hiểu">Thông hiểu</option>
                      <option value="Vận dụng">Vận dụng</option>
                      <option value="Vận dụng cao">Vận dụng cao</option>
                    </select>
                  </div>

                  {/* 3. Điểm số của câu hỏi này (Thủ công / Tùy chỉnh) */}
                  <div className="sm:col-span-4 space-y-1.5">
                    <label className="text-xs font-bold text-foreground flex items-center justify-between">
                      <span>Điểm câu này</span>
                      <span className="text-[10px] text-muted-foreground font-semibold">Thang điểm 10</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        step="0.05"
                        min="0"
                        max="10"
                        value={currentQ.points !== undefined && !isNaN(Number(currentQ.points)) ? Number(currentQ.points) : getDefaultQuestionPoints(currentQ.type)}
                        onChange={(e) => handleUpdateCurrentQ('points', Math.max(0, Number(e.target.value)))}
                        className="w-24 rounded-xl border border-border bg-card px-3 py-2 font-black text-sm text-emerald-600 dark:text-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                      {/* Nút chọn nhanh điểm */}
                      <div className="flex items-center gap-1">
                        {[0.25, 0.5, 1.0, 2.0].map(pt => (
                          <button
                            key={pt}
                            type="button"
                            onClick={() => handleUpdateCurrentQ('points', pt)}
                            className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                              (currentQ.points ?? getDefaultQuestionPoints(currentQ.type)) === pt
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-card border-border hover:bg-muted text-muted-foreground'
                            }`}
                          >
                            {pt}đ
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* NỘI DUNG CÂU HỎI */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-bold text-foreground">Nội dung câu hỏi</label>
                      <input 
                        type="file" 
                        ref={questionImageInputRef} 
                        accept="image/*" 
                        onChange={handleQuestionImageUpload} 
                        className="hidden" 
                      />
                      <button
                        type="button"
                        onClick={() => questionImageInputRef.current?.click()}
                        disabled={isUploadingImage}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs transition-colors"
                        title="Tải ảnh lên Cloudinary hoặc dán ảnh trực tiếp (Ctrl+V) vào ô nhập"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>{isUploadingImage ? 'Đang tải lên Cloudinary...' : 'Tải ảnh Cloudinary'}</span>
                      </button>
                    </div>

                    <span className="text-[11px] font-semibold text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-md">
                      Hỗ trợ LaTeX: <code className="text-primary font-mono">$...$</code> • Dán ảnh: <code className="text-primary font-mono">Ctrl + V</code>
                    </span>
                  </div>

                  <textarea
                    rows={3}
                    value={currentQ.content}
                    onChange={(e) => handleUpdateCurrentQ('content', e.target.value)}
                    onPaste={async (e) => {
                      const file = getImageFromClipboardEvent(e);
                      if (file) {
                        e.preventDefault();
                        await handlePasteImage('content', file);
                      }
                    }}
                    placeholder="Nhập nội dung đề bài... (Hỗ trợ $công thức toán$, dán ảnh trực tiếp Ctrl+V hoặc bấm 'Tải ảnh Cloudinary')"
                    className="w-full rounded-xl border border-border bg-card p-4 focus:outline-none focus:ring-2 focus:ring-primary/20 font-sans text-sm leading-relaxed text-foreground"
                  />
                  {currentQ.content && (
                    <div className="p-4 bg-muted/20 border border-border rounded-xl space-y-1">
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Xem trước câu hỏi:</span>
                      <div className="text-sm font-medium text-foreground">
                        <MathRenderer content={currentQ.content} />
                      </div>
                    </div>
                  )}
                </div>

                {/* 4 PHƯƠNG ÁN LỰA CHỌN (MCQ) */}
                {currentQ.type === 'mcq' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-foreground">
                        4 Phương án lựa chọn (Click chọn nút tròn để chỉ định đáp án đúng, click icon Ảnh để tải ảnh):
                      </label>
                      <input 
                        type="file" 
                        ref={optionImageInputRef} 
                        accept="image/*" 
                        onChange={handleOptionImageUpload} 
                        className="hidden" 
                      />
                    </div>
                    
                    <div className="grid gap-3">
                      {['A', 'B', 'C', 'D'].map((optId, optIdx) => {
                        const optText = currentQ.options[optIdx]?.text || '';
                        const isCorrect = String(currentQ.correct_answer).toUpperCase() === optId;

                        return (
                          <div
                            key={optId}
                            className={`p-3.5 rounded-2xl border transition-all flex flex-col gap-2 ${
                              isCorrect 
                                ? 'bg-emerald-500/10 border-emerald-500/40 ring-1 ring-emerald-500/30' 
                                : 'bg-card border-border hover:border-border/80'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <label className="flex items-center gap-2 cursor-pointer font-bold text-sm shrink-0 select-none">
                                <input
                                  type="radio"
                                  name={`correct-${activeQuestionIdx}`}
                                  checked={isCorrect}
                                  onChange={() => handleUpdateCurrentQ('correct_answer', optId)}
                                  className="h-4.5 w-4.5 text-emerald-600 focus:ring-emerald-500"
                                />
                                <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${
                                  isCorrect ? 'bg-emerald-600 text-white shadow-2xs' : 'bg-muted text-muted-foreground'
                                }`}>
                                  {optId}
                                </span>
                              </label>

                              <input
                                type="text"
                                value={optText}
                                onChange={(e) => {
                                  const newOpts = [...currentQ.options];
                                  newOpts[optIdx] = { id: optId, text: e.target.value };
                                  handleUpdateCurrentQ('options', newOpts);
                                }}
                                onPaste={async (e) => {
                                  const file = getImageFromClipboardEvent(e);
                                  if (file) {
                                    e.preventDefault();
                                    await handlePasteImageOption(optIdx, file);
                                  }
                                }}
                                placeholder={`Nhập nội dung phương án ${optId}... (hỗ trợ $công thức$, dán ảnh Ctrl+V hoặc bấm icon ảnh)`}
                                className="flex-1 rounded-xl border border-border bg-background px-3.5 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                              />

                              <button
                                type="button"
                                onClick={() => handleTriggerOptionImage(optIdx)}
                                className="p-2 rounded-xl border border-border bg-muted/40 hover:bg-primary/10 hover:text-primary text-muted-foreground transition-colors shrink-0"
                                title={`Tải ảnh Cloudinary cho phương án ${optId}`}
                              >
                                <ImageIcon className="h-4 w-4" />
                              </button>
                            </div>

                            {/* Preview KaTeX hoặc ảnh của từng phương án */}
                            {optText && (optText.includes('$') || optText.includes('![')) && (
                              <div className="pl-12 text-xs text-foreground/90 font-medium">
                                <MathRenderer content={optText} />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 4 Ý ĐÚNG / SAI (TF) */}
                {currentQ.type === 'tf' && (
                  <div className="space-y-3">
                    <label className="text-xs font-bold text-foreground">
                      4 Mệnh đề Đúng / Sai (a, b, c, d) - Có thể bấm icon Ảnh hoặc bấm Ctrl+V để dán ảnh:
                    </label>

                    <div className="grid gap-3">
                      {['a', 'b', 'c', 'd'].map((subId, subIdx) => {
                        const optText = currentQ.options[subIdx]?.text || '';
                        const currentTfAns = typeof currentQ.correct_answer === 'object' ? currentQ.correct_answer : {};
                        const isTrue = currentTfAns[subId] === true;

                        return (
                          <div key={subId} className="p-3.5 rounded-2xl border border-border bg-card flex flex-col gap-2">
                            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5">
                              <span className="w-7 h-7 rounded-lg bg-primary/10 text-primary font-bold text-xs flex items-center justify-center uppercase shrink-0">
                                {subId}
                              </span>

                              <input
                                type="text"
                                value={optText}
                                onChange={(e) => {
                                  const newOpts = [...currentQ.options];
                                  newOpts[subIdx] = { id: subId, text: e.target.value };
                                  handleUpdateCurrentQ('options', newOpts);
                                }}
                                onPaste={async (e) => {
                                  const file = getImageFromClipboardEvent(e);
                                  if (file) {
                                    e.preventDefault();
                                    await handlePasteImageOption(subIdx, file);
                                  }
                                }}
                                placeholder={`Nội dung ý ${subId}... (hỗ trợ $công thức$, dán ảnh Ctrl+V hoặc bấm icon ảnh)`}
                                className="flex-1 rounded-xl border border-border bg-background px-3.5 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 w-full"
                              />

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleTriggerOptionImage(subIdx)}
                                  className="p-2 rounded-xl border border-border bg-muted/40 hover:bg-primary/10 hover:text-primary text-muted-foreground transition-colors shrink-0"
                                  title={`Tải ảnh Cloudinary cho ý ${subId}`}
                                >
                                  <ImageIcon className="h-4 w-4" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    handleUpdateCurrentQ('correct_answer', {
                                      ...currentTfAns,
                                      [subId]: true
                                    });
                                  }}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                    isTrue ? 'bg-emerald-600 text-white shadow-xs' : 'bg-muted text-muted-foreground hover:bg-muted/80'
                                  }`}
                                >
                                  Đúng
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleUpdateCurrentQ('correct_answer', {
                                      ...currentTfAns,
                                      [subId]: false
                                    });
                                  }}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                    !isTrue ? 'bg-rose-600 text-white shadow-xs' : 'bg-muted text-muted-foreground hover:bg-muted/80'
                                  }`}
                                >
                                  Sai
                                </button>
                              </div>
                            </div>

                            {optText && (optText.includes('$') || optText.includes('![')) && (
                              <div className="pl-10 text-xs text-foreground/90 font-medium">
                                <MathRenderer content={optText} />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* GHÉP CẶP 2 CỘT (MATCHING - CHUẨN V-SAT) */}
                {currentQ.type === 'matching' && (() => {
                  const mOpts = parseMatchingOptions(currentQ.options);
                  const mCa = parseMatchingAnswer(currentQ.correct_answer);
                  const rightLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

                  const updateMatchingOpts = (nextLeft: { id: string; text: string }[], nextRight: { id: string; text: string }[]) => {
                    handleUpdateCurrentQ('options', { left: nextLeft, right: nextRight });
                  };

                  return (
                    <div className="space-y-4 bg-sky-500/5 p-4 rounded-2xl border border-sky-500/20">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-xs font-bold text-sky-700 dark:text-sky-300">
                          Cấu hình 2 cột Ghép cặp (Chuẩn V-SAT):
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const nextId = String(mOpts.left.length + 1);
                              updateMatchingOpts([...mOpts.left, { id: nextId, text: '' }], mOpts.right);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-sky-600 text-white font-bold text-[11px] hover:bg-sky-700 transition-colors"
                          >
                            + Thêm ý trái
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextId = rightLetters[mOpts.right.length] || String(mOpts.right.length + 1);
                              updateMatchingOpts(mOpts.left, [...mOpts.right, { id: nextId, text: '' }]);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold text-[11px] hover:bg-indigo-700 transition-colors"
                          >
                            + Thêm phương án phải
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Cột trái */}
                        <div className="space-y-2">
                          <span className="text-[11px] font-black uppercase text-muted-foreground block">
                            Cột trái (1, 2, 3, 4...)
                          </span>
                          {mOpts.left.map((item, lIdx) => (
                            <div key={item.id} className="flex items-center gap-2">
                              <span className="w-7 h-7 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300 font-black text-xs flex items-center justify-center shrink-0">
                                {item.id}.
                              </span>
                              <input
                                type="text"
                                value={item.text}
                                onChange={(e) => {
                                  const nextLeft = [...mOpts.left];
                                  nextLeft[lIdx] = { ...nextLeft[lIdx], text: e.target.value };
                                  updateMatchingOpts(nextLeft, mOpts.right);
                                }}
                                placeholder={`Nội dung ý ${item.id}...`}
                                className="flex-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                              />
                              {mOpts.left.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextLeft = mOpts.left.filter((_, i) => i !== lIdx).map((it, i) => ({ ...it, id: String(i + 1) }));
                                    updateMatchingOpts(nextLeft, mOpts.right);
                                  }}
                                  className="p-1 text-muted-foreground hover:text-rose-500"
                                  title="Xóa ý này"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>

                        {/* Cột phải */}
                        <div className="space-y-2">
                          <span className="text-[11px] font-black uppercase text-muted-foreground block">
                            Cột phải (A, B, C, D, E, F...)
                          </span>
                          {mOpts.right.map((item, rIdx) => (
                            <div key={item.id} className="flex items-center gap-2">
                              <span className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-black text-xs flex items-center justify-center shrink-0">
                                {item.id}.
                              </span>
                              <input
                                type="text"
                                value={item.text}
                                onChange={(e) => {
                                  const nextRight = [...mOpts.right];
                                  nextRight[rIdx] = { ...nextRight[rIdx], text: e.target.value };
                                  updateMatchingOpts(mOpts.left, nextRight);
                                }}
                                placeholder={`Phương án ${item.id}...`}
                                className="flex-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                              />
                              {mOpts.right.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextRight = mOpts.right
                                      .filter((_, i) => i !== rIdx)
                                      .map((it, i) => ({ ...it, id: rightLetters[i] || String(i + 1) }));
                                    updateMatchingOpts(mOpts.left, nextRight);
                                  }}
                                  className="p-1 text-muted-foreground hover:text-rose-500"
                                  title="Xóa phương án này"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Đáp án ghép nối */}
                      <div className="pt-2 border-t border-sky-500/20 space-y-2">
                        <span className="text-[11px] font-black uppercase text-sky-700 dark:text-sky-300 block">
                          Đáp án đúng cho từng ý:
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {mOpts.left.map((item) => (
                            <div key={item.id} className="flex items-center gap-2 bg-card p-2 rounded-xl border border-border">
                              <span className="text-xs font-black text-foreground shrink-0">Ý {item.id}:</span>
                              <select
                                value={mCa[item.id] || ''}
                                onChange={(e) => {
                                  const nextCa = { ...mCa, [item.id]: e.target.value };
                                  handleUpdateCurrentQ('correct_answer', nextCa);
                                }}
                                className="flex-1 rounded-lg border border-border bg-background px-2 py-1 text-xs font-bold text-primary focus:outline-none"
                              >
                                <option value="">-- Chọn --</option>
                                {mOpts.right.map((r) => (
                                  <option key={r.id} value={r.id}>{r.id}</option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* TRẢ LỜI NGẮN (SAQ) */}
                {currentQ.type === 'saq' && (
                  <div className="space-y-2 bg-primary/5 p-4 rounded-2xl border border-primary/20">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-primary block">
                        Đáp án chính xác (Số nguyên, phân số hoặc số thập phân dùng dấu phẩy &quot;,&quot;):
                      </label>
                      <span className="text-[11px] text-muted-foreground font-semibold">
                        Chuẩn Bộ GD&ĐT: Dùng dấu phẩy cho số thập phân (VD: 10,1)
                      </span>
                    </div>
                    <input
                      type="text"
                      value={String(currentQ.correct_answer || '')}
                      onChange={(e) => {
                        // Tự động chuyển dấu chấm thành dấu phẩy nếu người dùng nhập số thập phân dạng 10.1 -> 10,1
                        const val = e.target.value.replace(/^([+-]?\d+)\.(\d*)$/, '$1,$2');
                        handleUpdateCurrentQ('correct_answer', val);
                      }}
                      placeholder="VD: 10,1 hoặc 12,5 hoặc -3/4..."
                      className="w-full rounded-xl border border-border bg-card px-4 py-2.5 font-bold text-primary text-base focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                )}

                {/* LỜI GIẢI CHI TIẾT */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-foreground block">
                      Lời giải chi tiết (Hướng dẫn phương pháp giải cho học sinh):
                    </label>
                    <input 
                      type="file" 
                      ref={explanationImageInputRef} 
                      accept="image/*" 
                      onChange={handleExplanationImageUpload} 
                      className="hidden" 
                    />
                    <button
                      type="button"
                      onClick={() => explanationImageInputRef.current?.click()}
                      disabled={isUploadingImage}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs transition-colors"
                      title="Tải ảnh lời giải lên Cloudinary hoặc dán ảnh trực tiếp Ctrl+V"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>{isUploadingImage ? 'Đang tải lên...' : 'Tải ảnh lời giải'}</span>
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={currentQ.explanation}
                    onChange={(e) => handleUpdateCurrentQ('explanation', e.target.value)}
                    onPaste={async (e) => {
                      const file = getImageFromClipboardEvent(e);
                      if (file) {
                        e.preventDefault();
                        await handlePasteImage('explanation', file);
                      }
                    }}
                    placeholder="Giải thích chi tiết các bước... (Hỗ trợ $công thức$, dán ảnh Ctrl+V hoặc bấm 'Tải ảnh lời giải')"
                    className="w-full rounded-xl border border-border bg-card p-4 focus:outline-none focus:ring-2 focus:ring-primary/20 font-sans text-sm leading-relaxed text-foreground"
                  />
                  {currentQ.explanation && (
                    <div className="p-4 bg-muted/20 border border-border rounded-xl space-y-1">
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Xem trước lời giải:</span>
                      <div className="text-sm font-medium text-foreground">
                        <MathRenderer content={currentQ.explanation} />
                      </div>
                    </div>
                  )}
                </div>

              </div>
            )}
          </main>

        </div>

        {/* =========================================================================
            4. FOOTER MODAL (CỐ ĐỊNH DƯỚI CÙNG)
            ========================================================================= */}
        <footer className="px-5 py-3.5 border-t border-border bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-muted-foreground font-semibold flex items-center gap-3">
            <span>Đang soạn: <strong className="text-foreground">{questions.length} câu hỏi</strong></span>
            <span>•</span>
            <span>Tổng điểm: <strong className={Math.abs(totalExamPoints - 10) < 0.01 ? 'text-emerald-600 dark:text-emerald-400 font-black' : 'text-amber-600 font-bold'}>{totalExamPoints} đ</strong></span>
            <span>•</span>
            <span>Thời lượng: <strong className="text-foreground">{examDuration} phút</strong></span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              onClick={() => setShowPointModal(true)}
              className="px-3.5 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-xs hover:bg-emerald-500/20 transition-colors flex items-center gap-1.5"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Phân Bổ Điểm</span>
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-border font-bold text-muted-foreground hover:bg-muted text-xs transition-colors"
            >
              Đóng
            </button>
            <button
              onClick={handleSaveExam}
              disabled={isSaving}
              className="btn-primary text-xs py-2 px-5 flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              <span>{isSaving ? 'Đang lưu...' : 'Lưu Đề Thi & Bài Tập'}</span>
            </button>
          </div>
        </footer>

      </div>

      {/* =========================================================================
          5. MODAL CẤU HÌNH PHÂN BỔ ĐIỂM TỰ ĐỘNG / THỦ CÔNG (SCORE ALLOCATION MODAL)
          ========================================================================= */}
      {showPointModal && (
        <div className="fixed inset-0 z-[100000] bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fade-in">
          <div className="bg-card border border-border rounded-2xl w-full max-w-3xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            
            {/* Modal Header */}
            <header className="px-6 py-4 border-b border-border bg-muted/20 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <Calculator className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base sm:text-lg text-foreground m-0">
                    Phân Bổ & Chia Điểm Đề Thi
                  </h3>
                  <p className="text-xs text-muted-foreground font-semibold m-0 mt-0.5 flex items-center gap-2">
                    <span>Tổng số: <strong className="text-foreground">{questions.length} câu</strong></span>
                    <span>•</span>
                    <span>MCQ: <strong>{mcqCount}</strong>, Đúng/Sai: <strong>{tfCount}</strong>, Ghép cặp: <strong>{matchingCount}</strong>, Điền số: <strong>{saqCount}</strong></span>
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowPointModal(false)}
                className="w-8 h-8 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            {/* Tab Selector: Tự động vs Thủ công */}
            <div className="px-6 pt-3 border-b border-border bg-card flex gap-2 shrink-0">
              <button
                onClick={() => setPointModalTab('auto')}
                className={`pb-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all ${
                  pointModalTab === 'auto'
                    ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400 font-extrabold'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <Sparkles className="h-4 w-4" />
                <span>1. Chia Điểm Tự Động</span>
              </button>
              <button
                onClick={() => setPointModalTab('manual')}
                className={`pb-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all ${
                  pointModalTab === 'manual'
                    ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400 font-extrabold'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <Edit3 className="h-4 w-4" />
                <span>2. Chia Điểm Thủ Công ({questions.length} câu)</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
              
              {/* TAB 1: CHIA ĐIỂM TỰ ĐỘNG */}
              {pointModalTab === 'auto' && (
                <div className="space-y-4 animate-fade-in">
                  
                  {/* Preset 0: Cấu trúc Chuẩn V-SAT ĐH Cần Thơ (6đ/câu - 150đ) */}
                  <div className="p-4 rounded-2xl border border-sky-500/30 bg-sky-500/5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-sky-700 dark:text-sky-300 bg-sky-500/20 px-2 py-0.5 rounded-full mb-1">
                          <CheckCircle2 className="h-3 w-3" /> Chuẩn V-SAT (ĐH Cần Thơ)
                        </span>
                        <h4 className="font-bold text-sm text-foreground m-0">Thang Điểm V-SAT 150 Điểm</h4>
                        <p className="text-muted-foreground text-[11px] m-0 mt-0.5">
                          Tự động gán <strong>6 điểm / câu</strong> cho toàn bộ {questions.length} câu (25 câu × 6đ = <strong>150 điểm</strong>).
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          handleSetAllPoints(6);
                          alert('Đã áp dụng cấu trúc điểm Chuẩn V-SAT (6đ/câu) thành công!');
                        }}
                        className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shrink-0 shadow-xs flex items-center gap-1.5"
                      >
                        <Check className="h-3.5 w-3.5" /> Áp Dụng 6đ/Câu
                      </button>
                    </div>
                  </div>

                  {/* Preset 1: Cấu trúc Chuẩn Bộ GD&ĐT 2026 */}
                  <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded-full mb-1">
                          <CheckCircle2 className="h-3 w-3" /> Chuẩn Bộ GD&ĐT 2026
                        </span>
                        <h4 className="font-bold text-sm text-foreground m-0">Cấu Trúc Khảo Thí Quốc Gia 2026</h4>
                        <p className="text-muted-foreground text-[11px] m-0 mt-0.5">
                          Tự động gán: Phần I (Trắc nghiệm 4 ý) = <strong>0.25đ</strong>/câu, Phần II (Đúng/Sai) = <strong>1.0đ</strong>/câu, Phần III (Trả lời ngắn) = <strong>0.5đ</strong>/câu.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          handleApplyBgdPreset();
                          alert('Đã áp dụng cấu trúc điểm Chuẩn Bộ GD&ĐT 2026 thành công!');
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shrink-0 shadow-xs flex items-center gap-1.5"
                      >
                        <Check className="h-3.5 w-3.5" /> Áp Dụng Ngay
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-500/20 text-center font-semibold">
                      <div className="p-2 rounded-xl bg-background/80 border border-border">
                        <span className="text-[10px] text-muted-foreground block">Phần I (MCQ)</span>
                        <span className="font-bold text-foreground">{mcqCount} câu × 0.25 = {Math.round(mcqCount * 0.25 * 100) / 100}đ</span>
                      </div>
                      <div className="p-2 rounded-xl bg-background/80 border border-border">
                        <span className="text-[10px] text-muted-foreground block">Phần II (Đúng/Sai)</span>
                        <span className="font-bold text-foreground">{tfCount} câu × 1.0 = {Math.round(tfCount * 1.0 * 100) / 100}đ</span>
                      </div>
                      <div className="p-2 rounded-xl bg-background/80 border border-border">
                        <span className="text-[10px] text-muted-foreground block">Phần III (Điền số)</span>
                        <span className="font-bold text-foreground">{saqCount} câu × 0.5 = {Math.round(saqCount * 0.5 * 100) / 100}đ</span>
                      </div>
                    </div>
                  </div>

                  {/* Preset 2: Chia đều theo Thang điểm tổng */}
                  <div className="p-4 rounded-2xl border border-border bg-muted/10 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="font-bold text-sm text-foreground m-0">Chia Đều Cho Tất Cả Câu Hỏi</h4>
                        <p className="text-muted-foreground text-[11px] m-0 mt-0.5">
                          Tự động tính: Mỗi câu = [Thang điểm mong muốn] / [Tổng số {questions.length} câu].
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          handleAutoDistributeEqual(targetTotalScore);
                          alert(`Đã tự động chia đều ${targetTotalScore} điểm cho ${questions.length} câu! (${(targetTotalScore / questions.length).toFixed(2)}đ/câu)`);
                        }}
                        className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs shrink-0 shadow-xs flex items-center gap-1.5"
                      >
                        <Scale className="h-3.5 w-3.5" /> Áp Dụng Chia Đều
                      </button>
                    </div>

                    <div className="flex items-center gap-3 pt-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-foreground">Thang điểm đích:</span>
                        <input
                          type="number"
                          step="0.5"
                          min="1"
                          max="100"
                          value={targetTotalScore}
                          onChange={(e) => setTargetTotalScore(Math.max(1, Number(e.target.value)))}
                          className="w-20 rounded-xl border border-border bg-background px-3 py-1.5 font-bold text-foreground text-center"
                        />
                        <span className="font-bold text-muted-foreground">điểm</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {[10, 20, 40, 100].map(val => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setTargetTotalScore(val)}
                            className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
                              targetTotalScore === val
                                ? 'bg-primary text-primary-foreground border-primary'
                                : 'bg-background border-border hover:bg-muted text-muted-foreground'
                            }`}
                          >
                            Thang {val}đ
                          </button>
                        ))}
                      </div>

                      {questions.length > 0 && (
                        <div className="ml-auto text-xs font-bold text-primary bg-primary/10 px-3 py-1 rounded-xl">
                          ≈ {(targetTotalScore / questions.length).toFixed(2)} đ / câu
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Preset 3: Tùy chỉnh điểm theo dạng câu hỏi */}
                  <div className="p-4 rounded-2xl border border-border bg-muted/10 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="font-bold text-sm text-foreground m-0">Tùy Chỉnh Điểm Theo Dạng Câu Hỏi</h4>
                        <p className="text-muted-foreground text-[11px] m-0 mt-0.5">
                          Tự động gán điểm riêng biệt cho từng dạng câu hỏi (MCQ, Đúng/Sai, Điền số).
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          handleApplyCustomTypePoints();
                          alert('Đã áp dụng phân bổ điểm theo từng dạng câu hỏi!');
                        }}
                        className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shrink-0 shadow-xs flex items-center gap-1.5"
                      >
                        <Layers className="h-3.5 w-3.5" /> Áp Dụng Dạng Câu
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      <div className="space-y-1 p-2.5 rounded-xl bg-background border border-border">
                        <label className="text-[11px] font-bold text-foreground block">1. Trắc nghiệm MCQ ({mcqCount} câu)</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.05"
                            min="0"
                            value={customTypePoints.mcq}
                            onChange={(e) => setCustomTypePoints(prev => ({ ...prev, mcq: Number(e.target.value) }))}
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1 font-bold text-xs"
                          />
                          <span className="text-muted-foreground font-bold">đ/câu</span>
                        </div>
                      </div>

                      <div className="space-y-1 p-2.5 rounded-xl bg-background border border-border">
                        <label className="text-[11px] font-bold text-foreground block">2. Đúng / Sai TF ({tfCount} câu)</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.05"
                            min="0"
                            value={customTypePoints.tf}
                            onChange={(e) => setCustomTypePoints(prev => ({ ...prev, tf: Number(e.target.value) }))}
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1 font-bold text-xs"
                          />
                          <span className="text-muted-foreground font-bold">đ/câu</span>
                        </div>
                      </div>

                      <div className="space-y-1 p-2.5 rounded-xl bg-background border border-border">
                        <label className="text-[11px] font-bold text-foreground block">3. Điền số SAQ ({saqCount} câu)</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.05"
                            min="0"
                            value={customTypePoints.saq}
                            onChange={(e) => setCustomTypePoints(prev => ({ ...prev, saq: Number(e.target.value) }))}
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1 font-bold text-xs"
                          />
                          <span className="text-muted-foreground font-bold">đ/câu</span>
                        </div>
                      </div>

                      <div className="space-y-1 p-2.5 rounded-xl bg-background border border-border">
                        <label className="text-[11px] font-bold text-foreground block">4. Ghép cặp ({matchingCount} câu)</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.05"
                            min="0"
                            value={customTypePoints.matching}
                            onChange={(e) => setCustomTypePoints(prev => ({ ...prev, matching: Number(e.target.value) }))}
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1 font-bold text-xs"
                          />
                          <span className="text-muted-foreground font-bold">đ/câu</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Preset 4: Tùy chỉnh theo mức độ nhận thức */}
                  <div className="p-4 rounded-2xl border border-border bg-muted/10 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="font-bold text-sm text-foreground m-0">Tùy Chỉnh Điểm Theo Mức Độ Nhận Thức</h4>
                        <p className="text-muted-foreground text-[11px] m-0 mt-0.5">
                          Gán điểm cao hơn cho các câu hỏi Vận dụng và Vận dụng cao.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          handleApplyCustomLevelPoints();
                          alert('Đã áp dụng phân bổ điểm theo mức độ nhận thức!');
                        }}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shrink-0 shadow-xs flex items-center gap-1.5"
                      >
                        <TrendingUp className="h-3.5 w-3.5" /> Áp Dụng Mức Độ
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-2 pt-1">
                      {Object.keys(customLevelPoints).map(lvl => (
                        <div key={lvl} className="p-2 rounded-xl bg-background border border-border space-y-1">
                          <label className="text-[10px] font-bold text-muted-foreground block truncate">{lvl}</label>
                          <input
                            type="number"
                            step="0.05"
                            min="0"
                            value={(customLevelPoints as any)[lvl]}
                            onChange={(e) => setCustomLevelPoints(prev => ({ ...prev, [lvl]: Number(e.target.value) }))}
                            className="w-full rounded-lg border border-border bg-card px-2 py-1 font-bold text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                </div>
              )}

              {/* TAB 2: CHIA ĐIỂM THỦ CÔNG */}
              {pointModalTab === 'manual' && (
                <div className="space-y-4 animate-fade-in">
                  
                  {/* Thanh công cụ gán nhanh */}
                  <div className="p-3.5 rounded-2xl bg-muted/20 border border-border flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-foreground">Gán nhanh:</span>
                      <button
                        onClick={() => handleSetPointsByType('mcq', 0.25)}
                        className="px-2.5 py-1 rounded-lg bg-card border border-border hover:bg-muted font-bold text-[11px]"
                      >
                        Tất cả MCQ = 0.25đ
                      </button>
                      <button
                        onClick={() => handleSetPointsByType('tf', 1.0)}
                        className="px-2.5 py-1 rounded-lg bg-card border border-border hover:bg-muted font-bold text-[11px]"
                      >
                        Tất cả Đúng/Sai = 1.0đ
                      </button>
                      <button
                        onClick={() => handleSetPointsByType('saq', 0.5)}
                        className="px-2.5 py-1 rounded-lg bg-card border border-border hover:bg-muted font-bold text-[11px]"
                      >
                        Tất cả Điền số = 0.5đ
                      </button>
                      <button
                        onClick={() => handleSetPointsByType('matching', 1.0)}
                        className="px-2.5 py-1 rounded-lg bg-card border border-border hover:bg-muted font-bold text-[11px]"
                      >
                        Tất cả Ghép cặp = 1.0đ
                      </button>
                    </div>

                    <button
                      onClick={() => handleBalancePoints(10)}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-black text-xs hover:bg-amber-500/20 transition-colors flex items-center gap-1"
                      title="Tự động bù trừ để tổng điểm chính xác 10.0"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Cân đối về tròn 10đ
                    </button>
                  </div>

                  {/* Bảng danh sách chi tiết các câu */}
                  <div className="border border-border rounded-2xl overflow-hidden max-h-[380px] overflow-y-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-muted/40 text-[11px] font-bold text-muted-foreground uppercase sticky top-0 z-10 border-b border-border">
                        <tr>
                          <th className="py-2.5 px-3 w-16">Câu</th>
                          <th className="py-2.5 px-3 w-28">Dạng & Mức độ</th>
                          <th className="py-2.5 px-3">Trích đoạn nội dung câu hỏi</th>
                          <th className="py-2.5 px-3 w-36 text-right">Điểm số câu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {questions.map((q, idx) => {
                          const qPt = q.points !== undefined && !isNaN(Number(q.points)) ? Number(q.points) : getDefaultQuestionPoints(q.type);

                          return (
                            <tr key={q.id || idx} className="hover:bg-muted/20 transition-colors">
                              <td className="py-2 px-3 font-black text-primary">
                                #{idx + 1}
                              </td>
                              <td className="py-2 px-3">
                                <div className="flex flex-col gap-0.5">
                                  <span className="font-bold text-[10px] uppercase text-foreground">
                                    {q.type === 'mcq' ? 'MCQ (4 ý)' : q.type === 'tf' ? 'Đúng / Sai' : 'Điền số'}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground font-semibold">
                                    {q.level}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2 px-3 text-muted-foreground line-clamp-1 max-w-xs truncate font-medium">
                                {q.content || '(Chưa nhập nội dung)'}
                              </td>
                              <td className="py-2 px-3 text-right">
                                <div className="inline-flex items-center gap-1.5 justify-end">
                                  <input
                                    type="number"
                                    step="0.05"
                                    min="0"
                                    value={qPt}
                                    onChange={(e) => handleUpdateQuestionPoint(idx, Number(e.target.value))}
                                    className="w-18 rounded-lg border border-border bg-card px-2 py-1 font-black text-emerald-600 dark:text-emerald-400 text-center text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                  />
                                  <span className="font-bold text-muted-foreground text-[11px]">đ</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                </div>
              )}

            </div>

            {/* Modal Footer */}
            <footer className="px-6 py-4 border-t border-border bg-muted/20 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-muted-foreground">Tổng điểm hiện tại:</span>
                <span className={`text-base font-black px-3 py-0.5 rounded-xl border ${
                  Math.abs(totalExamPoints - 10) < 0.01
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400'
                }`}>
                  {totalExamPoints} / {examType === 'vsat' ? '150.0' : '10.0'} đ
                </span>
                {Math.abs(totalExamPoints - (examType === 'vsat' ? 150 : 10)) > 0.01 && (
                  <span className="text-[11px] text-amber-600 font-semibold hidden sm:inline">
                    (Chênh lệch {Math.abs(Math.round(((examType === 'vsat' ? 150 : 10) - totalExamPoints) * 100) / 100)}đ)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleBalancePoints(examType === 'vsat' ? 150 : 10)}
                  className="px-3.5 py-2 rounded-xl border border-border bg-background hover:bg-muted font-bold text-xs text-foreground transition-colors"
                >
                  Cân Đối {examType === 'vsat' ? '150đ' : '10đ'}
                </button>
                <button
                  onClick={() => setShowPointModal(false)}
                  className="btn-primary text-xs py-2 px-5 font-bold shadow-xs"
                >
                  Hoàn Tất & Áp Dụng
                </button>
              </div>
            </footer>

          </div>
        </div>
      )}

      {/* MODAL NHẬP JSON / AI PROMPT */}
      {showAiModal && (
        <div className="fixed inset-0 z-[100000] bg-black/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fade-in">
          <div className="bg-card border border-border rounded-2xl w-full max-w-2xl p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-purple-600" />
                <h4 className="font-bold text-sm sm:text-base text-foreground m-0">Trình Nhập Đề Tự Động Từ AI</h4>
              </div>
              <button onClick={() => setShowAiModal(false)} className="text-muted-foreground hover:bg-muted p-1 rounded-lg">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs overflow-y-auto flex-1">
              <div className="bg-purple-500/10 border border-purple-500/20 p-4 rounded-xl space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-purple-700 dark:text-purple-300 m-0">
                    Bước 1: Chọn chuẩn kỳ thi &amp; sao chép Prompt AI (có thể tải ảnh đề trước):
                  </p>
                  <div className="flex items-center gap-1 bg-background/80 p-1 rounded-xl border border-purple-500/20">
                    <button
                      type="button"
                      onClick={() => setPromptMode('bgd2026')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                        promptMode === 'bgd2026'
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      THPT 2026
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromptMode('vsat')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                        promptMode === 'vsat'
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      V-SAT (ĐH Cần Thơ)
                    </button>
                  </div>
                </div>

                {/* Vùng tải / dán nhiều ảnh lên Cloudinary tự động */}
                <div
                  onPaste={handleBatchAiImagePaste}
                  tabIndex={0}
                  className="p-3 rounded-xl border border-dashed border-purple-400/50 bg-background/80 space-y-2 focus:outline-none focus:ring-2 focus:ring-purple-500/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Tải nhiều ảnh hoặc bấm vào đây rồi nhấn <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border font-mono text-[10px]">Ctrl+V</kbd> để dán ảnh chụp màn hình:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={aiBatchImageInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={handleBatchAiImageInput}
                      />
                      <button
                        type="button"
                        onClick={() => aiBatchImageInputRef.current?.click()}
                        disabled={isUploadingBatchImages}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Upload className="h-3 w-3" />
                        <span>{isUploadingBatchImages ? 'Đang tải...' : 'Chọn nhiều ảnh'}</span>
                      </button>
                      {aiBatchImages.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setAiBatchImages([])}
                          className="px-2 py-1 rounded-lg border border-border text-rose-500 hover:bg-rose-500/10 font-bold text-[11px]"
                        >
                          Xóa hết
                        </button>
                      )}
                    </div>
                  </div>

                  {aiBatchImages.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex flex-wrap gap-2">
                        {aiBatchImages.map((img, i) => (
                          <div key={img.id} className="relative group w-16 h-16 rounded-lg overflow-hidden border border-border bg-muted">
                            <img src={img.url} alt={img.name} className="w-full h-full object-cover" />
                            <span className="absolute top-0.5 left-0.5 px-1 rounded bg-black/70 text-white text-[9px] font-black">
                              #{i + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => setAiBatchImages(prev => prev.filter(item => item.id !== img.id))}
                              className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Xóa ảnh này"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold m-0">
                        ✓ Đã có {aiBatchImages.length} ảnh sẵn sàng! Khi sao chép Prompt sẽ tự động đính kèm link ảnh, và khi nạp JSON sẽ tự động thay thế vào các chỗ [Hình vẽ...] theo thứ tự #1, #2...
                      </p>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleCopyPrompt}
                  className="px-3.5 py-2 rounded-xl bg-purple-600 text-white font-bold flex items-center gap-1.5 hover:opacity-90 transition-opacity shadow-xs text-xs"
                >
                  {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>
                    {copiedPrompt
                      ? 'Đã sao chép Prompt!'
                      : aiBatchImages.length > 0
                      ? `Sao chép Prompt AI (Kèm ${aiBatchImages.length} link ảnh)`
                      : 'Sao chép Prompt AI Chuẩn'}
                  </span>
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-foreground block">
                    Bước 2: Dán mảng JSON kết quả từ AI vào ô bên dưới:
                  </label>
                  <div className="flex items-center gap-2">
                    {(promptMode === 'vsat' || examType === 'vsat') && (
                      <button
                        type="button"
                        onClick={() => setJsonInput(JSON.stringify([
                          {
                            type: 'tf',
                            level: 'Thông hiểu',
                            points: 6,
                            content: 'Cho dãy số $(u_n)$ biết $u_n = 2n + 3, \\forall n \\in \\mathbb{N}^*$.',
                            options: [
                              { id: 'a', text: 'Dãy số $(u_n)$ bị chặn dưới.' },
                              { id: 'b', text: 'Dãy số $(u_n)$ bị chặn trên.' },
                              { id: 'c', text: 'Dãy số $(u_n)$ là dãy tăng.' },
                              { id: 'd', text: 'Dãy số $(u_n)$ là cấp số cộng.' }
                            ],
                            correct_answer: { a: true, b: false, c: true, d: true },
                            explanation: 'a) Đúng.\\n\\nb) Sai.\\n\\nc) Đúng.\\n\\nd) Đúng.'
                          },
                          {
                            type: 'mcq',
                            level: 'Nhận biết',
                            points: 6,
                            content: 'Nội dung câu hỏi trắc nghiệm 4 lựa chọn...',
                            options: [
                              { id: 'A', text: 'Phương án A' },
                              { id: 'B', text: 'Phương án B' },
                              { id: 'C', text: 'Phương án C' },
                              { id: 'D', text: 'Phương án D' }
                            ],
                            correct_answer: 'A',
                            explanation: 'Chọn A.'
                          },
                          {
                            type: 'matching',
                            level: 'Thông hiểu',
                            points: 6,
                            content: 'Ghép mỗi nội dung ở cột bên trái với một nội dung ở cột bên phải thành nội dung đúng.',
                            options: {
                              left: [
                                { id: '1', text: 'Ý 1 ở cột trái' },
                                { id: '2', text: 'Ý 2 ở cột trái' },
                                { id: '3', text: 'Ý 3 ở cột trái' },
                                { id: '4', text: 'Ý 4 ở cột trái' }
                              ],
                              right: [
                                { id: 'A', text: 'Phương án A' },
                                { id: 'B', text: 'Phương án B' },
                                { id: 'C', text: 'Phương án C' },
                                { id: 'D', text: 'Phương án D' },
                                { id: 'E', text: 'Phương án E' },
                                { id: 'F', text: 'Phương án F' }
                              ]
                            },
                            correct_answer: { '1': 'A', '2': 'F', '3': 'C', '4': 'B' },
                            explanation: 'Ý 1 ghép A; Ý 2 ghép F; Ý 3 ghép C; Ý 4 ghép B.'
                          },
                          {
                            type: 'saq',
                            level: 'Vận dụng',
                            points: 6,
                            content: 'Nội dung câu hỏi trả lời ngắn...',
                            options: [],
                            correct_answer: '10,5',
                            explanation: 'Đáp án là 10,5.'
                          }
                        ], null, 2))}
                        className="text-[10px] font-bold text-sky-700 dark:text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 px-2.5 py-0.5 rounded-full cursor-pointer transition-colors"
                      >
                        + Chèn JSON mẫu V-SAT
                      </button>
                    )}
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Sparkles className="h-3 w-3" /> Tự động sửa lỗi LaTeX & Escapes
                    </span>
                  </div>
                </div>
                <textarea
                  rows={8}
                  value={jsonInput}
                  onChange={(e) => setJsonInput(e.target.value)}
                  placeholder={(promptMode === 'vsat' || examType === 'vsat')
                    ? '[\n  { "type": "tf", "points": 6, "content": "...", "options": [...], "correct_answer": {"a":true,...} },\n  { "type": "mcq", "points": 6, "content": "...", "options": [...], "correct_answer": "A" },\n  { "type": "matching", "points": 6, "content": "...", "options": { "left": [{"id":"1","text":"..."}], "right": [{"id":"A","text":"..."}] }, "correct_answer": {"1":"A","2":"F","3":"C","4":"B"} },\n  { "type": "saq", "points": 6, "content": "...", "options": [], "correct_answer": "10,5" }\n]'
                    : '[\n  {\n    "type": "mcq",\n    "level": "Nhận biết",\n    "points": 0.25,\n    "content": "...",\n    "options": [...],\n    "correct_answer": "A",\n    "explanation": "..."\n  }\n]'}
                  className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs focus:outline-none"
                />
                <p className="text-[11px] text-muted-foreground italic m-0">
                  Hệ thống FPREP tự động xử lý các lỗi thường gặp từ ChatGPT/Gemini: lỗi gạch chéo LaTeX (<code className="text-primary font-mono">\frac, \alpha, \sqrt</code>), dấu phẩy thừa, xuống dòng thô và markdown.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-border">
              <button
                onClick={() => setShowAiModal(false)}
                className="px-4 py-2 rounded-xl border border-border font-bold text-muted-foreground text-xs hover:bg-muted transition-colors"
              >
                Hủy
              </button>
              <button
                onClick={handleImportJson}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs transition-colors shadow-xs flex items-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" /> Phân tích & Tự động Sửa Lỗi Nạp Đề
              </button>
            </div>
          </div>
        </div>
      )}

    </div>,
    document.body
  );
}
