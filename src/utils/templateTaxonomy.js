// src/utils/templateTaxonomy.js
// Danh mục mẫu thiệp lấy Menu đầu trang (settings.headerNav) làm chuẩn — 18/11/2026, P0.6.
// Trước đây mẫu lưu danh mục / nhóm / loại gõ tự do ("Thiệp Mời" và "Thiệp mời", "Chúc Mừng Cưới" và "Thiệp Mừng Cưới"),
// không khớp tên trên menu nên bấm menu ra trang trống. Nay mọi mẫu phải nằm đúng một nút trên menu.
// BẢN SAO Y HỆT ở icards-backend-master và icards-dashboard-backend-master (kiểm thử 5_kiem-thu/p0-tiep.js so sánh).
const { slugify } = require('./slugify');

const keyOf = (value) => slugify(String(value || '').trim());

/** Cây menu rút gọn: [{ title, key, groups: [{ title, key, types: [{ title, key }] }] }] (chỉ nút danh mục). */
const menuTree = (headerNav = []) => (Array.isArray(headerNav) ? headerNav : [])
    .filter(c => c && c.title && (!c.type || c.type === 'category'))
    .map(c => ({
        title: String(c.title).trim(),
        key: keyOf(c.title),
        groups: (c.children || []).filter(g => g && g.title).map(g => ({
            title: String(g.title).trim(),
            key: keyOf(g.title),
            types: (g.children || []).filter(t => t && t.title).map(t => ({ title: String(t.title).trim(), key: keyOf(t.title) })),
        })),
    }));

/**
 * Đưa danh mục / nhóm / loại về đúng chữ trên menu (không phân biệt hoa thường, dấu cách, dấu câu).
 * Nhóm chưa có loại con: loại = tên nhóm (quy ước có sẵn, vd "Thiệp mừng cưới › Thiệp mừng cưới").
 * @returns {{ ok: true, category, group, type } | { ok: false, missing: 'category'|'group'|'type', message }}
 */
const canonicalize = (headerNav, { category, group, type } = {}) => {
    const tree = menuTree(headerNav);
    const cat = tree.find(c => c.key === keyOf(category));
    if (!cat) return { ok: false, missing: 'category', message: `Danh mục "${category || ''}" chưa có trên Menu đầu trang.` };
    const grp = cat.groups.find(g => g.key === keyOf(group));
    if (!grp) return { ok: false, missing: 'group', message: `Nhóm "${group || ''}" chưa có trong danh mục "${cat.title}" trên Menu đầu trang.` };
    const typeKey = keyOf(type);
    // Nhóm chưa có loại con, hoặc chọn đúng tên nhóm làm loại: mẫu nằm ở cấp nhóm
    if (!grp.types.length || typeKey === grp.key) return { ok: true, category: cat.title, group: grp.title, type: grp.title };
    const t = grp.types.find(x => x.key === typeKey);
    if (!t) {
        return {
            ok: false,
            missing: 'type',
            message: typeKey
                ? `Loại "${type}" chưa có trong nhóm "${grp.title}" trên Menu đầu trang.`
                : `Chọn loại thiệp trong nhóm "${grp.title}".`,
        };
    }
    return { ok: true, category: cat.title, group: grp.title, type: t.title };
};

/** Thêm nút còn thiếu vào menu (dùng cho script chuyển dữ liệu). Trả về true nếu có thêm. */
const ensureMenuNode = (headerNav, { category, group, type }, makeId) => {
    const nav = headerNav;
    let cat = nav.find(c => keyOf(c.title) === keyOf(category));
    let added = false;
    if (!cat) {
        cat = { id: makeId(), title: category, path: '#', order: nav.length, isVisible: true, type: 'category', children: [] };
        nav.push(cat);
        added = true;
    }
    cat.children = cat.children || [];
    let grp = cat.children.find(g => keyOf(g.title) === keyOf(group));
    if (!grp) {
        grp = { id: makeId(), title: group, path: '#', order: 0, isVisible: true, type: 'group', children: [] };
        cat.children.push(grp);
        added = true;
    }
    grp.children = grp.children || [];
    if (type && keyOf(type) !== keyOf(group) && !grp.children.some(t => keyOf(t.title) === keyOf(type))) {
        grp.children.push({ id: makeId(), title: type, path: '#', order: 0, isVisible: true, type: 'type', children: [] });
        added = true;
    }
    return added;
};

module.exports = { keyOf, menuTree, canonicalize, ensureMenuNode };
