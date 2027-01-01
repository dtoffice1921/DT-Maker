// Các loại phiếu làm bài. Mỗi loại nằm trong thư mục riêng, có khuôn và bộ đọc riêng, nên sửa hay thêm
// loại phiếu này không làm đổi cách đọc loại phiếu kia. Thêm loại phiếu mới: tạo thư mục mới (theo mẫu
// tnmaker2025/index.js: id, name, LIMITS, detect, read, printDiff, nameRegion, scoreRegion, bubbleCenters,
// sheetCorrection), thêm vào FORMS bên dưới, thêm ảnh phiếu thật của loại đó vào bộ phiếu kiểm tra.
import * as tnmaker2025 from './tnmaker2025/index.js';
import * as tnmakerso from './tnmakerso/index.js';
import * as bgd1239 from './bgd1239/index.js';

export const FORMS = [tnmaker2025, tnmakerso, bgd1239];
export const DEFAULT_FORM = tnmaker2025.id; // bài kiểm tra cũ (chưa ghi loại phiếu) là phiếu TNMaker

export function formById(id) {
  const f = FORMS.find((x) => x.id === (id || DEFAULT_FORM));
  if (!f) throw new Error(`Chưa có bộ đọc cho loại phiếu "${id}"`);
  return f;
}

// Loại phiếu của một bài kiểm tra.
export const formOf = (exam) => formById(exam && exam.form);

// Hai mẫu cùng họ (cùng dấu đen, cùng chỗ các ô, family): ảnh đã lưu theo mẫu này đọc lại được theo mẫu kia,
// nên bài đã có phiếu chấm vẫn đổi qua lại được.
const kin = (f) => f.family || f.id;
export const sameFamily = (a, b) => kin(formById(a)) === kin(formById(b));

// Ảnh phiếu đã nắn (xám) đọc theo loại phiếu id có phải là một mẫu khác cùng họ không. Trả về mẫu đó, hoặc null.
export function otherForm(id, img) {
  return FORMS.find((f) => f.id !== (id || DEFAULT_FORM) && f.matches && sameFamily(f.id, id) && f.matches(img)) || null;
}
