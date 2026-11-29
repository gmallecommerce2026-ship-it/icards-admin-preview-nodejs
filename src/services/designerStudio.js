// src/services/designerStudio.js — Designer iCards giai đoạn 1 (26/11/2026)
// Trang "Designer" trong tài khoản: từ 27/11/2026 tạm thời là "Phong cách được ưa thích" (xu hướng phong cách, mẫu khách thích,
// mẫu của mình + lượt dùng, brief, gửi mẫu), không hiện tiền. Tự gửi mẫu duyệt,
// mùa mẫu ký gửi + bảng xếp hạng theo số thiệp hợp lệ. Số liệu: config/partnerProgram.js (SEASONS, SUBMISSION_RULES).
// Dùng chung cho 2 backend: bản ở icards-dashboard-backend-master phải giống hệt (5_kiem-thu/p1-moi.js kiểm tra).
// [LS] Trang Designer cần luật sư xác nhận không bị coi là "tài khoản người bán trên sàn" (chính sách CTV mục 8).
const crypto = require('crypto');
const P = require('../config/partnerProgram');
const AP = require('../config/ambassadorProgram');

class StudioError extends Error {
    constructor(message, status = 400) { super(message); this.status = status; }
}
const clean = (v, max) => String(v ?? '').replace(/<[^>]*>/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
const isId = (v) => /^[a-f0-9]{24}$/i.test(String(v || ''));
const VN = 7 * 3600 * 1000;
const vnPeriod = (d = new Date()) => new Date(new Date(d).getTime() + VN).toISOString().slice(0, 7);
const monthStart = (d = new Date()) => new Date(`${vnPeriod(d)}-01T00:00:00+07:00`);
const dayStart = (s) => new Date(`${s}T00:00:00+07:00`);
const dayEnd = (s) => new Date(`${s}T23:59:59+07:00`);
const isPlaceholder = (u) => !u || /placehold\.co|placeholder/i.test(String(u));

module.exports = function createDesignerStudio(deps) {
    const { Partner, Brief, PartnerLedger, InvitationTemplate, Invitation, TemplateSubmission } = deps;

    const designerOf = async (userId) => Partner.findOne({ user: userId, kind: 'designer', status: 'da-duyet' }).lean();

    /** Số thiệp hợp lệ theo từng mẫu trong khoảng thời gian (≥ 5 khách hoặc ≥ 1 phản hồi; không tính thiệp của chính designer) */
    const validCounts = async (templateIds, { from, to, excludeUser } = {}) => {
        if (!templateIds.length) return new Map();
        const match = { template: { $in: templateIds }, deletedAt: null };
        if (from || to) match.createdAt = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
        if (excludeUser) match.user = { $ne: excludeUser };
        const rows = await Invitation.aggregate([
            { $match: match },
            { $project: {
                template: 1,
                guestsN: { $size: { $ifNull: ['$guests', []] } },
                responses: { $add: [
                    { $size: { $filter: { input: { $ifNull: ['$guests', []] }, as: 'g', cond: { $and: [{ $ne: ['$$g.status', 'pending'] }, { $ne: [{ $ifNull: ['$$g.status', null] }, null] }] } } } },
                    { $size: { $ifNull: ['$wishes', []] } },
                ] },
            } },
            { $match: { $or: [{ guestsN: { $gte: AP.RULES.qualifyMinGuests } }, { responses: { $gte: AP.RULES.qualifyMinResponses } }] } },
            { $group: { _id: '$template', n: { $sum: 1 } } },
        ]);
        return new Map(rows.map(r => [String(r._id), r.n]));
    };

    const seasonList = (now = new Date()) => P.SEASONS.map(s => ({ ...s, state: P.seasonState(s, now) }));

    // ------------------------------------------------------------------
    // Phong cách được ưa thích (27/11/2026): chủ web chọn tạm thời trang Designer chỉ hiện xu hướng, không hiện tiền
    // ------------------------------------------------------------------
    const TREND_DAYS = 90;
    const trends = async (now = new Date()) => {
        const since = new Date(now.getTime() - TREND_DAYS * 24 * 3600 * 1000);
        const tpls = await InvitationTemplate.find({ isActive: true }).select('title slug imgSrc styleTags likes views group').limit(2000).lean();
        if (!tpls.length) return { days: TREND_DAYS, styles: [], templates: [], untagged: 0 };
        const used = await Invitation.aggregate([
            { $match: { template: { $in: tpls.map(t => t._id) }, createdAt: { $gte: since }, deletedAt: null } },
            { $group: { _id: '$template', n: { $sum: 1 } } },
        ]);
        const uses = new Map(used.map(u => [String(u._id), u.n]));
        const scored = tpls.map(t => ({ _id: t._id, title: t.title, imgSrc: t.imgSrc, group: t.group || '', styleTags: t.styleTags || [], likes: t.likes || 0, uses: uses.get(String(t._id)) || 0 }))
            .map(t => ({ ...t, score: t.uses * 3 + t.likes }));
        const byStyle = new Map();
        scored.forEach((t) => t.styleTags.forEach((tag) => { // mẫu chưa gắn phong cách không xếp hạng, chỉ đếm
            const x = byStyle.get(tag) || { style: tag, templates: 0, likes: 0, uses: 0, score: 0, examples: [] };
            x.templates += 1; x.likes += t.likes; x.uses += t.uses; x.score += t.score; x.examples.push(t);
            byStyle.set(tag, x);
        }));
        const styles = [...byStyle.values()].sort((a, b) => b.score - a.score).slice(0, 8)
            .map(x => ({ ...x, examples: x.examples.sort((a, b) => b.score - a.score).slice(0, 3).map(({ _id, title, imgSrc }) => ({ _id, title, imgSrc })) }));
        const templates = scored.sort((a, b) => b.score - a.score).slice(0, 12).map(({ score, ...t }) => t);
        return { days: TREND_DAYS, styles, templates, untagged: scored.filter(t => !t.styleTags.length).length };
    };

    // ------------------------------------------------------------------
    // Trang Designer
    // ------------------------------------------------------------------
    const dashboard = async (userId, now = new Date()) => {
        const partner = await designerOf(userId);
        if (!partner) throw new StudioError('Tài khoản này chưa là designer đang hợp tác. Đăng ký ở trang Chương trình Designer iCards.', 403);
        const lv = P.designerLevelById ? P.designerLevelById(partner.level || 'moi') : null;
        const [briefs, submissions, templates] = await Promise.all([
            Brief.find({ designer: partner._id }).select('code title tier status dueAt createdAt').sort({ createdAt: -1 }).limit(50).lean(),
            TemplateSubmission.find({ partner: partner._id }).select('-snapshot.pages -snapshot.design -snapshot.settings').sort({ createdAt: -1 }).limit(100).lean(),
            InvitationTemplate.find({ designer: partner._id }).select('title slug tier isActive licenseType season imgSrc likes styleTags createdAt').sort({ createdAt: -1 }).limit(200).lean(),
        ]);
        const ids = templates.map(t => t._id);
        const [all, month] = await Promise.all([
            validCounts(ids, { excludeUser: partner.user }),
            validCounts(ids, { from: monthStart(now), excludeUser: partner.user }),
        ]);
        // 27/11/2026: tạm thời không trả tỷ lệ chia, số tiền, sổ đối soát (chờ luật sư xem mô hình trang Designer).
        // Sổ đối soát vẫn ghi bình thường, admin xem ở trang Đối tác > Đối soát.
        return {
            partner: { _id: partner._id, displayName: partner.displayName, code: partner.code || '', slug: partner.slug || '', level: partner.level || 'moi', levelName: lv?.name || 'Mới', publicProfile: Boolean(partner.publicProfile) },
            briefs,
            submissions,
            templates: templates.map(t => ({ ...t, validAll: all.get(String(t._id)) || 0, validMonth: month.get(String(t._id)) || 0 })),
            trends: await trends(now),
            seasons: seasonList(now),
            rules: P.SUBMISSION_RULES,
        };
    };

    // ------------------------------------------------------------------
    // Gửi mẫu
    // ------------------------------------------------------------------
    const newCode = async () => {
        for (let i = 0; i < 6; i += 1) {
            const code = `MG-${crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6)}`;
            // eslint-disable-next-line no-await-in-loop
            if (!(await TemplateSubmission.exists({ code }))) return code;
        }
        throw new StudioError('Chưa tạo được mã, bạn thử lại.', 500);
    };

    /** Bản chụp thiệp nguồn: trang, thiết kế, cài đặt khối (bỏ khách, lời chúc, mật khẩu, tiền mừng...) */
    const snapshotOf = (inv) => {
        const o = typeof inv.toObject === 'function' ? inv.toObject() : inv;
        const pages = (o.content || []).map(p => ({ ...p, _id: undefined }));
        const s = { ...(o.settings || {}) };
        ['password', 'rsvp', 'inviteMessage', 'emailReminders', 'qrCodes', 'contactGroom', 'contactBride', 'shareImage', 'title', 'description', 'emailSubject', 'emailBody'].forEach(k => { delete s[k]; });
        const preview = [o.settings?.shareImage, o.settings?.heroImages?.main].find(u => !isPlaceholder(u)) || '';
        return { width: pages[0]?.canvasWidth || 800, height: pages[0]?.canvasHeight || 600, pages, design: o.design || {}, settings: s, previewImage: preview };
    };

    const submit = async (userId, body = {}, now = new Date()) => {
        const partner = await designerOf(userId);
        if (!partner) throw new StudioError('Chỉ designer đang hợp tác mới gửi được mẫu.', 403);
        if (!isId(body.invitationId)) throw new StudioError('Bạn chọn thiệp để gửi.');
        const inv = await Invitation.findOne({ _id: body.invitationId, user: userId, deletedAt: null });
        if (!inv) throw new StudioError('Không tìm thấy thiệp của bạn.', 404);
        if (!(inv.content || []).length) throw new StudioError('Thiệp chưa có trang nào.');
        const open = await TemplateSubmission.countDocuments({ partner: partner._id, status: { $in: ['cho-duyet', 'can-sua'] } });
        if (open >= P.SUBMISSION_RULES.maxOpen) throw new StudioError(`Bạn đang có ${open} mẫu chờ duyệt. Chờ iCards duyệt bớt rồi gửi tiếp.`, 429);
        const title = clean(body.title, 120);
        if (title.length < 4) throw new StudioError('Bạn đặt tên mẫu (ít nhất 4 ký tự).');
        const source = clean(body.sourceDeclaration, 2000);
        if (source.length < P.SUBMISSION_RULES.minSourceChars) throw new StudioError('Bạn kê nguồn ảnh, font, hoạ tiết đã dùng (bảng kê tài nguyên).');
        if (body.originalConfirmed !== true) throw new StudioError('Bạn xác nhận mẫu do bạn sáng tác và có quyền dùng mọi tài nguyên trong mẫu.');
        const licenseType = P.SUBMISSION_RULES.licenseTypes.includes(body.licenseType) ? body.licenseType : 'khong-doc-quyen';
        let tier = P.SUBMISSION_RULES.tiers.includes(body.tier) ? body.tier : 'standard';
        let season = '';
        if (body.season) {
            const s = P.seasonById(body.season);
            if (!s || P.seasonState(s, now) !== 'dang-nhan') throw new StudioError('Mùa mẫu này không còn nhận bài.');
            season = s.id;
            if (s.freeOnly) tier = 'free';
        }
        const sub = await TemplateSubmission.create({
            code: await newCode(), partner: partner._id, user: userId, invitation: inv._id, season,
            title, occasion: clean(body.occasion, 80), styleNote: clean(body.styleNote, 500), tier, licenseType,
            sourceDeclaration: source, aiDeclaration: clean(body.aiDeclaration, 500), originalConfirmed: true,
            snapshot: snapshotOf(inv),
            history: [{ status: 'cho-duyet', at: now, by: 'designer' }],
        });
        const o = sub.toObject();
        delete o.snapshot;
        return o;
    };

    const withdraw = async (userId, id) => {
        const partner = await designerOf(userId);
        if (!partner || !isId(id)) throw new StudioError('Không tìm thấy mẫu đã gửi.', 404);
        const sub = await TemplateSubmission.findOne({ _id: id, partner: partner._id });
        if (!sub) throw new StudioError('Không tìm thấy mẫu đã gửi.', 404);
        if (!['cho-duyet', 'can-sua'].includes(sub.status)) throw new StudioError('Mẫu đã duyệt xong, không rút được. Liên hệ iCards nếu cần gỡ khỏi kho.', 409);
        sub.status = 'rut';
        sub.history.push({ status: 'rut', at: new Date(), by: 'designer' });
        await sub.save();
        return { _id: sub._id, status: sub.status };
    };

    // ------------------------------------------------------------------
    // Admin duyệt
    // ------------------------------------------------------------------
    const adminList = async ({ status = '' } = {}) => {
        const q = status && P.SUBMISSION_STATUS_IDS.includes(status) ? { status } : {};
        return TemplateSubmission.find(q).select('-snapshot.pages -snapshot.design -snapshot.settings').populate('partner', 'displayName code level').sort({ createdAt: -1 }).limit(300).lean();
    };

    /** body = { action: 'duyet' | 'can-sua' | 'tu-choi', note, score, price, category, group, type } */
    const review = async (id, body = {}, adminId, now = new Date()) => {
        if (!isId(id)) throw new StudioError('Mã không hợp lệ.', 400);
        const sub = await TemplateSubmission.findById(id);
        if (!sub) throw new StudioError('Không tìm thấy mẫu đã gửi.', 404);
        if (!['cho-duyet', 'can-sua'].includes(sub.status)) throw new StudioError('Mẫu này đã xử lý xong.', 409);
        const action = body.action;
        const note = clean(body.note, 1000);
        const score = body.score === undefined || body.score === '' ? undefined : Math.max(0, Math.min(100, Math.round(Number(body.score) || 0)));
        if (!['duyet', 'can-sua', 'tu-choi'].includes(action)) throw new StudioError('Thao tác không hợp lệ.');
        if (action !== 'duyet' && !note) throw new StudioError('Ghi lý do để designer biết cần sửa gì.');
        if (action === 'duyet') {
            if (score !== undefined && score < P.SUBMISSION_RULES.passMark) throw new StudioError(`Mẫu dưới ${P.SUBMISSION_RULES.passMark} điểm chưa nhận lên kho.`);
            const category = clean(body.category, 80) || 'Thiệp mời';
            const group = clean(body.group, 80) || sub.occasion || 'Thiệp mời sự kiện';
            const type = clean(body.type, 80) || group;
            const price = sub.tier === 'free' ? 0 : Math.max(0, Math.round(Number(body.price) || 0));
            let title = sub.title;
            if (await InvitationTemplate.exists({ title })) title = `${sub.title} (${sub.code})`;
            const tpl = await InvitationTemplate.create({
                category, group, type, title,
                imgSrc: sub.snapshot?.previewImage || '/img/anh-chia-se-mac-dinh.jpg',
                description: sub.styleNote || '',
                templateData: { width: sub.snapshot?.width, height: sub.snapshot?.height, pages: sub.snapshot?.pages || [], settings: sub.snapshot?.settings || {}, design: sub.snapshot?.design || {} },
                price, tier: sub.tier, isActive: false, // admin kiểm tra ảnh bìa, giá rồi mới bật hiện
                designer: sub.partner, licenseType: sub.licenseType, licenseFrom: now,
                sourceDeclaration: sub.sourceDeclaration, aiDeclaration: sub.aiDeclaration,
                season: sub.season || '', submission: sub._id,
            });
            sub.template = tpl._id;
        }
        const status = { duyet: 'da-duyet', 'can-sua': 'can-sua', 'tu-choi': 'tu-choi' }[action];
        sub.status = status;
        sub.reviewNote = note;
        if (score !== undefined) sub.score = score;
        sub.reviewedBy = adminId; sub.reviewedAt = now;
        sub.history.push({ status, at: now, by: 'admin', note });
        await sub.save();
        const o = sub.toObject();
        delete o.snapshot;
        return o;
    };

    // ------------------------------------------------------------------
    // Mùa mẫu: bảng xếp hạng + thưởng
    // ------------------------------------------------------------------
    const seasonRanking = async (seasonId, { now = new Date() } = {}) => {
        const s = P.seasonById(seasonId);
        if (!s) throw new StudioError('Không có mùa mẫu này.', 404);
        const templates = await InvitationTemplate.find({ season: s.id, isActive: true, designer: { $ne: null } })
            .select('title slug imgSrc designer').populate('designer', 'displayName slug publicProfile user').lean();
        const from = dayStart(s.liveBy); const to = dayEnd(s.scoreTo);
        const counts = templates.length ? await validCounts(templates.map(t => t._id), { from, to }) : new Map();
        // không tính thiệp do chính designer của mẫu tạo
        const own = await Promise.all(templates.map(async t => (t.designer?.user ? (await validCounts([t._id], { from, to, excludeUser: t.designer.user })).get(String(t._id)) || 0 : counts.get(String(t._id)) || 0)));
        const rows = templates.map((t, i) => ({ template: t._id, title: t.title, slug: t.slug, imgSrc: t.imgSrc, designer: t.designer?._id, designerName: t.designer?.publicProfile ? t.designer.displayName : 'Designer iCards', designerSlug: t.designer?.publicProfile ? t.designer.slug : '', valid: own[i] }))
            .sort((a, b) => b.valid - a.valid || String(a.title).localeCompare(String(b.title)));
        rows.forEach((r, i) => { r.rank = i + 1; });
        return { season: { ...s, state: P.seasonState(s, now) }, rows };
    };

    /** Bảng công khai: chỉ thứ hạng, không lộ số lượt dùng */
    const publicSeasons = async (now = new Date()) => {
        const list = seasonList(now);
        const boards = await Promise.all(list.filter(s => ['dang-tinh', 'da-ket-thuc'].includes(s.state)).map(async (s) => {
            const r = await seasonRanking(s.id, { now });
            return [s.id, r.rows.slice(0, 10).map(({ valid, designer, ...rest }) => rest)];
        }));
        const byId = new Map(boards);
        return { seasons: list.map(s => ({ ...s, board: byId.get(s.id) || [] })), rules: P.SEASON_RULES };
    };

    /** Ghi thưởng mùa vào sổ đối soát (sau khi mùa kết thúc). Chạy lại không ghi trùng. */
    const recordSeasonPrizes = async (seasonId, adminId, now = new Date()) => {
        const { season, rows } = await seasonRanking(seasonId, { now });
        if (season.state !== 'da-ket-thuc') throw new StudioError('Mùa mẫu chưa kết thúc.', 409);
        const period = vnPeriod(dayEnd(season.scoreTo));
        let created = 0;
        const winners = rows.filter(r => r.valid >= P.SEASON_RULES.minValidToWin).slice(0, P.SEASON_RULES.prizes.length);
        for (let i = 0; i < winners.length; i += 1) {
            const r = winners[i];
            // eslint-disable-next-line no-await-in-loop
            const exists = await PartnerLedger.exists({ partner: r.designer, kind: 'thuong-mua', template: r.template, period });
            if (!exists) {
                // eslint-disable-next-line no-await-in-loop
                await PartnerLedger.create({ partner: r.designer, kind: 'thuong-mua', direction: 'tra-doi-tac', amount: P.SEASON_RULES.prizes[i], base: r.valid, template: r.template, period, status: 'cho', availableAt: now, note: `Hạng ${i + 1} mùa "${season.name}" (${r.valid} thiệp hợp lệ)`, createdBy: adminId });
                created += 1;
            }
        }
        return { season: season.id, winners: winners.map((w, i) => ({ rank: i + 1, title: w.title, valid: w.valid, amount: P.SEASON_RULES.prizes[i] })), created };
    };

    return { StudioError, designerOf, validCounts, trends, dashboard, submit, withdraw, adminList, review, seasonRanking, publicSeasons, recordSeasonPrizes, _internals: { snapshotOf } };
};
