// src/services/walletCore.js
// Lõi VÍ ĐIỂM + ĐƠN HÀNG (16/11/2026). Không gắn với model của riêng backend nào:
// createWalletCore({ WalletEntry, Order, Invitation, InvitationTemplate, Product, Ambassador, AmbassadorLedger, Referral,
//                    Partner, PartnerLedger, ambassador })   (ambassador = lõi Đại sứ đã tạo, xem ambassadorCore.js)
// BẢN SAO Y HỆT ở icards-dashboard-backend-master/src/services/walletCore.js (kiểm thử 5_kiem-thu/ban-hang.js so sánh).
//
// Số dư ví = điểm Đại sứ còn hạn + điểm khác (WalletEntry) còn hạn. Trả bằng điểm: trừ điểm Đại sứ trước.
// Đơn có phần chuyển khoản: giữ (trừ) điểm ngay, chờ nhân viên xác nhận tiền; huỷ đơn thì trả lại điểm.
const crypto = require('crypto');
const W = require('../config/walletProgram');
const P = require('../config/partnerProgram');
const AP = require('../config/ambassadorProgram');

const DAY = 24 * 60 * 60 * 1000;
const addMonths = (date, months) => { const d = new Date(date); d.setMonth(d.getMonth() + months); return d; };
const vnPeriod = (date = new Date()) => {
    const d = new Date(new Date(date).getTime() + 7 * 3600 * 1000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const isId = (v) => /^[a-f0-9]{24}$/i.test(String(v || ''));
const AMB_KIND_LABEL = { member: 'Thành viên hợp lệ (Đại sứ)', commission: 'Hoa hồng Đại sứ', milestone: 'Quà lên cấp Đại sứ', redeem: 'Dùng điểm', adjust: 'Điều chỉnh (Đại sứ)' };
const WALLET_KIND_LABEL = Object.fromEntries(W.ENTRY_KINDS.map(k => [k.id, k.label]));

module.exports = function createWalletCore(deps) {
    const { WalletEntry, Order, Invitation, InvitationTemplate, Product, Ambassador, AmbassadorLedger, Referral, Partner, PartnerLedger, ambassador } = deps;
    const isDup = (e) => e && e.code === 11000;

    // Khoá theo tài khoản: 2 đơn cùng lúc của một người không tiêu trùng điểm (backend chạy 1 tiến trình).
    const chains = new Map();
    const withLock = (key, fn) => {
        const prev = chains.get(key) || Promise.resolve();
        const run = prev.catch(() => {}).then(fn);
        const tail = run.catch(() => {});
        chains.set(key, tail);
        tail.then(() => { if (chains.get(key) === tail) chains.delete(key); });
        return run;
    };

    const ambassadorOf = (userId) => Ambassador.findOne({ user: userId }).select('_id status code').lean();

    const walletBalance = async (userId) => {
        const now = new Date();
        const agg = await WalletEntry.aggregate([
            { $match: { user: userId, status: { $ne: 'reversed' }, $or: [{ points: { $lt: 0 } }, { expiresAt: null }, { expiresAt: { $gt: now } }] } },
            { $group: { _id: null, points: { $sum: '$points' } } },
        ]);
        return Math.max(0, agg[0]?.points || 0);
    };

    /** { total, ambassador, other, ambassadorId } */
    const balanceOf = async (userId) => {
        const amb = await ambassadorOf(userId);
        const [a, o] = await Promise.all([amb ? ambassador.balance(amb._id) : 0, walletBalance(userId)]);
        return { total: a + o, ambassador: a, other: o, ambassadorId: amb?._id || null };
    };

    /** Điểm cộng sắp hết hạn trong 30 ngày (ước tính trên các dòng cộng chưa hết hạn). */
    const expiringSoon = async (userId, ambassadorId) => {
        const now = new Date();
        const soon = new Date(Date.now() + W.WALLET_RULES.expiringSoonDays * DAY);
        const match = { status: { $nin: ['reversed', 'pending'] }, points: { $gt: 0 }, expiresAt: { $gt: now, $lte: soon } };
        const [a, o] = await Promise.all([
            ambassadorId ? AmbassadorLedger.find({ ...match, ambassador: ambassadorId }).select('points expiresAt').lean() : [],
            WalletEntry.find({ ...match, user: userId }).select('points expiresAt').lean(),
        ]);
        const all = [...a, ...o];
        return { points: all.reduce((s, e) => s + e.points, 0), firstAt: all.map(e => e.expiresAt).sort()[0] || null };
    };

    /** Lịch sử ví: gộp sổ Đại sứ và sổ ví, mới nhất trước. */
    const historyOf = async (userId, ambassadorId, limit = 100) => {
        const [a, o] = await Promise.all([
            ambassadorId ? AmbassadorLedger.find({ ambassador: ambassadorId, kind: { $ne: 'milestone' } }).sort({ createdAt: -1 }).limit(limit)
                .select('kind points status note expiresAt createdAt order').populate('order', 'code').lean() : [],
            WalletEntry.find({ user: userId }).sort({ createdAt: -1 }).limit(limit)
                .select('kind points status note reason channel expiresAt createdAt order').populate('order', 'code').lean(),
        ]);
        const rows = [
            ...a.map(e => ({ _id: e._id, source: 'dai-su', kind: e.kind, label: AMB_KIND_LABEL[e.kind] || e.kind, points: e.points, status: e.status, note: e.note, expiresAt: e.expiresAt, at: e.createdAt, orderCode: e.order?.code || '' })),
            ...o.map(e => ({ _id: e._id, source: 'vi', kind: e.kind, label: WALLET_KIND_LABEL[e.kind] || e.kind, points: e.points, status: e.status, note: e.note, expiresAt: e.expiresAt, at: e.createdAt, channel: e.channel, orderCode: e.order?.code || '' })),
        ];
        return rows.sort((x, y) => new Date(y.at) - new Date(x.at)).slice(0, limit);
    };

    // ------------------------------------------------------------------
    // Hàng mua được
    // ------------------------------------------------------------------
    const serviceProducts = () => Product.find({ category: { $in: W.PAYMENT.serviceCategories }, $or: [{ partner: null }, { partner: { $exists: false } }], price: { $gt: 0 } })
        .select('title price originalPrice imgSrc images category').sort({ price: 1 }).lean();

    const pendingOrderFor = (invitationId) => Order.findOne({ 'items.invitation': invitationId, status: 'cho-thanh-toan' }).select('code cashDue points createdAt').lean();

    /** Thiệp của khách đang khoá (mọi thiệp tạo từ ngày bật khoá, chưa mở khoá). */
    const lockedInvitations = async (userId) => {
        const invs = await Invitation.find({ user: userId, deletedAt: null }).select('name slug template createdAt unlock senders').populate('template', 'title price tier imgSrc').sort({ createdAt: -1 }).limit(200).lean();
        const locked = invs.filter(inv => W.accessOf(inv).locked);
        return Promise.all(locked.map(async inv => ({
            _id: inv._id, name: inv.name || inv.slug || 'Thiệp chưa đặt tên', slug: inv.slug,
            templateTitle: inv.template?.title || '', imgSrc: inv.template?.imgSrc || '', price: W.accessOf(inv).price, senders: W.accessOf(inv).senders,
            listPrice: W.PRICING.listPrice + W.accessOf(inv).senders * W.PRICING.extraSenderPrice, // giá gốc thiệp + người gửi (người gửi không giảm)
            tier: AP.tierOfTemplate(inv.template || {}).tier, pendingOrder: await pendingOrderFor(inv._id),
        })));
    };

    // ------------------------------------------------------------------
    // Người giới thiệu của đơn: mã nhập tay > link bấm gần nhất (chỉ khi là mã designer / đối tác của chính món hàng)
    // > người giới thiệu lúc đăng ký (Đại sứ, trong 12 tháng). Mỗi đơn chỉ một người giới thiệu.
    // ------------------------------------------------------------------
    // Ưu đãi đơn đầu là quyền lợi của chính khách (được Đại sứ giới thiệu lúc đăng ký), nên vẫn áp dụng khi người giới thiệu
    // của đơn là designer; khi đó Đại sứ không nhận hoa hồng cho đơn này (referral vẫn lưu để đánh dấu đã dùng ưu đãi).
    const resolveAttribution = async ({ userId, code, linkCode, itemPartnerId }) => {
        let reg = null; let ambassadorLevel = null;
        const referral = await Referral.findOne({ referredUser: userId, status: { $ne: 'rejected' } }).select('_id code ambassador createdAt firstPaidAt').lean();
        if (referral && Date.now() <= addMonths(referral.createdAt, AP.RULES.attributionMonths).getTime()) {
            const amb = await Ambassador.findById(referral.ambassador).select('status stats.level').lean();
            if (amb && amb.status === 'approved') { reg = referral; ambassadorLevel = amb.stats?.level; }
        }
        const tries = [[code, 'nhap-tay'], [linkCode, 'link']];
        for (const [raw, source] of tries) {
            const c = String(raw || '').trim().toUpperCase();
            if (c && P.isPartnerCode(c) && itemPartnerId) {
                // eslint-disable-next-line no-await-in-loop
                const partner = await Partner.findOne({ code: c, status: 'da-duyet' }).select('_id user code').lean();
                if (partner && String(partner._id) === String(itemPartnerId) && String(partner.user) !== String(userId)) {
                    return { type: 'doi-tac', code: c, source, partner: partner._id, ...(reg ? { referral: reg._id } : {}), referralDoc: reg, ambassadorLevel };
                }
            }
        }
        if (reg) return { type: 'dai-su', code: reg.code, source: 'dang-ky', referral: reg._id, referralDoc: reg, ambassadorLevel };
        return { type: '', code: '', source: '' };
    };

    /** Ưu đãi đơn đầu cho người được Đại sứ giới thiệu (chỉ mẫu thiệp / thiết kế iCards). */
    const refereeDiscount = async (userId, attribution) => {
        if (!attribution.referralDoc || attribution.referralDoc.firstPaidAt) return { rate: 0, cap: 0, note: '' };
        if (await Order.exists({ user: userId, status: 'cho-thanh-toan', discount: { $gt: 0 } })) return { rate: 0, cap: 0, note: '' };
        const lv = AP.levelById(attribution.ambassadorLevel) || AP.AMBASSADOR_LEVELS[0];
        return { rate: lv.refereeDiscount, cap: AP.RULES.refereeDiscountCap, note: `Ưu đãi đơn đầu của bạn được giới thiệu (mã ${attribution.referralDoc.code}): giảm ${Math.round(lv.refereeDiscount * 100)}%, tối đa ${new Intl.NumberFormat('vi-VN').format(AP.RULES.refereeDiscountCap)}đ` };
    };

    /** Ưu đãi thiệp thứ hai: đã có đơn mở khoá mẫu được thanh toán trong SECOND_CARD.windowMonths tháng (26/11/2026) */
    const secondCardDiscount = async (userId, kind) => {
        if (kind !== 'mo-khoa-thiep' || !W.SECOND_CARD) return { rate: 0, cap: 0, note: '' };
        const since = new Date(Date.now() - W.SECOND_CARD.windowMonths * 30.44 * 24 * 3600 * 1000);
        const prev = await Order.exists({ user: userId, kind: 'mo-khoa-thiep', status: { $in: ['da-thanh-toan', 'hoan-thanh'] }, payable: { $gt: 0 }, paidAt: { $gte: since } }); // mã kích hoạt của đối tác (0đ) không tính
        if (!prev) return { rate: 0, cap: 0, note: '' };
        return { rate: W.SECOND_CARD.pct / 100, cap: W.SECOND_CARD.cap, note: `Ưu đãi thiệp thứ hai: giảm ${W.SECOND_CARD.pct}%, tối đa ${new Intl.NumberFormat('vi-VN').format(W.SECOND_CARD.cap)}đ (bạn đã mở khoá một mẫu trong ${W.SECOND_CARD.windowMonths} tháng qua)` };
    };

    /**
     * Báo giá một đơn (không ghi gì). kind 'mo-khoa-thiep' cần invitationId, 'dich-vu' cần productId.
     * -> { ok, reason } hoặc { ok: true, quote }
     */
    const buildQuote = async ({ userId, kind, invitationId, productId, qty = 1, points = 0, code = '', linkCode = '' }) => {
        if (!W.ORDER_KIND_IDS.includes(kind)) return { ok: false, reason: 'Loại đơn không hợp lệ.' };
        let item; let itemPartnerId = null; let pending = null;
        if (kind === 'mo-khoa-thiep') {
            if (!isId(invitationId)) return { ok: false, reason: 'Không tìm thấy thiệp.' };
            const inv = await Invitation.findOne({ _id: invitationId, user: userId }).select('name slug template createdAt unlock senders')
                .populate('template', 'title price tier designer licenseType sharePct category group type').lean();
            if (!inv) return { ok: false, reason: 'Không tìm thấy thiệp của bạn.' };
            const access = W.accessOf(inv);
            if (!access.locked) return { ok: false, reason: 'Thiệp này đã được mở khoá.' };
            pending = await pendingOrderFor(inv._id);
            itemPartnerId = inv.template?.designer || null;
            const senderNote = access.senders ? ` (gồm ${access.senders} người gửi × ${new Intl.NumberFormat('vi-VN').format(W.PRICING.extraSenderPrice)}đ)` : '';
            item = {
                template: inv.template._id, invitation: inv._id, title: `Mở khoá thiệp "${inv.name || inv.slug || 'chưa đặt tên'}"${senderNote}`,
                unitPrice: access.price, qty: 1, tier: AP.tierOfTemplate(inv.template).tier, senders: access.senders,
            };
        } else if (kind === 'them-nguoi-gui') {
            // Người gửi thêm sau khi đã mở khoá: 50.000đ / người
            if (!isId(invitationId)) return { ok: false, reason: 'Không tìm thấy thiệp.' };
            const inv = await Invitation.findOne({ _id: invitationId, user: userId }).select('name slug template createdAt unlock senders').populate('template', 'title price').lean();
            if (!inv) return { ok: false, reason: 'Không tìm thấy thiệp của bạn.' };
            const access = W.accessOf(inv);
            if (!access.unlocked) return { ok: false, reason: 'Thiệp chưa mở khoá: người gửi được tính luôn khi mở khoá thiệp.' };
            if (!(access.sendersDue > 0)) return { ok: false, reason: 'Không có người gửi nào cần thanh toán.' };
            pending = await pendingOrderFor(inv._id);
            item = { invitation: inv._id, template: inv.template?._id, title: `Thêm ${access.sendersDue} người gửi cho thiệp "${inv.name || inv.slug || 'chưa đặt tên'}"`, unitPrice: W.PRICING.extraSenderPrice, qty: access.sendersDue, senders: access.sendersDue };
        } else {
            if (!isId(productId)) return { ok: false, reason: 'Không tìm thấy dịch vụ.' };
            const prod = await Product.findById(productId).select('title price category partner').lean();
            if (!prod) return { ok: false, reason: 'Không tìm thấy dịch vụ.' };
            if (prod.partner) return { ok: false, reason: 'Đây là hàng của đối tác: bấm "Nhận báo giá" để đối tác báo giá trực tiếp.' };
            if (!W.PAYMENT.serviceCategories.includes(prod.category) || !(prod.price > 0)) return { ok: false, reason: 'Dịch vụ này chưa đặt trực tuyến được, vui lòng gọi hotline.' };
            item = { product: prod._id, title: prod.title, unitPrice: prod.price, qty: Math.min(10, Math.max(1, Math.round(Number(qty) || 1))) };
        }
        const attribution = await resolveAttribution({ userId, code, linkCode, itemPartnerId });
        const ref = kind === 'them-nguoi-gui' ? { rate: 0, cap: 0, note: '' } : await refereeDiscount(userId, attribution);
        const second = await secondCardDiscount(userId, kind);
        // Không cộng dồn: lấy ưu đãi có lợi hơn cho khách
        const amountOf = (d) => { const v = Math.round(item.unitPrice * item.qty * d.rate); return d.cap > 0 ? Math.min(v, d.cap) : v; };
        const disc = amountOf(second) > amountOf(ref) ? second : ref;
        const bal = await balanceOf(userId);
        const price = W.pricing({ kind, unitPrice: item.unitPrice, qty: item.qty, discountRate: disc.rate, discountCap: disc.cap, pointsWanted: points, balance: bal.total });
        const { referralDoc, ambassadorLevel, ...attr } = attribution; // eslint-disable-line no-unused-vars
        return {
            ok: true,
            quote: {
                kind, item, ...price, discountNote: disc.note, balance: bal,
                attribution: attr, pendingOrder: pending,
                pointsShare: W.WALLET_RULES.maxPointsShare[kind],
                codeIgnored: Boolean(code) && attr.source !== 'nhap-tay',
            },
        };
    };

    // ------------------------------------------------------------------
    // Trừ / trả điểm
    // ------------------------------------------------------------------
    const spendPoints = async (userId, points, order) => {
        const out = { ambassadorEntries: [], walletEntries: [] };
        let left = Math.max(0, Math.floor(points));
        if (!left) return out;
        const amb = await ambassadorOf(userId);
        if (amb) {
            const have = await ambassador.balance(amb._id);
            const take = Math.min(left, have);
            if (take > 0) {
                const e = await AmbassadorLedger.create({ ambassador: amb._id, kind: 'redeem', points: -take, status: 'available', order: order._id, note: `Trả đơn ${order.code}` });
                out.ambassadorEntries.push(e._id);
                left -= take;
                await ambassador.recompute(amb._id);
            }
        }
        if (left > 0) {
            const have = await walletBalance(userId);
            if (have < left) throw Object.assign(new Error('Số dư điểm không đủ.'), { business: true });
            const e = await WalletEntry.create({ user: userId, kind: 'thanh-toan', points: -left, order: order._id, note: `Trả đơn ${order.code}` });
            out.walletEntries.push(e._id);
        }
        return out;
    };

    const returnPoints = async (order) => {
        const ids = order.spent || {};
        if (ids.ambassadorEntries?.length) {
            const entries = await AmbassadorLedger.find({ _id: { $in: ids.ambassadorEntries } }).select('ambassador').lean();
            await AmbassadorLedger.updateMany({ _id: { $in: ids.ambassadorEntries } }, { $set: { status: 'reversed' } });
            for (const a of [...new Set(entries.map(e => String(e.ambassador)))]) {
                // eslint-disable-next-line no-await-in-loop
                await ambassador.recompute(a);
            }
        }
        if (ids.walletEntries?.length) await WalletEntry.updateMany({ _id: { $in: ids.walletEntries } }, { $set: { status: 'reversed' } });
    };

    const pushHistory = (order, status, by, note = '') => { order.history.push({ status, at: new Date(), by, note }); };

    const newOrderCode = async () => {
        for (let i = 0; i < 8; i += 1) {
            const code = W.makeOrderCode(new Date(), () => crypto.randomInt(0, 1e9) / 1e9);
            // eslint-disable-next-line no-await-in-loop
            if (!(await Order.exists({ code }))) return code;
        }
        return `DH${Date.now().toString(36).toUpperCase()}`;
    };

    // ------------------------------------------------------------------
    // Tạo đơn, xác nhận thanh toán, huỷ, hoàn tiền
    // ------------------------------------------------------------------
    const createOrder = (params) => withLock(String(params.userId), async () => {
        const q = await buildQuote(params);
        if (!q.ok) return q;
        const quote = q.quote;
        if (quote.pendingOrder) return { ok: false, reason: `Thiệp này đang có đơn ${quote.pendingOrder.code} chờ chuyển khoản. Huỷ đơn đó nếu muốn đặt lại.`, order: quote.pendingOrder };
        if (Math.floor(Number(params.points) || 0) > quote.maxPoints) return { ok: false, reason: `Đơn này trả tối đa ${quote.maxPoints} điểm.` };
        const order = new Order({
            code: await newOrderCode(), user: params.userId, kind: quote.kind, channel: 'icards', items: [quote.item],
            subtotal: quote.subtotal, discount: quote.discount, discountNote: quote.discountNote, payable: quote.payable,
            points: quote.points, pointsValue: quote.pointsValue, cashDue: quote.cashDue, attribution: quote.attribution,
            customerNote: String(params.note || '').slice(0, 1000),
            status: 'cho-thanh-toan',
        });
        pushHistory(order, 'cho-thanh-toan', 'khach', quote.points ? `Giữ ${quote.points} điểm` : '');
        await order.save();
        try {
            order.spent = await spendPoints(params.userId, quote.points, order);
            await order.save();
        } catch (e) {
            await returnPoints(order);
            order.status = 'da-huy';
            order.cancelledAt = new Date();
            pushHistory(order, 'da-huy', 'he-thong', 'Không trừ được điểm');
            await order.save();
            if (e.business) return { ok: false, reason: e.message };
            throw e;
        }
        if (order.cashDue === 0) await markPaid(order, { by: 'he-thong', note: 'Trả đủ bằng điểm' });
        return { ok: true, order: await Order.findById(order._id).lean() };
    });

    /** Phần chia designer cho đơn mở khoá mẫu của designer (ghi sổ PartnerLedger, chờ 14 ngày). */
    const recordDesignerShare = async (order) => {
        const item = order.items[0];
        if (!item?.template) return null;
        if (order.kind !== 'mo-khoa-thiep') return null; // phí thêm người gửi không chia
        const tpl = await InvitationTemplate.findById(item.template).select('designer licenseType sharePct price').lean();
        if (!tpl?.designer || !tpl.licenseType || tpl.licenseType === 'mua-dut') return null;
        if (!(Number(tpl.price) > 0)) return null; // mẫu Free: designer nhận phí mẫu Free + thưởng lượt dùng, không chia doanh thu
        const partner = await Partner.findById(tpl.designer).select('_id user kind status level founding foundingFrom shareOverride').lean();
        if (!partner || partner.kind !== 'designer') return null;
        if (String(partner.user) === String(order.user)) return null; // designer tự mua mẫu của mình: không tính
        const ownLink = order.attribution?.type === 'doi-tac' && String(order.attribution.partner) === String(partner._id);
        const foundingActive = partner.founding && partner.foundingFrom && P.monthsBetween(partner.foundingFrom, order.paidAt || new Date()) < P.FOUNDING.designerBonusMonths;
        let rate;
        if (tpl.licenseType === 'dat-hang-lai') rate = Number(tpl.sharePct) || 0;
        else rate = P.designerShareRate({ level: partner.level || 'moi', licenseType: tpl.licenseType, ownLink, foundingActive, override: tpl.sharePct ?? partner.shareOverride });
        if (!(rate > 0)) return null;
        // gồm phần điểm (trả bằng điểm vẫn chia như tiền mặt); bỏ phần phí người gửi kèm đơn mở khoá (27/11/2026),
        // ưu đãi (nếu có) chia đều theo tỷ lệ giữa giá thiệp và phí người gửi
        const subtotal = Number(order.subtotal) || 0;
        const senderPart = Math.min(subtotal, (Number(item.senders) || 0) * W.PRICING.extraSenderPrice);
        const gross = subtotal > 0 ? Math.max(0, Math.round(order.payable * (subtotal - senderPart) / subtotal)) : Math.max(0, order.payable);
        const base = P.netRevenue(gross);
        const amount = Math.round(base * rate);
        try {
            return await PartnerLedger.create({
                partner: partner._id, kind: 'chia-doanh-thu', direction: 'tra-doi-tac', amount, gross, base, rate,
                order: order._id, template: tpl._id, period: vnPeriod(order.paidAt), status: 'cho',
                availableAt: new Date(new Date(order.paidAt).getTime() + P.DESIGNER_RULES.holdDays * DAY),
                note: `Đơn ${order.code}${ownLink ? ' (khách từ link riêng của designer)' : ''}`,
            });
        } catch (e) {
            if (isDup(e)) return PartnerLedger.findOne({ order: order._id, kind: 'chia-doanh-thu' }).lean();
            throw e;
        }
    };

    async function markPaid(order, { by = 'admin', adminId, paymentRef = '', cashPaid, note = '' } = {}) {
        if (order.status !== 'cho-thanh-toan') return { ok: false, reason: 'Đơn không ở trạng thái chờ thanh toán.' };
        order.status = 'da-thanh-toan';
        order.paidAt = new Date();
        order.cashPaid = cashPaid != null ? Math.max(0, Math.round(Number(cashPaid) || 0)) : order.cashDue;
        if (paymentRef) order.paymentRef = String(paymentRef).slice(0, 120);
        if (adminId) order.confirmedBy = adminId;
        pushHistory(order, 'da-thanh-toan', by, note);
        await order.save();

        const item = order.items[0];
        if (order.kind === 'mo-khoa-thiep' && item?.invitation) {
            // Ghi thẳng vào collection: model thiệp của 2 backend khác nhau. senders: số người gửi đã trả phí (27/11/2026)
            await Invitation.collection.updateOne({ _id: item.invitation }, { $set: { unlock: { paidAt: order.paidAt, orderId: order._id, orderCode: order.code, senders: Number(item.senders) || 0, method: order.cashPaid > 0 ? (order.points > 0 ? 'diem+chuyen-khoan' : 'chuyen-khoan') : 'diem' } } });
        }
        if (order.kind === 'them-nguoi-gui' && item?.invitation) {
            await Invitation.collection.updateOne({ _id: item.invitation, 'unlock.paidAt': { $ne: null } }, { $inc: { 'unlock.senders': Number(item.qty) || 0 } });
        }
        // Hoa hồng Đại sứ: chỉ khi Đại sứ là người giới thiệu của đơn, tính trên phần tiền mặt (điểm không sinh hoa hồng)
        if (order.attribution?.type === 'dai-su' && order.attribution.referral && order.cashPaid > 0) {
            const r = await ambassador.recordOrder({ referralId: order.attribution.referral, amount: order.cashPaid, kind: 'icards', note: `Đơn ${order.code} trên web`, adminId, orderId: order._id });
            if (r.ok) order.commission = { ledger: r.entry._id, points: r.points };
        }
        // Đơn trả phí đầu tiên của người được giới thiệu: đánh dấu đã dùng ưu đãi đơn đầu
        if (order.attribution?.referral) await Referral.updateOne({ _id: order.attribution.referral, firstPaidAt: null }, { $set: { firstPaidAt: order.paidAt } });
        const share = await recordDesignerShare(order);
        if (share) order.designerShare = { ledger: share._id, amount: share.amount };
        await order.save();
        return { ok: true, order };
    }

    const confirmPayment = async ({ orderId, adminId, paymentRef, cashPaid, note }) => {
        const order = await Order.findById(orderId);
        if (!order) return { ok: false, reason: 'Không tìm thấy đơn.' };
        return markPaid(order, { by: 'admin', adminId, paymentRef, cashPaid, note });
    };

    const cancelOrder = async ({ orderId, userId, by = 'khach', note = '' }) => {
        const order = await Order.findOne({ _id: orderId, ...(userId ? { user: userId } : {}) });
        if (!order) return { ok: false, reason: 'Không tìm thấy đơn.' };
        if (order.status !== 'cho-thanh-toan') return { ok: false, reason: 'Chỉ huỷ được đơn đang chờ chuyển khoản.' };
        await returnPoints(order);
        order.status = 'da-huy';
        order.cancelledAt = new Date();
        pushHistory(order, 'da-huy', by, note || (order.points ? `Trả lại ${order.points} điểm` : ''));
        await order.save();
        return { ok: true, order };
    };

    const refundOrder = async ({ orderId, adminId, note = '' }) => {
        const order = await Order.findById(orderId);
        if (!order) return { ok: false, reason: 'Không tìm thấy đơn.' };
        if (!['da-thanh-toan', 'hoan-thanh'].includes(order.status)) return { ok: false, reason: 'Chỉ hoàn tiền được đơn đã thanh toán.' };
        await returnPoints(order);
        const item = order.items[0];
        if (order.kind === 'mo-khoa-thiep' && item?.invitation) await Invitation.collection.updateOne({ _id: item.invitation }, { $unset: { unlock: '' } });
        if (order.kind === 'them-nguoi-gui' && item?.invitation) await Invitation.collection.updateOne({ _id: item.invitation, 'unlock.senders': { $gte: Number(item.qty) || 0 } }, { $inc: { 'unlock.senders': -(Number(item.qty) || 0) } });
        await ambassador.reverseOrderCommission({ orderId: order._id });
        const share = await PartnerLedger.findOne({ order: order._id, kind: 'chia-doanh-thu' });
        if (share && share.status !== 'huy') {
            if (share.status === 'da-tra') {
                await PartnerLedger.create({ partner: share.partner, kind: 'dieu-chinh', direction: 'tra-doi-tac', amount: -share.amount, period: vnPeriod(), status: 'cho', template: share.template, note: `Trừ lại phần chia do hoàn tiền đơn ${order.code}`, createdBy: adminId });
            } else {
                share.status = 'huy';
                await share.save();
            }
        }
        order.status = 'hoan-tien';
        order.refundedAt = new Date();
        pushHistory(order, 'hoan-tien', 'admin', note || `Hoàn ${order.cashPaid}đ chuyển khoản, trả lại ${order.points} điểm`);
        await order.save();
        return { ok: true, order };
    };

    const completeOrder = async ({ orderId, note = '' }) => {
        const order = await Order.findById(orderId);
        if (!order) return { ok: false, reason: 'Không tìm thấy đơn.' };
        if (order.status !== 'da-thanh-toan') return { ok: false, reason: 'Chỉ đánh dấu hoàn thành đơn đã thanh toán.' };
        order.status = 'hoan-thanh';
        order.completedAt = new Date();
        pushHistory(order, 'hoan-thanh', 'admin', note);
        await order.save();
        return { ok: true, order };
    };

    /** Huỷ đơn chờ chuyển khoản quá hạn (chạy định kỳ), trả lại điểm. */
    const expireUnpaid = async (now = Date.now()) => {
        const old = await Order.find({ status: 'cho-thanh-toan', createdAt: { $lt: new Date(now - W.PAYMENT.unpaidCancelDays * DAY) } }).select('_id').lean();
        for (const o of old) {
            // eslint-disable-next-line no-await-in-loop
            await cancelOrder({ orderId: o._id, by: 'he-thong', note: `Quá ${W.PAYMENT.unpaidCancelDays} ngày chưa nhận được chuyển khoản` });
        }
        return { cancelled: old.length };
    };

    /** Admin cộng / trừ điểm ví (không đụng tới điểm Đại sứ). */
    const adjust = async ({ userId, points, reason = 'khac', note = '', adminId }) => {
        const n = Math.round(Number(points) || 0);
        if (!n) return { ok: false, reason: 'Số điểm không hợp lệ.' };
        if (Math.abs(n) > W.WALLET_RULES.adminGrantMax) return { ok: false, reason: `Mỗi lần tối đa ${W.WALLET_RULES.adminGrantMax} điểm.` };
        if (!String(note).trim()) return { ok: false, reason: 'Vui lòng ghi chú lý do.' };
        if (!W.GRANT_REASON_IDS.includes(reason)) return { ok: false, reason: 'Lý do không hợp lệ.' };
        if (n < 0 && (await walletBalance(userId)) < -n) return { ok: false, reason: 'Số dư điểm khác (ngoài điểm Đại sứ) không đủ để trừ.' };
        const entry = await WalletEntry.create({
            user: userId, kind: n > 0 ? 'cong' : 'tru', points: n, reason, note: String(note).slice(0, 300), createdBy: adminId,
            expiresAt: n > 0 ? addMonths(Date.now(), W.WALLET_RULES.pointsExpireMonths) : undefined,
        });
        return { ok: true, entry };
    };

    /** Toàn bộ dữ liệu trang Ví điểm của khách. */
    const walletView = async (userId) => {
        const bal = await balanceOf(userId);
        const [soon, history, locked, services, orders] = await Promise.all([
            expiringSoon(userId, bal.ambassadorId),
            historyOf(userId, bal.ambassadorId, 100),
            lockedInvitations(userId),
            serviceProducts(),
            Order.find({ user: userId }).sort({ createdAt: -1 }).limit(30).select('-spent -history').lean(),
        ]);
        return { balance: bal, expiringSoon: soon, history, locked, services, orders, program: W.publicProgram() };
    };

    return {
        balanceOf, walletBalance, historyOf, expiringSoon, lockedInvitations, serviceProducts, resolveAttribution,
        buildQuote, createOrder, confirmPayment, cancelOrder, refundOrder, completeOrder, expireUnpaid, adjust, walletView,
        _internals: { spendPoints, returnPoints, markPaid, recordDesignerShare, vnPeriod },
    };
};
module.exports.vnPeriod = vnPeriod;
