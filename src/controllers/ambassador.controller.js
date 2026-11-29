// src/controllers/ambassador.controller.js
// Quản trị Chương trình Đại sứ iCards (14/11/2026). Đường dẫn gốc: /api/v1/admin/ambassadors
//   GET    /                       danh sách hồ sơ (lọc trạng thái, nhóm, tìm kiếm) + số liệu tổng
//   GET    /program                bảng cấp độ thiệp, cấp đại sứ, quy tắc (đọc từ config/ambassadorProgram.js)
//   POST   /evaluate               xét lại toàn bộ lượt giới thiệu ngay (bình thường chạy mỗi đêm)
//   GET    /template-tiers         mẫu thiệp kèm cấp độ + giá đề xuất
//   PUT    /template-tiers         xếp cấp nhiều mẫu, tuỳ chọn áp giá đề xuất         (chỉ admin)
//   PUT    /referrals/:rid         { action: 'reject'|'approve', reason }
//   POST   /referrals/:rid/order   ghi nhận đơn trả phí -> hoa hồng điểm               (chỉ admin)
//   PUT    /ledger/:eid            { status } trao quà lên cấp / huỷ dòng              (chỉ admin)
//   GET    /:id                    chi tiết đại sứ: lượt giới thiệu, sổ điểm
//   PUT    /:id                    { action: 'approve'|'reject'|'suspend'|'reactivate'|'update', ... }
//   POST   /:id/ledger             { kind: 'redeem'|'adjust', points, note }            (chỉ admin)
//   DELETE /:id                    xoá hồ sơ chưa duyệt / bị từ chối, chưa có lượt giới thiệu
const mongoose = require('mongoose');
const Ambassador = require('../models/ambassador.model');
const Referral = require('../models/referral.model');
const Ledger = require('../models/ambassadorLedger.model');
const InvitationTemplate = require('../models/invitationTemplate.model');
const core = require('../services/ambassador.service');
const P = require('../config/ambassadorProgram');
const sendEmail = require('../utils/sendEmail');

const STATUSES = ['pending', 'approved', 'rejected', 'suspended'];
const isId = (id) => mongoose.Types.ObjectId.isValid(id);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fail = (res, code, message) => res.status(code).json({ status: 'fail', message });
const siteUrl = () => (process.env.FRONTEND_URL || 'https://icards.com.vn').replace(/\/+$/, '');

// Thư báo kết quả xét duyệt (không chặn thao tác nếu gửi lỗi, vd máy chưa cấu hình email)
const notify = async (amb, kind) => {
    try {
        const dash = `${siteUrl()}/dai-su-thuong-hieu/bang-dieu-khien`;
        const link = `${siteUrl()}/?ref=${amb.code}`;
        const mail = kind === 'approve' ? {
            subject: 'Chúc mừng! Bạn đã trở thành Đại sứ iCards',
            text: `Chào ${amb.fullName},\n\nHồ sơ Đại sứ iCards của bạn đã được duyệt.\nMã giới thiệu: ${amb.code}\nLink giới thiệu: ${link}\n\nXem điểm, cấp độ và bài đăng mẫu tại: ${dash}\n\nCảm ơn bạn đã đồng hành cùng iCards.com.vn!`,
        } : {
            subject: 'Kết quả xét duyệt hồ sơ Đại sứ iCards',
            text: `Chào ${amb.fullName},\n\nCảm ơn bạn đã đăng ký Đại sứ iCards. Hồ sơ hiện chưa được duyệt${amb.rejectReason ? `: ${amb.rejectReason}` : '.'}\nBạn có thể bổ sung thông tin và gửi lại tại: ${siteUrl()}/dai-su-thuong-hieu\n\nTrân trọng,\niCards.com.vn`,
        };
        await sendEmail({ to: amb.email, ...mail });
    } catch (e) {
        console.warn('[Đại sứ] Không gửi được email thông báo:', e.message);
    }
};

// GET /
exports.list = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
        const filter = {};
        if (STATUSES.includes(req.query.status)) filter.status = req.query.status;
        if (P.APPLICANT_TYPE_IDS.includes(req.query.type)) filter.applicantType = req.query.type;
        if (P.LEVEL_IDS.includes(req.query.level)) filter['stats.level'] = req.query.level;
        const q = String(req.query.q || '').trim().slice(0, 100);
        if (q) {
            const re = new RegExp(escapeRe(q), 'i');
            filter.$or = [{ fullName: re }, { email: re }, { phone: re }, { code: re }];
        }
        const [items, total, counts, totals, pendingGifts, flagged] = await Promise.all([
            Ambassador.find(filter).sort({ status: 1, createdAt: -1 }).skip((page - 1) * limit).limit(limit)
                .populate('user', 'username email').lean(),
            Ambassador.countDocuments(filter),
            Ambassador.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
            Ambassador.aggregate([{ $match: { status: 'approved' } }, {
                $group: { _id: null, registered: { $sum: '$stats.registered' }, qualified: { $sum: '$stats.qualified' }, revenue: { $sum: '$stats.revenue' }, points: { $sum: '$stats.points' }, clicks: { $sum: '$clicks' } },
            }]),
            Ledger.countDocuments({ kind: 'milestone', status: 'pending' }),
            Referral.countDocuments({ status: 'registered', 'flags.0': { $exists: true } }),
        ]);
        res.status(200).json({
            status: 'success',
            data: items,
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
            counts: Object.fromEntries(counts.map(c => [c._id, c.count])),
            summary: { ...(totals[0] || { registered: 0, qualified: 0, revenue: 0, points: 0, clicks: 0 }), pendingGifts, flagged },
        });
    } catch (error) {
        next(error);
    }
};

// GET /program
exports.program = (req, res) => res.status(200).json({ status: 'success', data: P.publicProgram() });

// POST /evaluate
exports.evaluateAll = async (req, res, next) => {
    try {
        const r = await core.evaluateAll();
        res.status(200).json({ status: 'success', message: `Đã xét ${r.ambassadors} đại sứ, thêm ${r.qualified} thành viên hợp lệ.`, data: r });
    } catch (error) {
        next(error);
    }
};

// GET /:id
exports.detail = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy đại sứ.');
        const amb = await Ambassador.findById(req.params.id).populate('user', 'username email createdAt').populate('reviewedBy', 'username').lean();
        if (!amb) return fail(res, 404, 'Không tìm thấy đại sứ.');
        const [referrals, ledger] = await Promise.all([
            Referral.find({ ambassador: amb._id }).sort({ createdAt: -1 }).limit(200)
                .populate('referredUser', 'username email firstName lastName createdAt').lean(),
            Ledger.find({ ambassador: amb._id }).sort({ createdAt: -1 }).limit(200).populate('createdBy', 'username').lean(),
        ]);
        // Hoạt động thật của từng người (thiệp, khách, phản hồi) để admin tự đánh giá lượt có cảnh báo
        const withActivity = await Promise.all(referrals.map(async r => ({ ...r, activity: r.referredUser ? await core.activityOf(r.referredUser._id) : null })));
        res.status(200).json({
            status: 'success',
            data: {
                ambassador: amb,
                level: core.levelView(amb.stats?.level),
                next: P.nextLevelProgress({ members: amb.stats?.qualified || 0, revenue: amb.stats?.revenue || 0, levelId: amb.stats?.level || null }),
                referrals: withActivity,
                ledger,
            },
        });
    } catch (error) {
        next(error);
    }
};

// PUT /:id
exports.update = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy đại sứ.');
        const amb = await Ambassador.findById(req.params.id);
        if (!amb) return fail(res, 404, 'Không tìm thấy đại sứ.');
        const b = req.body || {};
        const action = String(b.action || 'update');
        let mail = null;

        if (b.adminNote !== undefined) amb.adminNote = String(b.adminNote).slice(0, 1000);
        if (b.levelOverride !== undefined) {
            if (b.levelOverride && !P.LEVEL_IDS.includes(b.levelOverride)) return fail(res, 400, 'Cấp đại sứ không hợp lệ.');
            amb.levelOverride = b.levelOverride || '';
        }
        if (b.commissionRateOverride !== undefined) {
            const v = b.commissionRateOverride === null || b.commissionRateOverride === '' ? null : Number(b.commissionRateOverride);
            if (v !== null && (!Number.isFinite(v) || v < 0 || v > 0.5)) return fail(res, 400, 'Tỉ lệ hoa hồng phải từ 0 đến 0,5 (50%).');
            amb.commissionRateOverride = v;
        }
        if (b.code !== undefined || action === 'approve') {
            const wanted = core.normalizeCode(b.code || amb.code || amb.desiredCode) || await core.suggestCode(amb.fullName);
            if (!core.isValidCode(wanted)) return fail(res, 400, 'Mã gồm 4–20 chữ cái không dấu, số hoặc dấu gạch ngang (không dùng ICARDS, ADMIN...).');
            if (await Ambassador.exists({ code: wanted, _id: { $ne: amb._id } })) return fail(res, 409, `Mã ${wanted} đã có người dùng, vui lòng chọn mã khác.`);
            amb.code = wanted;
        }

        if (action === 'approve') {
            amb.status = 'approved';
            amb.approvedAt = amb.approvedAt || new Date();
            amb.rejectReason = '';
            mail = 'approve';
        } else if (action === 'reject') {
            amb.status = 'rejected';
            amb.rejectReason = String(b.rejectReason || '').slice(0, 500);
            mail = 'reject';
        } else if (action === 'suspend') {
            if (amb.status !== 'approved') return fail(res, 400, 'Chỉ tạm dừng được đại sứ đang hoạt động.');
            amb.status = 'suspended';
        } else if (action === 'reactivate') {
            if (amb.status !== 'suspended') return fail(res, 400, 'Chỉ mở lại được đại sứ đang tạm dừng.');
            amb.status = 'approved';
        } else if (action !== 'update') {
            return fail(res, 400, 'Thao tác không hợp lệ.');
        }
        if (action !== 'update') { amb.reviewedBy = req.user._id; amb.reviewedAt = new Date(); }
        await amb.save();
        await core.recompute(amb._id);
        if (mail) notify(amb, mail);
        res.status(200).json({ status: 'success', data: await Ambassador.findById(amb._id).populate('user', 'username email').lean() });
    } catch (error) {
        if (error.code === 11000) return fail(res, 409, 'Mã giới thiệu đã có người dùng.');
        next(error);
    }
};

// DELETE /:id
exports.remove = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy đại sứ.');
        const amb = await Ambassador.findById(req.params.id);
        if (!amb) return fail(res, 404, 'Không tìm thấy đại sứ.');
        if (!['pending', 'rejected'].includes(amb.status) || await Referral.exists({ ambassador: amb._id })) {
            return fail(res, 400, 'Chỉ xoá được hồ sơ chờ duyệt / bị từ chối và chưa có lượt giới thiệu. Đại sứ đã hoạt động thì dùng "Tạm dừng".');
        }
        await amb.deleteOne();
        res.status(200).json({ status: 'success', message: 'Đã xoá hồ sơ.' });
    } catch (error) {
        next(error);
    }
};

const sendResult = (res, result) => (result.ok
    ? res.status(200).json({ status: 'success', data: result })
    : fail(res, 400, result.reason));

// POST /:id/ledger
exports.addEntry = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy đại sứ.');
        sendResult(res, await core.addEntry({ ambassadorId: req.params.id, kind: req.body?.kind, points: req.body?.points, note: req.body?.note, adminId: req.user._id }));
    } catch (error) {
        next(error);
    }
};

// PUT /ledger/:eid
exports.setEntryStatus = async (req, res, next) => {
    try {
        if (!isId(req.params.eid)) return fail(res, 404, 'Không tìm thấy dòng trong sổ điểm.');
        sendResult(res, await core.setEntryStatus({ entryId: req.params.eid, status: req.body?.status }));
    } catch (error) {
        next(error);
    }
};

// PUT /referrals/:rid
exports.updateReferral = async (req, res, next) => {
    try {
        if (!isId(req.params.rid)) return fail(res, 404, 'Không tìm thấy lượt giới thiệu.');
        const action = req.body?.action;
        if (action === 'reject') return sendResult(res, await core.rejectReferral({ referralId: req.params.rid, reason: req.body?.reason }));
        if (action === 'approve') return sendResult(res, await core.approveReferral({ referralId: req.params.rid }));
        return fail(res, 400, 'Thao tác không hợp lệ.');
    } catch (error) {
        next(error);
    }
};

// POST /referrals/:rid/order
exports.recordOrder = async (req, res, next) => {
    try {
        if (!isId(req.params.rid)) return fail(res, 404, 'Không tìm thấy lượt giới thiệu.');
        sendResult(res, await core.recordOrder({
            referralId: req.params.rid, amount: req.body?.amount, kind: req.body?.kind, fee: req.body?.fee,
            note: req.body?.note, adminId: req.user._id,
        }));
    } catch (error) {
        next(error);
    }
};

// GET /template-tiers?q=&tier=&page=
exports.templateTiers = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
        const filter = {};
        const q = String(req.query.q || '').trim().slice(0, 100);
        if (q) {
            const re = new RegExp(escapeRe(q), 'i');
            filter.$or = [{ title: re }, { category: re }, { group: re }, { type: re }];
        }
        const all = await InvitationTemplate.find(filter).select('title category group type imgSrc price originalPrice tier isActive').sort({ displayOrder: 1, createdAt: -1 }).lean();
        const rows = all.map((t) => {
            const purpose = P.purposeOf(t);
            const { tier, inferred } = P.tierOfTemplate(t);
            return { ...t, purpose, tierResolved: tier, inferred, suggestedPrice: P.tierPrice(tier, purpose) };
        });
        const wanted = String(req.query.tier || '');
        const filtered = wanted === 'chua-xep' ? rows.filter(r => r.inferred) : (P.CARD_TIER_IDS.includes(wanted) ? rows.filter(r => r.tierResolved === wanted) : rows);
        const counts = rows.reduce((m, r) => { m[r.tierResolved] = (m[r.tierResolved] || 0) + 1; if (r.inferred) m['chua-xep'] = (m['chua-xep'] || 0) + 1; return m; }, {});
        res.status(200).json({
            status: 'success',
            data: filtered.slice((page - 1) * limit, page * limit),
            pagination: { page, limit, total: filtered.length, pages: Math.ceil(filtered.length / limit) },
            counts: { ...counts, all: rows.length },
        });
    } catch (error) {
        next(error);
    }
};

// PUT /template-tiers { ids: [], tier, applyPrice }
exports.setTemplateTiers = async (req, res, next) => {
    try {
        const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).filter(isId).slice(0, 500);
        const tier = String(req.body?.tier || '');
        if (!ids.length) return fail(res, 400, 'Chưa chọn mẫu thiệp nào.');
        if (tier && !P.CARD_TIER_IDS.includes(tier)) return fail(res, 400, 'Cấp độ thiệp không hợp lệ.');
        const templates = await InvitationTemplate.find({ _id: { $in: ids } }).select('category group type title').lean();
        const ops = templates.map((t) => {
            const $set = { tier };
            if (req.body?.applyPrice && tier) {
                const price = P.tierPrice(tier, P.purposeOf(t));
                $set.price = price;
                $set.originalPrice = price;
            }
            return { updateOne: { filter: { _id: t._id }, update: { $set } } };
        });
        if (ops.length) await InvitationTemplate.bulkWrite(ops);
        res.status(200).json({ status: 'success', message: `Đã cập nhật ${ops.length} mẫu thiệp.`, data: { updated: ops.length } });
    } catch (error) {
        next(error);
    }
};
