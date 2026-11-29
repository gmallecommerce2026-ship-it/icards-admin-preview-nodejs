#!/usr/bin/env node
// scripts/thay-thu-vien-font.js
// Thay toàn bộ kho font chữ bằng thư viện font iCards theo nhóm (yêu cầu 13/11/2026).
// Thư viện nằm ở scripts/thu-vien-font: 7 thư mục nhóm chứa file TTF chính thức của Google Fonts (giấy phép OFL / Apache,
// xem thư mục giay-phep) và danh-muc-font.json (tên font, nhóm chính, các nhóm, file, có đủ dấu tiếng Việt hay không).
//
// Cách chạy (mặc định chỉ xem trước, không ghi gì):
//   MONGO_URI=mongodb://... node scripts/thay-thu-vien-font.js             # xem trước: số font cũ sẽ xoá, font mới, mẫu bị ảnh hưởng
//   MONGO_URI=mongodb://... node scripts/thay-thu-vien-font.js --apply     # sao lưu font cũ, tải 43 file lên R2, xoá font cũ, nạp font mới
//   MONGO_URI=mongodb://... node scripts/thay-thu-vien-font.js --restore=scripts/backups/fonts-....json   # trả lại kho font cũ
// Cần biến môi trường R2 như khi chạy backend admin (BUCKET_NAME, khoá R2). File font cũ trên R2 KHÔNG bị xoá (để trả lại được).
// Font khách tự tải lên (mục "Của tôi") nằm ở tài khoản khách, không bị đụng tới.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Font = require('../src/models/font.model');
const { uploadFileToR2 } = require('../src/services/r2.service');

const APPLY = process.argv.includes('--apply');
const RESTORE = (process.argv.find(a => a.startsWith('--restore=')) || '').replace('--restore=', '');
const LIB = path.join(__dirname, 'thu-vien-font');
const BACKUP_DIR = path.join(__dirname, 'backups');

const fontFamiliesIn = (obj, acc = new Set()) => {
    if (!obj || typeof obj !== 'object') return acc;
    if (Array.isArray(obj)) { obj.forEach(o => fontFamiliesIn(o, acc)); return acc; }
    Object.entries(obj).forEach(([k, v]) => {
        if (k === 'fontFamily' && typeof v === 'string') acc.add(v.split(',')[0].replace(/["']/g, '').trim());
        else if (v && typeof v === 'object') fontFamiliesIn(v, acc);
    });
    return acc;
};

const main = async () => {
    if (!process.env.MONGO_URI) throw new Error('Thiếu MONGO_URI');
    await mongoose.connect(process.env.MONGO_URI);
    const db = mongoose.connection.db;

    if (RESTORE) {
        const old = JSON.parse(fs.readFileSync(path.resolve(RESTORE), 'utf8'));
        console.log(`Trả lại ${old.length} font từ ${RESTORE}`);
        await db.collection('fonts').deleteMany({});
        if (old.length) await db.collection('fonts').insertMany(old.map(({ _id, ...f }) => ({ ...f, _id: new mongoose.Types.ObjectId(_id) })));
        console.log('Xong.');
        return;
    }

    const lib = JSON.parse(fs.readFileSync(path.join(LIB, 'danh-muc-font.json'), 'utf8'));
    const oldFonts = await db.collection('fonts').find({}).toArray();
    const newNames = new Set(lib.fonts.map(f => f.name));
    const oldNames = new Set(oldFonts.map(f => f.name));
    const byCat = {};
    oldFonts.forEach(f => { byCat[f.category || 'General'] = (byCat[f.category || 'General'] || 0) + 1; });
    console.log(`Font cũ sẽ xoá: ${oldFonts.length}`, byCat);
    console.log(`Font mới: ${lib.fonts.length} trong ${lib.groups.length} nhóm`);
    lib.groups.forEach(g => console.log(`  ${g.label}: ${lib.fonts.filter(f => f.groups.includes(g.id)).map(f => f.name).join(', ')}`));
    const noVi = lib.fonts.filter(f => f.vietnamese === false).map(f => f.name);
    if (noVi.length) console.log(`  Chưa đủ dấu tiếng Việt (${noVi.length}): ${noVi.join(', ')}`);

    // Mẫu thiệp / thiệp đang dùng font cũ không có trong thư viện mới: sẽ hiện bằng font dự phòng
    for (const col of ['invitationtemplates', 'invitations']) {
        const docs = await db.collection(col).find({}, { projection: { title: 1, name: 1, templateData: 1, content: 1 } }).toArray();
        const hit = docs.map((d) => {
            const lost = [...fontFamiliesIn(d.templateData || d.content)].filter(n => oldNames.has(n) && !newNames.has(n));
            return lost.length ? `${d.title || d.name || d._id}: ${lost.join(', ')}` : null;
        }).filter(Boolean);
        console.log(`${col}: ${hit.length}/${docs.length} dùng font cũ sẽ mất`);
        hit.slice(0, 20).forEach(h => console.log(`  - ${h}`));
    }

    if (!APPLY) { console.log('\nChỉ xem trước. Thêm --apply để thay thật.'); return; }

    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
    const backup = path.join(BACKUP_DIR, `fonts-${stamp}.json`);
    fs.writeFileSync(backup, JSON.stringify(oldFonts, null, 1));
    console.log(`Đã sao lưu font cũ: ${backup}`);

    const docs = [];
    for (const f of lib.fonts) {
        const buf = fs.readFileSync(path.join(LIB, f.file));
        const { url } = await uploadFileToR2(buf, 'font/ttf');
        docs.push({ name: f.name, url, category: f.category, isActive: true });
        console.log(`  tải lên ${f.name} (${Math.round(buf.length / 1024)} KB)`);
    }
    await db.collection('fonts').deleteMany({});
    await Font.insertMany(docs);
    console.log(`Xong: đã xoá ${oldFonts.length} font cũ, nạp ${docs.length} font mới.`);
};

main()
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
