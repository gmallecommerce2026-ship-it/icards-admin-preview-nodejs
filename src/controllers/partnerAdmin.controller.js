// src/controllers/partnerAdmin.controller.js
// Quản trị "Bán hàng cùng iCards" + "Chương trình Designer iCards" (16/11/2026). API: /api/v1/admin/partners, /leads, /briefs.
// Lõi: services/partnerCore.js (bản y hệt backend công khai); số liệu: config/partnerProgram.js.
const mongoose = require('mongoose');
const Partner = require('../models/partner.model');
const Lead = require('../models/partnerLead.model');
const Brief = require('../models/designBrief.model');
const PartnerLedger = require('../models/partnerLedger.model');
const InvitationTemplate = require('../models/invitationTemplate.model');
const Product = require('../models/product.model');
const core = require('../services/partner.service');
const P = require('../config/partnerProgram');

const isId = (id) => mongoose.Types.ObjectId.isValid(id);
const fail = (res, code, message) => res.status(code).json({ status: 'fail', message });
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const siteUrl = () => (process.env.FRONTEND_URL || 'https://icards.com.vn').replace(/\/+$/, '');
const result = (res, r, data) => (r.ok ? res.json({ status: 'success', data: data ?? r }) : fail(res, 400, r.reason));
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

exports.program = async (req, res, next) => {
    try {
        res.json({
            status: 'success',
            data: {
                ...P.publicProgram(), statuses: P.PARTNER_STATUSES, leadStatuses: P.LEAD_STATUSES, briefStatuses: P.BRIEF_STATUSES, briefForms: P.BRIEF_FORMS,
                applicationScorecard: P.APPLICATION_SCORECARD, faults: P.FAULTS, counts: await core.pilotCounts(), ledgerKinds: core.LEDGER_KIND_LABEL,
            },
        });
    } catch (e) { next(e); }
};

exports.list = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
        const filter = {};
        if (P.PARTNER_STATUS_IDS.includes(req.query.status)) filter.status = req.query.status;
        if (P.PARTNER_KIND_IDS.includes(req.query.kind)) filter.kind = req.query.kind;
        const q = String(req.query.q || '').trim().slice(0, 100);
        if (q) { const re = new RegExp(escapeRe(q), 'i'); filter.$or = [{ displayName: re }, { email: re }, { phone: re }, { code: re }]; }
        const kindFilter = P.PARTNER_KIND_IDS.includes(req.query.kind) ? { kind: req.query.kind } : {};
        const [items, total, counts] = await Promise.all([
            Partner.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('user', 'username email').lean(),
            Partner.countDocuments(filter),
            Partner.aggregate([{ $match: kindFilter }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
        ]);
        res.json({
            status: 'success', data: items.map(p => ({ ...p, faultPoints: P.activeFaultPoints(p.faults) })),
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
            counts: Object.fromEntries(counts.map(c => [c._id, c.n])), pilot: await core.pilotCounts(),
        });
    } catch (e) { next(e); }
};

exports.detail = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy đối tác.');
        const p = await Partner.findById(req.params.id).populate('user', 'username email createdAt').populate('reviewedBy', 'username').lean();
        if (!p) return fail(res, 404, 'Không tìm thấy đối tác.');
        const [templates, products, leads, ledger, briefs] = await Promise.all([
            InvitationTemplate.find({ designer: p._id }).select('title slug imgSrc price tier licenseType sharePct isActive licenseFrom').lean(),
            Product.find({ partner: p._id }).select('title price imgSrc category unit moq leadTimeDays serviceAreas').lean(),
            Lead.find({ partner: p._id }).sort({ createdAt: -1 }).limit(50).select('code status contractValue fee feeStatus createdAt product').populate('product', 'title').lean(),
            PartnerLedger.find({ partner: p._id }).sort({ createdAt: -1 }).limit(100).populate('template', 'title').populate('order', 'code').populate('lead', 'code').populate('brief', 'code').lean(),
            Brief.find({ designer: p._id }).sort({ createdAt: -1 }).limit(30).select('code title tier status dueAt fee scoreTotal lateDays').lean(),
        ]);
        res.json({
            status: 'success',
            data: {
                partner: p, templates, products, leads, ledger, briefs,
                faultPoints: P.activeFaultPoints(p.faults), verdict: P.applicationVerdict(p.kind, p.scores || {}),
                profileUrl: p.slug ? `${siteUrl()}/${p.kind === 'designer' ? 'tac-gia' : 'doi-tac'}/${p.slug}` : '',
                refLink: p.code ? `${siteUrl()}/?ref=${p.code}` : '',
            },
        });
    } catch (e) { next(e); }
};

exports.update = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy đối tác.');
        const p = await Partner.findById(req.params.id);
        if (!p) return fail(res, 404, 'Không tìm thấy đối tác.');
        const r = await core.updatePartner(p, req.body || {}, req.user._id);
        result(res, r, r.partner);
    } catch (e) { next(e); }
};

exports.attachTemplate = async (req, res, next) => {
    try {
        const p = isId(req.params.id) ? await Partner.findById(req.params.id) : null;
        if (!p) return fail(res, 404, 'Không tìm thấy đối tác.');
        if (!isId(req.body?.templateId)) return fail(res, 400, 'Chọn mẫu thiệp.');
        const r = await core.attachTemplate({ partner: p, templateId: req.body.templateId, licenseType: req.body.licenseType, sharePct: req.body.sharePct, detach: Boolean(req.body.detach), adminId: req.user._id });
        result(res, r, { template: r.template, freeFee: r.freeFee || null });
    } catch (e) { next(e); }
};
exports.attachProduct = async (req, res, next) => {
    try {
        const p = isId(req.params.id) ? await Partner.findById(req.params.id) : null;
        if (!p) return fail(res, 404, 'Không tìm thấy đối tác.');
        if (!isId(req.body?.productId)) return fail(res, 400, 'Chọn sản phẩm.');
        const r = await core.attachProduct({ partner: p, ...req.body, detach: Boolean(req.body.detach) });
        result(res, r, r.product);
    } catch (e) { next(e); }
};
exports.search = async (req, res, next) => {
    try {
        const q = String(req.query.q || '').trim().slice(0, 80);
        const re = q ? new RegExp(escapeRe(q), 'i') : null;
        if (req.query.type === 'product') {
            const items = await Product.find(re ? { title: re } : {}).select('title price category partner').limit(20).lean();
            return res.json({ status: 'success', data: items });
        }
        const items = await InvitationTemplate.find(re ? { title: re } : {}).select('title price tier designer licenseType').limit(20).lean();
        res.json({ status: 'success', data: items });
    } catch (e) { next(e); }
};

exports.addLedger = async (req, res, next) => {
    try {
        const p = isId(req.params.id) ? await Partner.findById(req.params.id).select('_id').lean() : null;
        if (!p) return fail(res, 404, 'Không tìm thấy đối tác.');
        const kind = ['dieu-chinh', 'thiet-ke-rieng'].includes(req.body?.kind) ? req.body.kind : null;
        const amount = Math.round(Number(req.body?.amount) || 0);
        const note = String(req.body?.note || '').trim().slice(0, 300);
        if (!kind || !amount || !note) return fail(res, 400, 'Chọn loại, nhập số tiền và ghi chú.');
        if (kind === 'thiet-ke-rieng' && amount < 0) return fail(res, 400, 'Thù lao thiết kế riêng phải lớn hơn 0.');
        const e = await PartnerLedger.create({ partner: p._id, kind, direction: 'tra-doi-tac', amount, period: core._internals.vnPeriod(), status: 'cho', availableAt: new Date(), note, createdBy: req.user._id });
        res.status(201).json({ status: 'success', data: e });
    } catch (e) { next(e); }
};
exports.setLedgerStatus = async (req, res, next) => {
    try {
        if (!isId(req.params.eid)) return fail(res, 404, 'Không tìm thấy dòng sổ.');
        if (!['cho', 'da-chot', 'da-tra', 'huy'].includes(req.body?.status)) return fail(res, 400, 'Trạng thái không hợp lệ.');
        const e = await PartnerLedger.findByIdAndUpdate(req.params.eid, { $set: { status: req.body.status } }, { new: true });
        if (!e) return fail(res, 404, 'Không tìm thấy dòng sổ.');
        if (e.lead && e.kind === 'phi-gioi-thieu') await Lead.updateOne({ _id: e.lead }, { $set: { feeStatus: e.status === 'da-tra' ? 'da-thu' : (e.status === 'huy' ? 'hoan' : 'chua-thu') } });
        res.json({ status: 'success', data: e });
    } catch (e) { next(e); }
};

exports.usageBonus = async (req, res, next) => {
    try {
        const period = PERIOD_RE.test(req.query.period || req.body?.period) ? (req.query.period || req.body.period) : core._internals.vnPeriod();
        const r = req.method === 'POST' ? await core.recordUsageBonus(period, req.user._id) : await core.usageBonus(period);
        res.json({ status: 'success', data: r });
    } catch (e) { next(e); }
};
exports.exportCsv = async (req, res, next) => {
    try {
        const period = PERIOD_RE.test(req.query.period) ? req.query.period : core._internals.vnPeriod();
        const r = req.params.what === 'yeu-cau-bao-gia' ? await core.leadsCsv(period) : await core.statementCsv(period);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="icards-${req.params.what === 'yeu-cau-bao-gia' ? 'yeu-cau-bao-gia' : 'bang-ke-doi-tac'}-${period}.csv"`);
        res.send(r.csv);
    } catch (e) { next(e); }
};

// --- Yêu cầu báo giá ---
exports.leads = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = 30;
        const filter = {};
        if (P.LEAD_STATUS_IDS.includes(req.query.status)) filter.status = req.query.status;
        if (isId(req.query.partner)) filter.partner = req.query.partner;
        const q = String(req.query.q || '').trim().slice(0, 60);
        if (q) filter.$or = [{ code: new RegExp(escapeRe(q), 'i') }, { 'contact.name': new RegExp(escapeRe(q), 'i') }];
        const [items, total, counts] = await Promise.all([
            Lead.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('partner', 'displayName kind code').populate('product', 'title').populate('user', 'username email').lean(),
            Lead.countDocuments(filter),
            Lead.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
        ]);
        const now = Date.now();
        res.json({
            status: 'success',
            data: items.map(l => ({ ...l, overdue: l.status === 'da-gui' && l.quoteDueAt && new Date(l.quoteDueAt).getTime() < now })),
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
            counts: Object.fromEntries(counts.map(c => [c._id, c.n])),
        });
    } catch (e) { next(e); }
};
exports.lead = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy yêu cầu.');
        const l = await Lead.findById(req.params.id).select('+reportToken').populate('partner', 'displayName kind code phone email').populate('product', 'title').populate('template', 'title').populate('user', 'username email').lean();
        if (!l) return fail(res, 404, 'Không tìm thấy yêu cầu.');
        res.json({ status: 'success', data: { ...l, reportUrl: `${siteUrl()}/doi-tac/bao-ket-qua/${l.reportToken}`, message: core.partnerMessage(l, l.partner, siteUrl()) } });
    } catch (e) { next(e); }
};
exports.updateLead = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy yêu cầu.');
        const l = await Lead.findById(req.params.id);
        if (!l) return fail(res, 404, 'Không tìm thấy yêu cầu.');
        const b = req.body || {};
        if (b.adminNote !== undefined) l.adminNote = String(b.adminNote).slice(0, 1000);
        if (b.feeStatus && ['chua-thu', 'da-thu', 'mien', 'hoan'].includes(b.feeStatus)) {
            if (req.user.role !== 'admin') return fail(res, 403, 'Chỉ quản trị viên ghi nhận thu phí.');
            l.feeStatus = b.feeStatus;
        }
        const r = await core.setLeadStatus(l, { status: b.status, contractValue: b.contractValue, by: 'admin', note: b.note, adminId: req.user._id });
        result(res, r, r.lead);
    } catch (e) { next(e); }
};

// --- Brief đặt hàng ---
exports.briefs = async (req, res, next) => {
    try {
        const filter = P.BRIEF_STATUS_IDS.includes(req.query.status) ? { status: req.query.status } : {};
        const items = await Brief.find(filter).sort({ createdAt: -1 }).limit(100).populate('designer', 'displayName level code').populate('template', 'title').lean();
        const now = Date.now();
        res.json({ status: 'success', data: items.map(b => ({ ...b, overdue: ['da-giao', 'phac-thao'].includes(b.status) && b.dueAt && new Date(b.dueAt).getTime() < now })) });
    } catch (e) { next(e); }
};
exports.createBrief = async (req, res, next) => {
    try { const r = await core.createBrief(req.body || {}, req.user._id); r.ok ? res.status(201).json({ status: 'success', data: r.brief }) : fail(res, 400, r.reason); } catch (e) { next(e); }
};
exports.updateBrief = async (req, res, next) => {
    try {
        if (!isId(req.params.id)) return fail(res, 404, 'Không tìm thấy brief.');
        const b = await Brief.findById(req.params.id);
        if (!b) return fail(res, 404, 'Không tìm thấy brief.');
        if (['sketch', 'accept'].includes(req.body?.action) && req.user.role !== 'admin') return fail(res, 403, 'Chỉ quản trị viên duyệt các mốc có phát sinh thanh toán.');
        const r = await core.updateBrief(b, req.body || {}, req.user._id);
        result(res, r, r.brief);
    } catch (e) { next(e); }
};
