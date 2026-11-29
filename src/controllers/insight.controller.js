// src/controllers/insight.controller.js — Phễu khách hàng + lỗi giao diện (25/11/2026, P0 đo lường)
// Phễu tính thẳng từ database (không cần công cụ ngoài): nhóm người đăng ký trong N ngày gần nhất, bao nhiêu người
// tạo thiệp -> gửi khách đầu tiên -> có khách trả lời -> thành "sự kiện hoạt động" -> trả tiền.
// "Sự kiện hoạt động" = thiệp có ít nhất 5 khách hoặc 1 khách trả lời thật (cùng định nghĩa thiệp hợp lệ của Đại sứ).
const mongoose = require('mongoose');
const User = require('../models/user.model');
const Order = require('../models/order.model');
const ClientError = require('../models/clientError.model');

const DAY = 86400000;
const DAYS = [7, 30, 90, 365];

exports.funnel = async (req, res, next) => {
    try {
        const days = DAYS.includes(Number(req.query.days)) ? Number(req.query.days) : 30;
        const from = new Date(Date.now() - days * DAY);
        const cohort = await User.find({ createdAt: { $gte: from }, $or: [{ role: 'user' }, { role: { $exists: false } }] })
            .select('_id signupFrom.kind').lean();
        const ids = cohort.map(u => u._id);
        const fromFooter = cohort.filter(u => u.signupFrom?.kind === 'thiep').length;
        // Thiệp của nhóm này (bỏ thiệp trong thùng rác). Ghi thẳng collection vì model thiệp ở admin là bản rút gọn.
        const per = ids.length ? await mongoose.connection.collection('invitations').aggregate([
            { $match: { user: { $in: ids }, deletedAt: null } },
            { $project: {
                user: 1,
                guests: { $size: { $ifNull: ['$guests', []] } },
                sent: { $gt: [{ $size: { $filter: { input: { $ifNull: ['$guests', []] }, as: 'g', cond: { $ifNull: ['$$g.invitedAt', false] } } } }, 0] },
                replied: { $gt: [{ $size: { $filter: { input: { $ifNull: ['$guests', []] }, as: 'g', cond: { $ifNull: ['$$g.respondedAt', false] } } } }, 0] },
            } },
            { $group: { _id: '$user', inv: { $sum: 1 }, sent: { $max: '$sent' }, replied: { $max: '$replied' }, active: { $max: { $or: [{ $gte: ['$guests', 5] }, '$replied'] } } } },
        ]).toArray() : [];
        const paidUsers = ids.length ? await Order.distinct('user', { user: { $in: ids }, status: { $in: ['da-thanh-toan', 'hoan-thanh'] } }) : [];
        const steps = [
            { id: 'dang-ky', label: 'Đăng ký', n: ids.length },
            { id: 'tao-thiep', label: 'Tạo thiệp', n: per.length },
            { id: 'gui-khach', label: 'Gửi khách đầu tiên', n: per.filter(p => p.sent).length },
            { id: 'co-tra-loi', label: 'Có khách trả lời', n: per.filter(p => p.replied).length },
            { id: 'hoat-dong', label: 'Sự kiện hoạt động', n: per.filter(p => p.active).length },
            { id: 'tra-tien', label: 'Trả tiền', n: paidUsers.length },
        ];
        // Toàn hệ thống trong cùng khoảng thời gian (không chỉ nhóm mới đăng ký)
        const inv = mongoose.connection.collection('invitations');
        const [invCreated, revenue] = await Promise.all([
            inv.countDocuments({ createdAt: { $gte: from }, deletedAt: null }),
            Order.aggregate([{ $match: { paidAt: { $gte: from }, status: { $in: ['da-thanh-toan', 'hoan-thanh'] } } }, { $group: { _id: null, cash: { $sum: '$cashPaid' }, n: { $sum: 1 } } }]),
        ]);
        res.json({ status: 'success', data: { days, from, steps, fromFooter, totals: { invitations: invCreated, paidOrders: revenue[0]?.n || 0, cash: revenue[0]?.cash || 0 } } });
    } catch (e) { next(e); }
};

exports.clientErrors = async (req, res, next) => {
    try {
        const items = await ClientError.find({}).sort({ lastAt: -1 }).limit(100).lean();
        res.json({ status: 'success', data: items });
    } catch (e) { next(e); }
};

exports.clearClientError = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'Không tìm thấy.' });
        await ClientError.deleteOne({ _id: req.params.id });
        res.json({ status: 'success' });
    } catch (e) { next(e); }
};
