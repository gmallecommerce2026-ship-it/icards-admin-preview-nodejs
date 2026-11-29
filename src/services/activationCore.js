// src/services/activationCore.js — Gói đối tác B2B bằng mã kích hoạt (26/11/2026, P2)
// Admin tạo lô mã cho đối tác đã duyệt; khách (cặp đôi) nhập mã để mở khoá thiệp; đối tác xem mã đã dùng.
// Dùng chung cho 2 backend: bản ở icards-dashboard-backend-master phải giống hệt.
const crypto = require('crypto');
const P = require('../config/partnerProgram');
const W = require('../config/walletProgram');

class ActivationError extends Error {
    constructor(message, status = 400) { super(message); this.status = status; }
}
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const rand = (n) => Array.from(crypto.randomBytes(n), b => ALPHA[b % ALPHA.length]).join('');
const normCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^ICD/, '');
const fmtCode = (raw) => `ICD-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
const VN = 7 * 3600 * 1000;

/** Giá tham khảo một lô: giá mẫu theo cấp x số mã, trừ chiết khấu doanh nghiệp (10 mã -20%, 50 mã -30%) */
const batchQuote = (qty, unitPrice) => {
    const q = Math.max(0, Math.round(Number(qty) || 0));
    const rule = [...P.ENTERPRISE_DISCOUNTS].sort((a, b) => b.minCards - a.minCards).find(r => q >= r.minCards);
    const pct = rule ? rule.pct : 0;
    const subtotal = q * Math.max(0, Math.round(Number(unitPrice) || 0));
    return { qty: q, unitPrice, pct, subtotal, total: Math.round(subtotal * (1 - pct / 100)) };
};

module.exports = function createActivationCore({ ActivationCode, Partner, Invitation, Order }) {
    /** Admin: tạo lô. body = { partnerId, segment, qty (1–500), maxPrice, expiresAt, branding, note } */
    const createBatch = async (body = {}, adminId, now = new Date()) => {
        const partner = await Partner.findById(body.partnerId).select('displayName status').lean();
        if (!partner || partner.status !== 'da-duyet') throw new ActivationError('Chọn một đối tác đang hợp tác.', 404);
        const qty = Math.round(Number(body.qty) || 0);
        if (qty < 1 || qty > 500) throw new ActivationError('Mỗi lô từ 1 đến 500 mã.');
        const segment = ActivationCode.SEGMENTS.includes(body.segment) ? body.segment : 'doanh-nghiep';
        const expiresAt = body.expiresAt ? new Date(body.expiresAt) : new Date(now.getTime() + 365 * 24 * 3600 * 1000);
        if (Number.isNaN(expiresAt.getTime()) || expiresAt <= now) throw new ActivationError('Hạn dùng phải sau hôm nay.');
        const batch = `LO-${new Date(now.getTime() + VN).toISOString().slice(2, 10).replace(/-/g, '')}-${rand(4)}`;
        const docs = [];
        const seen = new Set();
        while (docs.length < qty) {
            const raw = rand(8);
            if (!seen.has(raw)) {
                seen.add(raw);
                docs.push({ code: fmtCode(raw), batch, partner: partner._id, segment, maxPrice: Math.max(0, Math.round(Number(body.maxPrice) || 0)), expiresAt, branding: body.branding !== false, note: String(body.note || '').slice(0, 300), createdBy: adminId });
            }
        }
        await ActivationCode.insertMany(docs, { ordered: false });
        return { batch, partner: partner.displayName, qty, codes: docs.map(d => d.code), quote: batchQuote(qty, docs[0].maxPrice) };
    };

    const listBatches = async ({ partnerId } = {}) => {
        const match = partnerId ? { partner: partnerId } : {};
        const rows = await ActivationCode.aggregate([
            { $match: match },
            { $group: { _id: '$batch', partner: { $first: '$partner' }, segment: { $first: '$segment' }, maxPrice: { $first: '$maxPrice' }, expiresAt: { $first: '$expiresAt' }, createdAt: { $min: '$createdAt' }, total: { $sum: 1 }, used: { $sum: { $cond: [{ $ifNull: ['$usedAt', false] }, 1, 0] } }, revoked: { $sum: { $cond: [{ $ifNull: ['$revokedAt', false] }, 1, 0] } } } },
            { $sort: { createdAt: -1 } },
        ]);
        const partners = new Map((await Partner.find({ _id: { $in: rows.map(r => r.partner) } }).select('displayName').lean()).map(p => [String(p._id), p.displayName]));
        return rows.map(r => ({ batch: r._id, partnerName: partners.get(String(r.partner)) || '', ...r, _id: undefined }));
    };

    const batchCsv = async (batch) => {
        const codes = await ActivationCode.find({ batch }).populate('invitation', 'name settings.eventDate').sort({ code: 1 }).lean();
        const cell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
        const rows = [['Mã', 'Trạng thái', 'Hạn dùng', 'Dùng lúc', 'Thiệp', 'Ngày sự kiện']].concat(codes.map(c => [
            c.code, c.revokedAt ? 'Đã huỷ' : c.usedAt ? 'Đã dùng' : 'Chưa dùng', c.expiresAt ? new Date(c.expiresAt).toLocaleDateString('vi-VN') : '',
            c.usedAt ? new Date(c.usedAt).toLocaleString('vi-VN') : '', c.invitation?.name || '', c.invitation?.settings?.eventDate ? new Date(c.invitation.settings.eventDate).toLocaleDateString('vi-VN') : '']));
        return `﻿${rows.map(r => r.map(cell).join(',')).join('\n')}\n`;
    };

    const revoke = async (code, adminId) => {
        const r = await ActivationCode.findOneAndUpdate({ code: fmtCode(normCode(code)), usedAt: null, revokedAt: null }, { $set: { revokedAt: new Date(), note: `Huỷ bởi quản trị ${adminId || ''}`.trim() } }, { new: true });
        if (!r) throw new ActivationError('Không có mã chưa dùng này.', 404);
        return { code: r.code, revokedAt: r.revokedAt };
    };

    /** Khách nhập mã để mở khoá thiệp của mình */
    const redeem = async (userId, { invitationId, code } = {}, now = new Date()) => {
        const raw = normCode(code);
        if (raw.length !== 8) throw new ActivationError('Mã kích hoạt gồm 8 ký tự, dạng ICD-XXXX-XXXX.');
        const inv = await Invitation.findOne({ _id: invitationId, user: userId, deletedAt: null }).populate('template', 'title price');
        if (!inv) throw new ActivationError('Không tìm thấy thiệp của bạn.', 404);
        const access = W.accessOf(inv);
        if (!access.locked) throw new ActivationError('Thiệp này đã được mở khoá.');
        const c = await ActivationCode.findOne({ code: fmtCode(raw) }).populate('partner', 'displayName slug publicProfile status');
        if (!c || c.revokedAt) throw new ActivationError('Mã không đúng.', 404);
        if (c.usedAt) throw new ActivationError('Mã này đã được dùng.', 409);
        if (c.expiresAt && c.expiresAt < now) throw new ActivationError('Mã đã hết hạn.', 410);
        // Mã mở khoá giá thiệp (199.000đ); người gửi thêm trả riêng 50.000đ / người. maxPrice (lô cũ) so với giá thiệp, không tính người gửi
        if (c.maxPrice > 0 && W.PRICING.cardPrice > c.maxPrice) throw new ActivationError(`Mã dùng cho thiệp giá tới ${new Intl.NumberFormat('vi-VN').format(c.maxPrice)}đ. Bạn liên hệ đối tác.`);
        // Giữ mã trước (lệnh có điều kiện: hai người nhập cùng lúc chỉ một người được)
        const took = await ActivationCode.findOneAndUpdate({ _id: c._id, usedAt: null }, { $set: { usedAt: now, usedBy: userId, invitation: inv._id } }, { new: true });
        if (!took) throw new ActivationError('Mã này đã được dùng.', 409);
        const orderCode = `MA${raw}`;
        inv.set('unlock', { paidAt: now, orderCode, via: 'ma-kich-hoat', senders: 0 }); // mã chỉ gồm giá thiệp
        if (c.branding && c.partner && c.partner.status === 'da-duyet') {
            inv.set('sponsor', { partner: c.partner._id, name: c.partner.displayName, slug: c.partner.publicProfile ? c.partner.slug : '', segment: c.segment });
        }
        await inv.save();
        try {
            await Order.create({ code: orderCode, user: userId, kind: 'mo-khoa-thiep', status: 'hoan-thanh', paidAt: now,
                items: [{ template: inv.template?._id, invitation: inv._id, title: `Mở khoá bằng mã ${c.code}`, unitPrice: W.PRICING.cardPrice, qty: 1, senders: 0 }],
                subtotal: W.PRICING.cardPrice, discount: W.PRICING.cardPrice, payable: 0, discountNote: `Mã kích hoạt của ${c.partner?.displayName || 'đối tác'}` });
        } catch (e) { /* đơn chỉ để thống kê; thiệp đã mở khoá */ }
        return { unlocked: true, code: c.code, sponsor: c.branding ? (c.partner?.displayName || '') : '' };
    };

    /** Đối tác xem mã của mình (tên thiệp + ngày, không có dữ liệu khách) */
    const partnerView = async (userId) => {
        const partners = await Partner.find({ user: userId, status: 'da-duyet' }).select('_id displayName kind').lean();
        if (!partners.length) throw new ActivationError('Tài khoản này chưa là đối tác đang hợp tác.', 403);
        const ids = partners.map(p => p._id);
        const codes = await ActivationCode.find({ partner: { $in: ids } }).populate('invitation', 'name settings.eventDate settings.invitationType').sort({ createdAt: -1 }).limit(2000).lean();
        return {
            partners: partners.map(p => p.displayName),
            batches: await listBatches({ partnerId: { $in: ids } }),
            codes: codes.map(c => ({ code: c.code, batch: c.batch, status: c.revokedAt ? 'huy' : c.usedAt ? 'da-dung' : (c.expiresAt && c.expiresAt < new Date() ? 'het-han' : 'chua-dung'), expiresAt: c.expiresAt, usedAt: c.usedAt,
                invitation: c.invitation ? { name: c.invitation.name, eventDate: c.invitation.settings?.eventDate || null, type: c.invitation.settings?.invitationType || '' } : null })),
        };
    };

    return { ActivationError, createBatch, listBatches, batchCsv, revoke, redeem, partnerView, batchQuote, _internals: { normCode, fmtCode } };
};
