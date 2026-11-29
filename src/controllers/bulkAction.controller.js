// src/controllers/bulkAction.controller.js
// Thao tác hàng loạt theo danh sách chọn (yêu cầu 09/11/2026): chọn từng mẫu thiệp / sản phẩm, chọn nhiều,
// chọn tất cả rồi Di chuyển (đổi danh mục) hoặc Xoá; mẫu thiệp còn Bật / Tắt hiển thị.
// POST /api/v1/admin/templates/bulk-action  { ids: [...], action: 'move' | 'delete' | 'activate' | 'deactivate', category, group, type }
// POST /api/v1/admin/products/bulk-action   { ids: [...], action: 'move' | 'delete', category }
const mongoose = require('mongoose');
const InvitationTemplate = require('../models/invitationTemplate.model');
const Product = require('../models/product.model');
const { normalizeTaxonomy, TaxonomyError } = require('../services/templateTaxonomy.service');

const MAX_IDS = 1000;

const cleanIds = (ids) => {
    if (!Array.isArray(ids)) return [];
    return [...new Set(ids.map(String))].filter(id => mongoose.Types.ObjectId.isValid(id)).slice(0, MAX_IDS);
};
const text = (v) => (typeof v === 'string' ? v.trim() : '');

const templateBulkAction = async (req, res, next) => {
    try {
        const ids = cleanIds(req.body?.ids);
        const action = req.body?.action;
        if (!ids.length) return res.status(400).json({ message: 'Chưa chọn mẫu thiệp nào.' });
        const filter = { _id: { $in: ids } };
        if (action === 'delete') {
            const r = await InvitationTemplate.deleteMany(filter);
            return res.status(200).json({ status: 'success', message: `Đã xoá ${r.deletedCount} mẫu thiệp.`, data: { count: r.deletedCount } });
        }
        if (action === 'activate' || action === 'deactivate') {
            const r = await InvitationTemplate.updateMany(filter, { $set: { isActive: action === 'activate' } });
            return res.status(200).json({ status: 'success', message: `Đã ${action === 'activate' ? 'bật' : 'tắt'} hiển thị ${r.modifiedCount} mẫu.`, data: { count: r.modifiedCount } });
        }
        if (action === 'move') {
            const category = text(req.body.category);
            const group = text(req.body.group);
            const type = text(req.body.type);
            if (!category || !group || !type) return res.status(400).json({ message: 'Cần chọn đủ danh mục, nhóm và loại để di chuyển.' });
            let target;
            try {
                target = (await normalizeTaxonomy({ category, group, type })) || { category, group, type };
            } catch (e) {
                if (e instanceof TaxonomyError) return res.status(400).json({ message: e.message });
                throw e;
            }
            const r = await InvitationTemplate.updateMany(filter, { $set: target });
            return res.status(200).json({ status: 'success', message: `Đã chuyển ${r.modifiedCount} mẫu sang "${target.category} › ${target.group} › ${target.type}".`, data: { count: r.modifiedCount } });
        }
        return res.status(400).json({ message: 'Thao tác không hợp lệ.' });
    } catch (error) {
        next(error);
    }
};

const productBulkAction = async (req, res, next) => {
    try {
        const ids = cleanIds(req.body?.ids);
        const action = req.body?.action;
        if (!ids.length) return res.status(400).json({ message: 'Chưa chọn sản phẩm nào.' });
        const filter = { _id: { $in: ids } };
        if (action === 'delete') {
            const r = await Product.deleteMany(filter);
            return res.status(200).json({ status: 'success', message: `Đã xoá ${r.deletedCount} sản phẩm.`, data: { count: r.deletedCount } });
        }
        if (action === 'move') {
            const category = text(req.body.category);
            if (!category) return res.status(400).json({ message: 'Cần chọn danh mục để di chuyển.' });
            const r = await Product.updateMany(filter, { $set: { category } });
            return res.status(200).json({ status: 'success', message: `Đã chuyển ${r.modifiedCount} sản phẩm sang "${category}".`, data: { count: r.modifiedCount } });
        }
        return res.status(400).json({ message: 'Thao tác không hợp lệ.' });
    } catch (error) {
        next(error);
    }
};

module.exports = { templateBulkAction, productBulkAction };
