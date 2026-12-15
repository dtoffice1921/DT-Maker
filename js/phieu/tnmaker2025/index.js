// Loại phiếu: TNMaker "Phiếu TLTN 2025 mã đề 4 số". ĐÃ KHOÁ theo bản 2026-12-15-25:
// không sửa tệp nào trong thư mục này (tests/khoa-phieu.test.mjs sẽ báo lỗi). Loại phiếu khác thì làm
// thư mục riêng bên cạnh, có bộ đọc riêng, không dùng chung mã với thư mục này.
import tpl from './template.js';
import * as omr from './omr.js';
import { detect, read } from './doc-phieu.js';

export const id = 'tnmaker2025';
export const name = 'TNMaker: Phiếu TLTN 2025, mã đề 4 số';
export const LIMITS = { p1: 40, p2: 8, p3: 6 }; // số câu tối đa in trên phiếu
export { tpl, detect, read };
export const printDiff = omr.printDiff;
export const nameRegion = omr.nameRegion;
export const scoreRegion = omr.scoreRegion;
export const bubbleCenters = (w, h, n, corr) => omr.bubbleCenters(tpl, w, h, n, corr);
export const sheetCorrection = (img) => omr.sheetCorrection(tpl, img);
