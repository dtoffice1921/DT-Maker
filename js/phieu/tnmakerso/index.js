// Loại phiếu: TNMaker "Phiếu TLTN 2025 mã đề 4 số", mẫu kẻ ô và in chữ số 0..9 trong từng ô số báo danh, mã đề
// (mẫu js/phieu/tnmaker2025 để ô trống, in chữ số ở hai bên bảng). Dấu đen và Phần I, II, III của hai mẫu trùng nhau,
// nên ảnh đã lưu theo mẫu này đọc lại được theo mẫu kia (family). Bộ đọc riêng, không dùng chung mã với tnmaker2025.
import tpl from './template.js';
import * as omr from './omr.js';
import { detect, read } from './doc-phieu.js';

export const id = 'tnmakerso';
export const name = 'TNMaker: Phiếu TLTN 2025, ô SBD và mã đề có in chữ số';
// Mẫu anh em: cùng dấu đen và cùng chỗ các ô, nên đổi qua lại được cả khi bài đã có phiếu chấm.
export const family = 'tnmaker2025';
export const LIMITS = { p1: 40, p2: 8, p3: 6 }; // số câu tối đa in trên phiếu
export { tpl, detect, read };
export const printDiff = omr.printDiff;
export const nameRegion = (w, h) => omr.nameRegion(tpl, w, h);
export const scoreRegion = (w, h) => omr.scoreRegion(tpl, w, h);
export const bubbleCenters = (w, h, n, corr) => omr.bubbleCenters(tpl, w, h, n, corr);
export const sheetCorrection = (img) => omr.sheetCorrection(tpl, img);
// Ảnh đã nắn này có phải mẫu in chữ số không (để nhắc thầy khi bài kiểm tra chọn nhầm mẫu ô trống).
export const matches = (img) => omr.hasDigits(tpl, img);
