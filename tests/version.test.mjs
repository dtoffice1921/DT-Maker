// Số phiên bản phải giống nhau ở trang, version.json và sw.js; nếu lệch, máy đã cài sẽ tải lại mãi hoặc không lên bản mới.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VERSION } from '../js/version.js';
const root = new URL('../', import.meta.url);
const json = JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version;
const sw = /const VERSION = '([^']+)'/.exec(fs.readFileSync(new URL('sw.js', root), 'utf8'))[1];
assert.equal(json, VERSION, 'version.json khác js/version.js');
assert.equal(sw, VERSION, 'sw.js khác js/version.js');
assert.ok(fs.readFileSync(new URL('sw.js', root), 'utf8').includes("'js/version.js'"), 'sw.js chưa lưu js/version.js');
console.log('version: OK', VERSION);
