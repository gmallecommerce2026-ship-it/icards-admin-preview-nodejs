// src/services/ambassadorCore.js
// Lõi xử lý Chương trình Đại sứ iCards (14/11/2026): gắn mã giới thiệu, xét thành viên hợp lệ, cộng điểm,
// lên cấp + quà lên cấp, ghi nhận đơn trả phí, dùng điểm, huỷ lượt gian lận.
// Không gắn với model của riêng backend nào: createCore({ Ambassador, Referral, Ledger, Invitation, User }).
// BẢN SAO Y HỆT ở icards-dashboard-backend-master/src/services/ambassadorCore.js (kiểm thử 5_kiem-thu/dai-su.js so sánh).
const crypto = require('crypto');
const P = require('../config/ambassadorProgram');

const { RULES } = P;
const DAY = 24 * 60 * 60 * 1000;
const VN_OFFSET = 7 * 60 * 60 * 1000;

const addMonths = (date, months) => {
    const d = new Date(date);
    d.setMonth(d.getMonth() + months);
    return d;
};
const startOfVnDay = (now) => new Date(Math.floor((now + VN_OFFSET) / DAY) * DAY - VN_OFFSET);

const RESERVED_CODES = ['ICARDS', 'ADMIN', 'GMALL', 'TEST', 'NULL', 'UNDEFINED'];
const normalizeCode = (raw) => String(raw || '').trim().toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9-]/g, '').slice(0, 20);
// 16/11/2026: mã bắt đầu bằng TG- / DT- / DN- dành cho link riêng của designer / đối tác (config/partnerProgram.js)
const isValidCode = (code) => /^[A-Z0-9][A-Z0-9-]{2,18}[A-Z0-9]$/.test(code) && !RESERVED_CODES.includes(code) && !/^(TG|DT|DN)-/.test(code);

const stripAccents = (s = '') => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

/** Tên che bớt cho đại sứ xem: "Nguyễn Văn An" -> "Nguyễn V. A."; "thanhnguyen" -> "th***". Không bao giờ lộ email/SĐT. */
const maskName = (user) => {
    const full = [user?.lastName, user?.firstName].filter(Boolean).join(' ').trim() || String(user?.username || '');
    const parts = full.split(/\s+/).filter(Boolean);
    if (!parts.length) return 'Thành viên';
    if (parts.length === 1) return `${parts[0].slice(0, 2)}***`;
    return `${parts[0]} ${parts.slice(1).map(p => `${p.charAt(0).toUpperCase()}.`).join(' ')}`;
};
/** Tên đại sứ hiện cho người được giới thiệu: chỉ tên gọi (từ cuối), vd "Nguyễn Thị Lan" -> "Lan". */
const shortName = (fullName = '') => String(fullName).trim().split(/\s+/).pop() || 'bạn của bạn';

const fingerprintOf = (req) => {
    if (!req) return '';
    const ip = String(req.ip || req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
    const ua = String(req.headers?.['user-agent'] || '');
    if (!ip && !ua) return '';
    return crypto.createHash('sha256').update(`${process.env.JWT_SECRET || 'icards'}|${ip}|${ua}`).digest('hex').slice(0, 24);
};

const ledgerItems = (items = []) => items.map(it => ({ ...it, label: P.itemLabel(it), value: P.itemValue(it) }));

module.exports = function createCore({ Ambassador, Referral, Ledger, Invitation, User }) {
    const isDup = (e) => e && e.code === 11000;

    /** Mã gợi ý từ họ tên: "Nguyễn Thị Lan" -> "LAN" + 3 số, đảm bảo chưa ai dùng. */
    const suggestCode = async (fullName = '') => {
        const words = stripAccents(fullName).toUpperCase().replace(/[^A-Z\s]/g, '').split(/\s+/).filter(Boolean);
        const base = ((words[words.length - 1] || 'ICARDS') + (words.length > 1 ? words[0].charAt(0) : '')).slice(0, 10);
        for (let i = 0; i < 20; i += 1) {
            const code = `${base}${Math.floor(100 + Math.random() * 900)}`;
            // eslint-disable-next-line no-await-in-loop
            if (isValidCode(code) && !(await Ambassador.exists({ code }))) return code;
        }
        return `DS${Date.now().toString(36).toUpperCase()}`;
    };

    /**
     * Gắn mã giới thiệu cho tài khoản mới. Không bao giờ ném lỗi nghiệp vụ: trả { ok, reason }.
     * source: 'link' (bấm link ?ref=) | 'code' (tự gõ mã lúc đăng ký)
     */
    const attachReferral = async ({ user, code, source = 'link', req }) => {
        const c = normalizeCode(code);
        if (!user || !user._id) return { ok: false, reason: 'Chưa đăng nhập.' };
        if (user.role && user.role !== 'user') return { ok: false, reason: 'Tài khoản nhân viên iCards không tham gia chương trình giới thiệu.' };
        if (!isValidCode(c)) return { ok: false, reason: 'Mã giới thiệu không hợp lệ.' };
        const amb = await Ambassador.findOne({ code: c, status: 'approved' }).select('_id user code +fingerprint').lean();
        if (!amb) return { ok: false, reason: 'Mã giới thiệu không tồn tại hoặc đã ngừng hoạt động.' };
        if (String(amb.user) === String(user._id)) return { ok: false, reason: 'Bạn không thể dùng mã giới thiệu của chính mình.' };
        const createdAt = new Date(user.createdAt || Date.now()).getTime();
        if (Date.now() - createdAt > RULES.claimWindowDays * DAY) {
            return { ok: false, reason: `Mã giới thiệu chỉ áp dụng cho tài khoản tạo chưa quá ${RULES.claimWindowDays} ngày.` };
        }
        if (await Referral.exists({ referredUser: user._id })) return { ok: false, reason: 'Tài khoản đã được ghi nhận giới thiệu trước đó.' };
        if (await Ambassador.exists({ user: user._id, status: { $in: ['approved', 'suspended'] } })) {
            return { ok: false, reason: 'Tài khoản đại sứ không được ghi nhận là thành viên được giới thiệu.' };
        }
        const fingerprint = fingerprintOf(req);
        const flags = [];
        if (fingerprint) {
            if (amb.fingerprint && amb.fingerprint === fingerprint) flags.push('trung-thiet-bi-dai-su');
            const dup = await Referral.exists({ ambassador: amb._id, fingerprint, createdAt: { $gt: new Date(Date.now() - 30 * DAY) } });
            if (dup) flags.push('trung-thiet-bi');
        }
        try {
            const referral = await Referral.create({ ambassador: amb._id, code: c, referredUser: user._id, source: source === 'code' ? 'code' : 'link', fingerprint, flags });
            await Ambassador.updateOne({ _id: amb._id }, { $inc: { 'stats.registered': 1 } });
            return { ok: true, code: c, referralId: referral._id };
        } catch (e) {
            if (isDup(e)) return { ok: false, reason: 'Tài khoản đã được ghi nhận giới thiệu trước đó.' };
            throw e;
        }
    };

    /** Hoạt động thật của người được giới thiệu: số thiệp, số khách nhiều nhất trên 1 thiệp, số phản hồi (RSVP + lời chúc). */
    const activityOf = async (userId) => {
        const invs = await Invitation.find({ user: userId }).select('_id guests.status wishes').lean();
        let maxGuests = 0;
        let responses = 0;
        invs.forEach((inv) => {
            const guests = inv.guests || [];
            maxGuests = Math.max(maxGuests, guests.length);
            responses += guests.filter(g => g.status && g.status !== 'pending').length + (inv.wishes || []).length;
        });
        if (invs.length) {
            // Lời chúc gửi từ trang thiệp nằm ở collection "wishes" (backend admin không có model Wish nên đọc thẳng collection)
            responses += await Invitation.db.collection('wishes').countDocuments({ invitation: { $in: invs.map(i => i._id) } });
        }
        return { invitations: invs.length, maxGuests, responses };
    };
    const isQualifiedActivity = (a) => a.invitations > 0 && (a.maxGuests >= RULES.qualifyMinGuests || a.responses >= RULES.qualifyMinResponses);

    const awardMember = async (ambassadorId, referral) => {
        try {
            await Ledger.create({
                ambassador: ambassadorId, kind: 'member', points: RULES.memberPoints, status: 'available',
                referral: referral._id, expiresAt: addMonths(Date.now(), RULES.pointsExpireMonths), note: 'Thành viên hợp lệ',
            });
        } catch (e) {
            if (!isDup(e)) throw e;
        }
    };

    const markQualified = async (referral, ambassadorId) => {
        referral.status = 'qualified';
        referral.qualifiedAt = new Date();
        referral.flags = [];
        await referral.save();
        await awardMember(ambassadorId, referral);
    };

    /** Số dư điểm còn hạn (điểm âm do dùng điểm luôn được trừ). */
    const balance = async (ambassadorId) => {
        const now = new Date();
        const agg = await Ledger.aggregate([
            {
                $match: {
                    ambassador: ambassadorId, status: { $ne: 'reversed' },
                    $or: [{ points: { $lt: 0 } }, { expiresAt: null }, { expiresAt: { $gt: now } }],
                },
            },
            { $group: { _id: null, points: { $sum: '$points' } } },
        ]);
        return Math.max(0, agg[0]?.points || 0);
    };

    /** Tính lại số liệu, cấp và tạo quà lên cấp còn thiếu. Trả về hồ sơ đã cập nhật. */
    const recompute = async (ambassadorId) => {
        const amb = await Ambassador.findById(ambassadorId);
        if (!amb) return null;
        const [counts, revenueAgg] = await Promise.all([
            Referral.aggregate([{ $match: { ambassador: amb._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
            Referral.aggregate([{ $match: { ambassador: amb._id, status: { $ne: 'rejected' } } }, { $group: { _id: null, revenue: { $sum: '$revenue' } } }]),
        ]);
        const by = Object.fromEntries(counts.map(c => [c._id, c.n]));
        const qualified = by.qualified || 0;
        const registered = (by.registered || 0) + qualified;
        const revenue = revenueAgg[0]?.revenue || 0;
        const auto = P.levelFor({ members: qualified, revenue });
        const manual = P.levelById(amb.levelOverride);
        const level = manual && (!auto || manual.rank > auto.rank) ? manual : auto;

        if (level && amb.status === 'approved') {
            const have = new Set((await Ledger.find({ ambassador: amb._id, kind: 'milestone' }).select('level').lean()).map(l => l.level));
            for (const lv of P.AMBASSADOR_LEVELS.filter(l => l.rank <= level.rank && !have.has(l.id))) {
                try {
                    // eslint-disable-next-line no-await-in-loop
                    await Ledger.create({
                        ambassador: amb._id, kind: 'milestone', level: lv.id, points: lv.milestone.points, status: 'pending',
                        items: ledgerItems(lv.milestone.items), expiresAt: addMonths(Date.now(), RULES.pointsExpireMonths),
                        note: `Quà lên cấp ${lv.name}`,
                    });
                } catch (e) {
                    if (!isDup(e)) throw e;
                }
            }
        }
        amb.stats = { registered, qualified, revenue, points: await balance(amb._id), level: level ? level.id : '', updatedAt: new Date() };
        await amb.save();
        return amb;
    };

    /** Xét các lượt giới thiệu đã qua thời gian chờ. Lượt có cảnh báo để admin xem, không tự tính. */
    const evaluate = async (ambassadorId, { now = Date.now() } = {}) => {
        const amb = await Ambassador.findById(ambassadorId).select('_id status').lean();
        if (!amb) return null;
        let qualifiedNow = 0;
        if (amb.status === 'approved') {
            const pending = await Referral.find({
                ambassador: amb._id, status: 'registered', flags: { $size: 0 }, createdAt: { $lte: new Date(now - RULES.holdDays * DAY) },
            }).sort({ createdAt: 1 }).limit(500);
            let today = await Referral.countDocuments({ ambassador: amb._id, status: 'qualified', qualifiedAt: { $gte: startOfVnDay(now) } });
            for (const r of pending) {
                if (today >= RULES.dailyQualifiedCap) break; // phần còn lại để ngày mai
                // eslint-disable-next-line no-await-in-loop
                if (!isQualifiedActivity(await activityOf(r.referredUser))) continue;
                // eslint-disable-next-line no-await-in-loop
                await markQualified(r, amb._id);
                today += 1;
                qualifiedNow += 1;
            }
        }
        const updated = await recompute(amb._id);
        return { ambassador: updated, qualifiedNow };
    };

    const evaluateAll = async () => {
        const ids = await Referral.distinct('ambassador', { status: 'registered' });
        let qualified = 0;
        for (const id of ids) {
            // eslint-disable-next-line no-await-in-loop
            const r = await evaluate(id);
            qualified += r?.qualifiedNow || 0;
        }
        return { ambassadors: ids.length, qualified };
    };

    // ------------------------------------------------------------------
    // Thao tác của admin
    // ------------------------------------------------------------------

    /**
     * Ghi nhận đơn trả phí (đã thanh toán, không hoàn tiền) của người được giới thiệu -> hoa hồng điểm theo cấp.
     * kind 'icards' (mặc định): thiệp / thiết kế iCards, tính trên số tiền khách trả.
     * kind 'doi-tac': hàng / dịch vụ của đối tác, hoa hồng và doanh thu hợp lệ tính trên phí iCards thu (fee).
     */
    const recordOrder = async ({ referralId, amount, kind = 'icards', fee, note = '', adminId, orderId }) => {
        const value = Math.round(Number(amount) || 0);
        const orderKind = kind || 'icards';
        const baseCheck = P.commissionBase({ kind: orderKind, amount: value, fee });
        if (!baseCheck.ok) return { ok: false, reason: baseCheck.reason };
        const base = baseCheck.base;
        const referral = await Referral.findById(referralId);
        if (!referral) return { ok: false, reason: 'Không tìm thấy lượt giới thiệu.' };
        if (referral.status === 'rejected') return { ok: false, reason: 'Lượt giới thiệu đã bị huỷ.' };
        if (Date.now() > addMonths(referral.createdAt, RULES.attributionMonths).getTime()) {
            return { ok: false, reason: `Đã quá ${RULES.attributionMonths} tháng kể từ ngày đăng ký, đơn không còn tính cho đại sứ.` };
        }
        const amb = await Ambassador.findById(referral.ambassador);
        if (!amb || amb.status !== 'approved') return { ok: false, reason: 'Đại sứ không ở trạng thái hoạt động.' };
        // Mua dịch vụ là hành động giá trị: lượt chưa hợp lệ được tính hợp lệ luôn
        if (referral.status === 'registered') await markQualified(referral, amb._id);
        const levelId = amb.stats?.level || (await recompute(amb._id))?.stats?.level || P.AMBASSADOR_LEVELS[0].id;
        const points = P.commissionPoints(base, levelId, amb.commissionRateOverride);
        // Doanh thu hợp lệ (xét cấp) = tiền iCards thực thu: cả đơn với thiệp iCards, chỉ phần phí với đơn đối tác
        referral.revenue = (referral.revenue || 0) + base;
        if (!referral.firstPaidAt) referral.firstPaidAt = new Date();
        await referral.save();
        const defaultNote = orderKind === 'doi-tac'
            ? 'Đơn hàng / dịch vụ đối tác của thành viên được giới thiệu'
            : 'Đơn trả phí của thành viên được giới thiệu';
        const entry = await Ledger.create({
            ambassador: amb._id, kind: 'commission', points, status: 'available', referral: referral._id, orderAmount: value,
            orderKind, baseAmount: base, ...(orderId ? { order: orderId } : {}),
            level: levelId, note: String(note).slice(0, 300) || defaultNote,
            expiresAt: addMonths(Date.now(), RULES.pointsExpireMonths), createdBy: adminId,
        });
        await recompute(amb._id);
        return { ok: true, entry, points };
    };

    /**
     * Đơn hàng trên web bị hoàn tiền (16/11/2026): huỷ hoa hồng đã ghi cho đơn đó và trừ lại doanh thu hợp lệ.
     * Lượt giới thiệu vẫn giữ trạng thái hợp lệ (người được giới thiệu đã dùng thật).
     */
    const reverseOrderCommission = async ({ orderId }) => {
        const entries = await Ledger.find({ order: orderId, kind: 'commission', status: { $ne: 'reversed' } });
        for (const e of entries) {
            e.status = 'reversed';
            // eslint-disable-next-line no-await-in-loop
            await e.save();
            if (e.referral) {
                // eslint-disable-next-line no-await-in-loop
                await Referral.updateOne({ _id: e.referral }, { $inc: { revenue: -(e.baseAmount || e.orderAmount || 0) } });
                // eslint-disable-next-line no-await-in-loop
                await Referral.updateOne({ _id: e.referral, revenue: { $lt: 0 } }, { $set: { revenue: 0 } });
            }
            // eslint-disable-next-line no-await-in-loop
            await recompute(e.ambassador);
        }
        return { ok: true, reversed: entries.length };
    };

    /** Dùng điểm (points > 0 sẽ trừ) hoặc điều chỉnh tay (adjust: +/-). */
    const addEntry = async ({ ambassadorId, kind, points, note = '', adminId }) => {
        const n = Math.round(Number(points) || 0);
        if (!['redeem', 'adjust'].includes(kind) || n === 0) return { ok: false, reason: 'Số điểm không hợp lệ.' };
        if (!String(note).trim()) return { ok: false, reason: 'Vui lòng ghi chú lý do.' };
        const amb = await Ambassador.findById(ambassadorId).select('_id').lean();
        if (!amb) return { ok: false, reason: 'Không tìm thấy đại sứ.' };
        const delta = kind === 'redeem' ? -Math.abs(n) : n;
        if (delta < 0 && (await balance(amb._id)) < -delta) return { ok: false, reason: 'Số dư điểm không đủ.' };
        const entry = await Ledger.create({
            ambassador: amb._id, kind, points: delta, status: 'available', note: String(note).slice(0, 300), createdBy: adminId,
            expiresAt: delta > 0 ? addMonths(Date.now(), RULES.pointsExpireMonths) : undefined,
        });
        await recompute(amb._id);
        return { ok: true, entry };
    };

    /** Đánh dấu quà lên cấp đã trao / chưa trao, hoặc huỷ một dòng trong sổ. */
    const setEntryStatus = async ({ entryId, status }) => {
        const entry = await Ledger.findById(entryId);
        if (!entry) return { ok: false, reason: 'Không tìm thấy dòng trong sổ điểm.' };
        const allowed = entry.kind === 'milestone' ? ['pending', 'issued', 'reversed'] : ['available', 'reversed'];
        if (!allowed.includes(status)) return { ok: false, reason: 'Trạng thái không hợp lệ.' };
        entry.status = status;
        await entry.save();
        await recompute(entry.ambassador);
        return { ok: true, entry };
    };

    /** Huỷ lượt giới thiệu (gian lận / trùng): huỷ luôn điểm thành viên + hoa hồng của lượt đó. */
    const rejectReferral = async ({ referralId, reason = '' }) => {
        const referral = await Referral.findById(referralId);
        if (!referral) return { ok: false, reason: 'Không tìm thấy lượt giới thiệu.' };
        referral.status = 'rejected';
        referral.rejectReason = String(reason).slice(0, 300);
        await referral.save();
        await Ledger.updateMany({ referral: referral._id, kind: { $in: ['member', 'commission'] } }, { $set: { status: 'reversed' } });
        await recompute(referral.ambassador);
        return { ok: true, referral };
    };

    /** Admin xác nhận hợp lệ (vd lượt có cảnh báo nhưng đã kiểm tra là thật), hoặc khôi phục lượt đã huỷ. */
    const approveReferral = async ({ referralId }) => {
        const referral = await Referral.findById(referralId);
        if (!referral) return { ok: false, reason: 'Không tìm thấy lượt giới thiệu.' };
        const wasRejected = referral.status === 'rejected';
        referral.rejectReason = '';
        await markQualified(referral, referral.ambassador);
        if (wasRejected) {
            await Ledger.updateMany({ referral: referral._id, kind: { $in: ['member', 'commission'] }, status: 'reversed' }, { $set: { status: 'available' } });
        }
        await recompute(referral.ambassador);
        return { ok: true, referral };
    };

    // ------------------------------------------------------------------
    // Dữ liệu cho trang của đại sứ / người được giới thiệu (web khách)
    // ------------------------------------------------------------------

    const levelView = (levelId) => {
        const lv = P.levelById(levelId);
        return lv ? { id: lv.id, name: lv.name, rank: lv.rank, commissionRate: lv.commissionRate, refereeDiscount: lv.refereeDiscount, perks: lv.perks } : null;
    };

    const dashboardFor = async (userId) => {
        let amb = await Ambassador.findOne({ user: userId }).select('_id status stats').lean();
        if (!amb) return null;
        // Xét lại tối đa mỗi 10 phút một lần khi đại sứ mở trang (ngoài lượt chạy hằng đêm)
        const fresh = amb.stats?.updatedAt && Date.now() - new Date(amb.stats.updatedAt).getTime() < 10 * 60 * 1000;
        if (amb.status === 'approved' && !fresh) await evaluate(amb._id);
        amb = await Ambassador.findById(amb._id)
            .select('code status applicantType fullName phone email channels audienceSize plan desiredCode rejectReason clicks stats createdAt approvedAt')
            .lean();
        if (amb.status !== 'approved' && amb.status !== 'suspended') return { ambassador: amb };

        const [referrals, ledger] = await Promise.all([
            Referral.find({ ambassador: amb._id }).sort({ createdAt: -1 }).limit(100)
                .populate('referredUser', 'username firstName lastName').lean(),
            Ledger.find({ ambassador: amb._id }).sort({ createdAt: -1 }).limit(100)
                .select('kind points status level items orderAmount note expiresAt createdAt').lean(),
        ]);
        const stats = amb.stats || {};
        return {
            ambassador: amb,
            level: levelView(stats.level),
            next: P.nextLevelProgress({ members: stats.qualified || 0, revenue: stats.revenue || 0, levelId: stats.level || null }),
            referrals: referrals.map(r => ({
                _id: r._id,
                name: maskName(r.referredUser),
                status: r.status,
                joinedAt: r.createdAt,
                qualifiedAt: r.qualifiedAt,
                reviewing: r.status === 'registered' && r.flags?.length > 0,
                countFrom: r.status === 'registered' ? new Date(new Date(r.createdAt).getTime() + RULES.holdDays * DAY) : null,
                hasPurchase: (r.revenue || 0) > 0, // không hiện số tiền của từng người (dữ liệu cá nhân)
            })),
            // Bỏ số tiền từng đơn (dữ liệu mua hàng của người khác); ghi chú do admin viết vẫn hiện cho đại sứ
            // eslint-disable-next-line no-unused-vars
            ledger: ledger.map(({ orderAmount, ...rest }) => rest),
        };
    };

    /** Người được giới thiệu: ai giới thiệu và ưu đãi của mình. */
    const refereeInfoFor = async (userId) => {
        const referral = await Referral.findOne({ referredUser: userId, status: { $ne: 'rejected' } })
            .populate('ambassador', 'fullName stats.level code').lean();
        if (!referral || !referral.ambassador) return null;
        const lv = P.levelById(referral.ambassador.stats?.level) || P.AMBASSADOR_LEVELS[0];
        return {
            code: referral.code,
            ambassadorName: shortName(referral.ambassador.fullName),
            discount: lv.refereeDiscount,
            discountCap: RULES.refereeDiscountCap,
            welcome: { ...RULES.refereeWelcome, label: P.itemLabel(RULES.refereeWelcome), value: P.itemValue(RULES.refereeWelcome) },
            usedFirstOrder: Boolean(referral.firstPaidAt),
            since: referral.createdAt,
        };
    };

    /** Thông tin công khai của một mã (để trang đăng ký hiện "Bạn được ... giới thiệu"). */
    const codeInfo = async (code) => {
        const c = normalizeCode(code);
        if (!isValidCode(c)) return null;
        const amb = await Ambassador.findOne({ code: c, status: 'approved' }).select('fullName stats.level').lean();
        if (!amb) return null;
        const lv = P.levelById(amb.stats?.level) || P.AMBASSADOR_LEVELS[0];
        return {
            code: c,
            ambassadorName: shortName(amb.fullName),
            discount: lv.refereeDiscount,
            discountCap: RULES.refereeDiscountCap,
            welcomeLabel: P.itemLabel(RULES.refereeWelcome),
        };
    };

    return {
        normalizeCode, isValidCode, maskName, fingerprintOf, suggestCode,
        attachReferral, activityOf, isQualifiedActivity, balance, recompute, evaluate, evaluateAll,
        recordOrder, reverseOrderCommission, addEntry, setEntryStatus, rejectReferral, approveReferral,
        dashboardFor, refereeInfoFor, codeInfo, levelView,
        // dùng trong kiểm thử
        _internals: { startOfVnDay, addMonths, User },
    };
};

module.exports.normalizeCode = normalizeCode;
module.exports.isValidCode = isValidCode;
module.exports.maskName = maskName;
