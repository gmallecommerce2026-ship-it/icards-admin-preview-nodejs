// src/controllers/customDomainAdmin.controller.js — gắn tên miền riêng vào trang web cưới (27/11/2026)
// Sau khi khách đồng ý báo giá (yêu cầu dịch vụ "ten-mien-rieng") và iCards đăng ký xong tên miền, trỏ DNS về máy chủ,
// cài SSL (HUONG_DAN_DEPLOY_WEB_MOI.md mục 10c), admin gắn tên miền vào thiệp. active = true thì backend web mở trang thiệp.
const mongoose = require('mongoose');
const Invitation = require('../models/invitation.model');

const normalizeDomain = (raw) => {
    const d = String(raw || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/^www\./, '');
    return /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(d) ? d : '';
};

/** PUT /api/v1/admin/invitations/:id/custom-domain { domain, active }  — domain rỗng = gỡ tên miền */
exports.setCustomDomain = async (req, res, next) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ status: 'fail', message: 'Không tìm thấy thiệp.' });
        const raw = String(req.body?.domain ?? '').trim();
        const col = Invitation.collection;
        const _id = new mongoose.Types.ObjectId(req.params.id);
        if (!(await col.findOne({ _id }, { projection: { _id: 1 } }))) return res.status(404).json({ status: 'fail', message: 'Không tìm thấy thiệp.' });
        if (!raw) {
            await col.updateOne({ _id }, { $unset: { 'website.customDomain': '', 'website.customDomainActive': '', 'website.customDomainAt': '' } });
            return res.json({ status: 'success', data: { domain: '', active: false } });
        }
        const domain = normalizeDomain(raw);
        if (!domain) return res.status(400).json({ status: 'fail', message: 'Tên miền chưa đúng, vd anbinh.vn.' });
        const base = (() => { try { return new URL(process.env.SITE_URL || process.env.FRONTEND_URL || '').host.replace(/^www\./, '').replace(/:\d+$/, ''); } catch (e) { return ''; } })();
        if (base && (domain === base || domain.endsWith(`.${base}`))) return res.status(400).json({ status: 'fail', message: 'Đây là tên miền của web iCards, không gắn được.' });
        const taken = await col.findOne({ 'website.customDomain': domain, _id: { $ne: _id } }, { projection: { _id: 1 } });
        if (taken) return res.status(409).json({ status: 'fail', message: 'Tên miền này đang gắn với thiệp khác.' });
        const active = req.body?.active !== false;
        await col.updateOne({ _id }, { $set: { 'website.customDomain': domain, 'website.customDomainActive': active, 'website.customDomainAt': new Date() } });
        return res.json({ status: 'success', data: { domain, active } });
    } catch (e) {
        if (e && e.code === 11000) return res.status(409).json({ status: 'fail', message: 'Tên miền này đang gắn với thiệp khác.' });
        return next(e);
    }
};
