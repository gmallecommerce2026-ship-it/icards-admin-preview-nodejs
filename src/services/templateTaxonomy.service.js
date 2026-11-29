// src/services/templateTaxonomy.service.js — P0.6 (18/11/2026)
// Danh mục / nhóm / loại của mẫu phải là một nút trên Menu đầu trang. Admin chọn từ menu (danh sách thả xuống),
// máy chủ kiểm tra lại và sửa đúng chữ trên menu (hoa thường, dấu câu). Gõ tên ngoài menu bị từ chối.
const { Setting: Settings } = require('../models/settings.model');
const { canonicalize, menuTree } = require('../utils/templateTaxonomy');

const loadMenu = async () => {
    const s = await Settings.findOne({ singletonKey: 'main_settings' }).select('headerNav').lean();
    return s?.headerNav || [];
};

class TaxonomyError extends Error {
    constructor(message, details = []) {
        super(message);
        this.name = 'TaxonomyError';
        this.details = details;
    }
}

/**
 * Chuẩn hoá danh mục cho một mẫu.
 * @param {object} payload  dữ liệu gửi lên (có thể thiếu category / group / type khi sửa)
 * @param {object} [previous]  mẫu hiện có (khi sửa). Không đổi danh mục thì không kiểm tra (mẫu cũ chưa chuẩn vẫn sửa được nội dung).
 * @param {Array} [menu]  menu đã đọc sẵn (nhập hàng loạt)
 * @returns {Promise<{category, group, type} | null>} null = không đổi danh mục
 */
const normalizeTaxonomy = async (payload, previous = null, menu = null) => {
    const has = (k) => payload[k] !== undefined && payload[k] !== 'undefined';
    if (previous && ['category', 'group', 'type'].every(k => !has(k) || String(payload[k]) === String(previous[k] || ''))) return null;
    const nav = menu || await loadMenu();
    if (!menuTree(nav).length) return null; // chưa dựng menu: không chặn
    const wanted = {
        category: has('category') ? payload.category : previous?.category,
        group: has('group') ? payload.group : previous?.group,
        type: has('type') ? payload.type : previous?.type,
    };
    const r = canonicalize(nav, wanted);
    if (!r.ok) throw new TaxonomyError(`${r.message} Chọn danh mục / nhóm / loại có trên menu, hoặc thêm vào Menu đầu trang trước.`);
    return { category: r.category, group: r.group, type: r.type };
};

module.exports = { loadMenu, normalizeTaxonomy, TaxonomyError };
