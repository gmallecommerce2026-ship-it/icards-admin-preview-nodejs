// src/controllers/serviceRequestAdmin.controller.js — Quản trị "Yêu cầu dịch vụ" (dịch vụ làm hộ của iCards, 25/11/2026)
// GET /api/v1/admin/service-requests          danh sách, lọc trạng thái / dịch vụ, tìm mã / tên / số điện thoại
// GET /api/v1/admin/service-requests/catalog  danh mục dịch vụ + trạng thái (cho bộ lọc)
// PUT /api/v1/admin/service-requests/:id      đổi trạng thái, ghi chú nội bộ (ghi lịch sử, tính lại ngày tự xoá)
const mongoose = require('mongoose');
const C = require('../config/serviceCatalog');
const ServiceRequest = require('../models/serviceRequest.model');

const isId = (id) => mongoose.Types.ObjectId.isValid(id);
const fail = (res, code, message) => res.status(code).json({ status: 'fail', message });
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const staffName = (req) => String(req.user?.username || req.user?.email || 'nhan-vien').slice(0, 60);

exports.catalog = (req, res) => {
    res.json({ status: 'success', data: { services: C.SERVICES.map(s => ({ id: s.id, title: s.title, priceFrom: s.priceFrom })), statuses: C.STATUSES, retention: C.RETENTION } });
};

exports.list = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = 30;
        const filter = {};
        if (C.STATUS_IDS.includes(req.query.status)) filter.status = req.query.status;
        if (C.SERVICE_IDS.includes(req.query.service)) filter.service = req.query.service;
        const q = String(req.query.q || '').trim().slice(0, 60);
        if (q) {
            const re = new RegExp(escapeRe(q), 'i');
            const digits = q.replace(/\D/g, '');
            filter.$or = [{ code: re }, { 'contact.name': re }];
            if (digits.length >= 4) filter.$or.push({ 'contact.phone': new RegExp(escapeRe(digits)) });
        }
        const [items, total, counts] = await Promise.all([
            ServiceRequest.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('user', 'username email').lean(),
            ServiceRequest.countDocuments(filter),
            ServiceRequest.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
        ]);
        res.json({
            status: 'success',
            data: items,
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
            counts: Object.fromEntries(counts.map(c => [c._id, c.n])),
        });
    } catch (e) { next(e); }
};

exports.update = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy yêu cầu.');
        const doc = await ServiceRequest.findById(req.params.id);
        if (!doc) return fail(res, 404, 'Không tìm thấy yêu cầu.');
        const { status, staffNote, note } = req.body || {};
        if (status !== undefined && !C.STATUS_IDS.includes(status)) return fail(res, 400, 'Trạng thái không hợp lệ.');
        if (staffNote !== undefined && String(staffNote).length > 2000) return fail(res, 400, 'Ghi chú tối đa 2.000 ký tự.');
        const now = new Date();
        if (status !== undefined && status !== doc.status) {
            doc.status = status;
            doc.history.push({ status, at: now, by: staffName(req), note: String(note || '').slice(0, 300) });
            doc.purgeAt = C.purgeAtFor(status, doc.createdAt, now);
        }
        if (staffNote !== undefined) doc.staffNote = String(staffNote).trim();
        await doc.save();
        res.json({ status: 'success', data: doc.toObject() });
    } catch (e) { next(e); }
};
