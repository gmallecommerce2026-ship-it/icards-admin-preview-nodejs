// src/controllers/orderAdmin.controller.js
// Quản trị Đơn hàng + Ví điểm (16/11/2026). API: /api/v1/admin/orders, /api/v1/admin/wallets.
// Lõi: services/walletCore.js (bản y hệt backend công khai); số liệu: config/walletProgram.js.
const mongoose = require('mongoose');
const Order = require('../models/order.model');
const User = require('../models/user.model');
const wallet = require('../services/wallet.service');
const W = require('../config/walletProgram');

const isId = (id) => mongoose.Types.ObjectId.isValid(id);
const fail = (res, code, message) => res.status(code).json({ status: 'fail', message });
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.program = (req, res) => res.json({ status: 'success', data: W.publicProgram() });

exports.list = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = 30;
        const filter = {};
        if (W.ORDER_STATUS_IDS.includes(req.query.status)) filter.status = req.query.status;
        if (req.query.invoice === 'cho-xuat') filter['invoice.status'] = 'cho-xuat'; // yêu cầu hoá đơn chưa xuất (25/11/2026)
        const q = String(req.query.q || '').trim().slice(0, 80);
        if (q) {
            const re = new RegExp(escapeRe(q), 'i');
            const users = await User.find({ $or: [{ username: re }, { email: re }] }).select('_id').limit(50).lean();
            filter.$or = [{ code: re }, { user: { $in: users.map(u => u._id) } }];
        }
        const [items, total, counts, invoicePending, money] = await Promise.all([
            Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select('-spent').populate('user', 'username email').lean(),
            Order.countDocuments(filter),
            Order.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
            Order.countDocuments({ 'invoice.status': 'cho-xuat' }),
            Order.aggregate([{ $match: { status: { $in: ['da-thanh-toan', 'hoan-thanh'] } } }, { $group: { _id: null, cash: { $sum: '$cashPaid' }, points: { $sum: '$points' }, n: { $sum: 1 } } }]),
        ]);
        res.json({
            status: 'success', data: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) },
            counts: Object.fromEntries(counts.map(c => [c._id, c.n])), invoicePending, summary: money[0] || { cash: 0, points: 0, n: 0 },
        });
    } catch (e) { next(e); }
};

exports.detail = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy đơn.');
        const o = await Order.findById(req.params.id).populate('user', 'username email firstName lastName phone').populate('confirmedBy', 'username')
            .populate('items.template', 'title designer').populate('items.invitation', 'name slug guests.emailStatus').populate('items.product', 'title').populate('attribution.partner', 'displayName code').lean();
        if (!o) return fail(res, 404, 'Không tìm thấy đơn.');
        const inv = o.items?.[0]?.invitation;
        const sentGuests = inv?.guests ? inv.guests.filter(g => g.emailStatus === 'Đã gửi').length : 0;
        const refundable = ['da-thanh-toan', 'hoan-thanh'].includes(o.status) && (o.kind !== 'mo-khoa-thiep'
            || (Date.now() - new Date(o.paidAt).getTime() < W.PAYMENT.refundDaysTemplate * 864e5 && sentGuests === 0));
        if (inv) delete inv.guests;
        res.json({ status: 'success', data: { ...o, sentGuests, refundSuggested: refundable } });
    } catch (e) { next(e); }
};

exports.update = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy đơn.');
        const b = req.body || {};
        if (['confirm', 'refund'].includes(b.action) && req.user.role !== 'admin') return fail(res, 403, 'Chỉ quản trị viên xác nhận tiền / hoàn tiền.');
        let r;
        if (b.action === 'confirm') r = await wallet.confirmPayment({ orderId: req.params.id, adminId: req.user._id, paymentRef: b.paymentRef, cashPaid: b.cashPaid, note: b.note });
        else if (b.action === 'cancel') r = await wallet.cancelOrder({ orderId: req.params.id, by: 'admin', note: b.note });
        else if (b.action === 'refund') r = await wallet.refundOrder({ orderId: req.params.id, adminId: req.user._id, note: b.note });
        else if (b.action === 'complete') r = await wallet.completeOrder({ orderId: req.params.id, note: b.note });
        else if (b.action === 'invoice') {
            // Ghi số hoá đơn điện tử đã xuất cho yêu cầu của khách (25/11/2026)
            const number = String(b.invoiceNumber || '').trim().slice(0, 40);
            if (!number) return fail(res, 400, 'Nhập số hoá đơn đã xuất.');
            const o = await Order.findOneAndUpdate({ _id: req.params.id, 'invoice.status': { $in: ['cho-xuat', 'da-xuat'] } },
                { $set: { 'invoice.status': 'da-xuat', 'invoice.number': number, 'invoice.issuedAt': new Date() }, $push: { history: { status: undefined, at: new Date(), by: String(req.user.username || 'admin'), note: `Đã xuất hoá đơn ${number}` } } }, { new: true });
            r = o ? { ok: true, order: o } : { ok: false, reason: 'Đơn này chưa có yêu cầu xuất hoá đơn.' };
        } else if (b.action === 'note') {
            const o = await Order.findByIdAndUpdate(req.params.id, { $set: { adminNote: String(b.adminNote || '').slice(0, 1000) } }, { new: true });
            r = o ? { ok: true, order: o } : { ok: false, reason: 'Không tìm thấy đơn.' };
        } else return fail(res, 400, 'Thao tác không hợp lệ.');
        if (!r.ok) return fail(res, 400, r.reason);
        res.json({ status: 'success', data: { status: r.order.status } });
    } catch (e) { next(e); }
};

exports.wallets = async (req, res, next) => {
    try {
        const q = String(req.query.q || '').trim().slice(0, 80);
        if (q.length < 2) return res.json({ status: 'success', data: [] });
        const re = new RegExp(escapeRe(q), 'i');
        const users = await User.find({ $or: [{ username: re }, { email: re }] }).select('username email role createdAt').limit(20).lean();
        const rows = await Promise.all(users.map(async u => ({ ...u, balance: await wallet.balanceOf(u._id) })));
        res.json({ status: 'success', data: rows });
    } catch (e) { next(e); }
};
exports.wallet = async (req, res, next) => {
    try {
        if (!isId(req.params.userId)) return fail(res, 404, 'Không tìm thấy tài khoản.');
        const user = await User.findById(req.params.userId).select('username email role').lean();
        if (!user) return fail(res, 404, 'Không tìm thấy tài khoản.');
        const balance = await wallet.balanceOf(user._id);
        const [history, orders] = await Promise.all([
            wallet.historyOf(user._id, balance.ambassadorId, 200),
            Order.find({ user: user._id }).sort({ createdAt: -1 }).limit(50).select('code kind status payable points cashDue createdAt').lean(),
        ]);
        res.json({ status: 'success', data: { user, balance, history, orders } });
    } catch (e) { next(e); }
};
exports.adjust = async (req, res, next) => {
    try {
        if (!isId(req.params.userId)) return fail(res, 404, 'Không tìm thấy tài khoản.');
        const r = await wallet.adjust({ userId: new mongoose.Types.ObjectId(req.params.userId), points: req.body?.points, reason: req.body?.reason, note: req.body?.note, adminId: req.user._id });
        if (!r.ok) return fail(res, 400, r.reason);
        res.status(201).json({ status: 'success', data: r.entry });
    } catch (e) { next(e); }
};
