// Loại phiếu: phiếu trả lời trắc nghiệm của Bộ GD&ĐT, Phiếu THPT mã đề 4 số theo CV 1239 (in mực đỏ hồng).
// Bộ đọc riêng: khuôn đo từ phiếu trắng của Bộ (tools/make_template_bgd.py), lõi chép từ bộ đọc TNMaker
// bản 25 rồi tách riêng, không dùng chung mã với js/phieu/tnmaker2025.
import tpl from './template.js';
import * as omr from './omr.js';
import { detect, read } from './doc-phieu.js';

export const id = 'bgd1239';
export const name = 'Bộ GD&ĐT: Phiếu THPT, mã đề 4 số (CV 1239)';
export const LIMITS = { p1: 40, p2: 8, p3: 6 }; // số câu tối đa in trên phiếu
export { tpl, detect, read };
export const printDiff = omr.printDiff;
export const nameRegion = (w, h) => omr.nameRegion(tpl, w, h);
export const scoreRegion = (w, h) => omr.scoreRegion(tpl, w, h);
export const bubbleCenters = (w, h, n, corr) => omr.bubbleCenters(tpl, w, h, n, corr);
export const sheetCorrection = (img) => omr.sheetCorrection(tpl, img);
