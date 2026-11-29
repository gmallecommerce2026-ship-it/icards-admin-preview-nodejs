// src/services/partnerCore.js
// Lõi "Bán hàng cùng iCards" + "Chương trình Designer iCards" giai đoạn 0 (16/11/2026):
// đăng ký đối tác, duyệt, mã link riêng, trang hồ sơ, yêu cầu báo giá (lead) + nhật ký đồng ý, phí khi đơn thành công,
// brief đặt hàng (phí, trễ hạn, nghiệm thu), mẫu của designer, thưởng lượt dùng mẫu Free, gợi ý theo RSVP, bảng kê CSV.
// createPartnerCore({ Partner, Lead, Brief, PartnerLedger, Product, InvitationTemplate, Invitation, User, fingerprintOf })
// BẢN SAO Y HỆT ở icards-dashboard-backend-master/src/services/partnerCore.js (kiểm thử 5_kiem-thu/ban-hang.js so sánh).
const crypto = require('crypto');
const P = require('../config/partnerProgram');
const AP = require('../config/ambassadorProgram');

const { DAY } = P;
const clean = (v, max) => String(v ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanText = (v, max) => String(v ?? '').replace(/<[^>]*>/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
const PHONE_RE = /^(\+?84|0)\d{8,10}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const URL_RE = /^https?:\/\/[^\s<>"']+$/i;
const isId = (v) => /^[a-f0-9]{24}$/i.test(String(v || ''));
const stripAccents = (s = '') => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const slugify = (s) => stripAccents(String(s || '')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const vnPeriod = (date = new Date()) => {
    const d = new Date(new Date(date).getTime() + 7 * 3600 * 1000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const monthRange = (period) => {
    const [y, m] = String(period).split('-').map(Number);
    const from = new Date(Date.UTC(y, m - 1, 1) - 7 * 3600 * 1000);
    const to = new Date(Date.UTC(y, m, 1) - 7 * 3600 * 1000);
    return { from, to };
};
const csvCell = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (header, rows) => `﻿${[header, ...rows].map(r => r.map(csvCell).join(',')).join('\n')}\n`;
const randomCode = (prefix, len = 4) => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let t = '';
    for (let i = 0; i < len; i += 1) t += chars[crypto.randomInt(0, chars.length)];
    return `${prefix}${t}`;
};

// Trường công khai của đối tác (trang hồ sơ, nhãn "Đơn vị cung cấp")
const PUBLIC_FIELDS = 'displayName kind level founding city serviceAreas intro avatar slug code styles portfolioUrls publicProfile status';

module.exports = function createPartnerCore(deps) {
    const { Partner, Lead, Brief, PartnerLedger, Product, InvitationTemplate, Invitation, fingerprintOf } = deps;
    const isDup = (e) => e && e.code === 11000;

    // ------------------------------------------------------------------
    // Suất thí điểm, suất sáng lập
    // ------------------------------------------------------------------
    const pilotCounts = async () => {
        const rows = await Partner.aggregate([{ $match: { status: 'da-duyet' } }, { $group: { _id: { kind: '$kind', founding: '$founding' }, n: { $sum: 1 } } }]);
        const byKind = {}; const foundingByKind = {};
        rows.forEach((r) => {
            byKind[r._id.kind] = (byKind[r._id.kind] || 0) + r.n;
            if (r._id.founding) foundingByKind[r._id.kind] = (foundingByKind[r._id.kind] || 0) + r.n;
        });
        const suppliers = P.PARTNER_KINDS.filter(k => k.flow === 'gioi-thieu').reduce((s, k) => s + (byKind[k.id] || 0), 0);
        const founding = P.FOUNDING.slotGroups.map(g => {
            const used = g.kinds.reduce((s, k) => s + (foundingByKind[k] || 0), 0);
            return { id: g.id, label: g.label, slots: g.slots, used, left: Math.max(0, g.slots - used) };
        });
        return {
            byKind, suppliers, designers: byKind.designer || 0, founding,
            foundingLeft: founding.reduce((s, g) => s + g.left, 0),
            foundingOpen: Date.now() <= new Date(`${P.FOUNDING.deadline}T23:59:59+07:00`).getTime(),
        };
    };
    /** Còn suất thí điểm cho nhóm này không (để biết hồ sơ mới vào "danh sách chờ"). */
    const hasPilotRoom = (counts, kind) => {
        const k = P.kindById(kind);
        if (!k) return false;
        if (k.flow === 'designer') return counts.designers < P.PILOT.maxDesigners;
        if (k.flow === 'gioi-thieu') return (counts.byKind[kind] || 0) < P.PILOT.maxPerKind && counts.suppliers < P.PILOT.maxTotal;
        return true;
    };

    const bespokeProduct = () => Product.findOne({ category: 'Shop - Service', title: /thiết kế.*(theo yêu cầu|riêng)/i, $or: [{ partner: null }, { partner: { $exists: false } }] })
        .select('_id title price').lean();

    const openBriefs = () => Brief.find({ status: 'mo', isPublic: true }).sort({ publishBy: 1, createdAt: -1 }).limit(20)
        .select('code title purpose tier form pages fee publishBy campaign description').lean();

    const publicInfo = async () => {
        const [counts, briefs, bespoke] = await Promise.all([pilotCounts(), openBriefs(), bespokeProduct()]);
        return { ...P.publicProgram(), counts: { designers: counts.designers, suppliers: counts.suppliers, founding: counts.founding, foundingLeft: counts.foundingLeft, foundingOpen: counts.foundingOpen }, openBriefs: briefs, bespokeProduct: bespoke };
    };

    // ------------------------------------------------------------------
    // Đăng ký đối tác (web khách, cần đăng nhập)
    // ------------------------------------------------------------------
    const apply = async ({ user, body = {}, req }) => {
        if (user.role && user.role !== 'user') return { ok: false, code: 403, reason: 'Tài khoản nhân viên iCards không đăng ký làm đối tác được.' };
        const b = body;
        const kind = P.PARTNER_KIND_IDS.includes(b.kind) ? b.kind : null;
        const errors = {};
        const displayName = clean(b.displayName, 80);
        const contactName = clean(b.contactName, 80);
        const phone = clean(b.phone, 20).replace(/[\s.-]/g, '');
        const email = clean(b.email, 120).toLowerCase();
        const legalType = P.LEGAL_TYPES.some(t => t.id === b.legalType) ? b.legalType : 'ca-nhan';
        const intro = cleanText(b.intro, 1500);
        const portfolioUrls = (Array.isArray(b.portfolioUrls) ? b.portfolioUrls : String(b.portfolioUrls || '').split(/\s+/))
            .map(u => clean(u, 300)).filter(Boolean).slice(0, 10);
        if (!kind) errors.kind = 'Vui lòng chọn nhóm hợp tác.';
        if (displayName.length < 2) errors.displayName = kind === 'designer' ? 'Vui lòng nhập tên hiển thị (tên thật hoặc bút danh).' : 'Vui lòng nhập tên cửa hàng / thương hiệu.';
        if (!PHONE_RE.test(phone)) errors.phone = 'Số điện thoại / Zalo chưa đúng (vd 0912345678).';
        if (!EMAIL_RE.test(email)) errors.email = 'Email chưa đúng.';
        if (intro.length < 30) errors.intro = 'Giới thiệu ngắn về bạn và sản phẩm / phong cách (ít nhất 30 ký tự).';
        if (portfolioUrls.some(u => !URL_RE.test(u))) errors.portfolioUrls = 'Link portfolio / gian hàng cần bắt đầu bằng http:// hoặc https://';
        if (kind === 'designer' && portfolioUrls.length < 1) errors.portfolioUrls = 'Gửi ít nhất 1 link portfolio (Behance, Drive, Facebook...).';
        if (kind && kind !== 'designer' && kind !== 'doanh-nghiep' && !clean(b.productTypes, 300)) errors.productTypes = 'Cho iCards biết bạn bán hàng / dịch vụ gì.';
        if (b.agree !== true) errors.agree = 'Bạn cần đồng ý với chính sách hợp tác và việc iCards xử lý thông tin đăng ký.';
        if (Object.keys(errors).length) return { ok: false, code: 400, reason: Object.values(errors)[0], errors };

        const existing = await Partner.findOne({ user: user._id, kind });
        if (existing && ['da-duyet', 'tam-dung', 'cham-dut'].includes(existing.status)) {
            return { ok: false, code: 409, reason: 'Bạn đã là đối tác của iCards ở nhóm này. Liên hệ iCards nếu cần sửa thông tin.' };
        }
        const k = P.kindById(kind);
        const counts = await pilotCounts();
        const waitlist = !k.open || !hasPilotRoom(counts, kind);
        const fields = {
            displayName, contactName, phone, email, legalType, intro, portfolioUrls,
            city: clean(b.city, 60),
            serviceAreas: (Array.isArray(b.serviceAreas) ? b.serviceAreas : String(b.serviceAreas || '').split(',')).map(s => clean(s, 40)).filter(Boolean).slice(0, 10),
            styles: (Array.isArray(b.styles) ? b.styles : String(b.styles || '').split(',')).map(s => clean(s, 40)).filter(Boolean).slice(0, 8),
            experienceYears: Math.max(0, Math.min(60, Math.round(Number(b.experienceYears) || 0))),
            productTypes: clean(b.productTypes, 300),
            salesChannels: clean(b.salesChannels, 300),
            monthsSelling: Math.max(0, Math.min(600, Math.round(Number(b.monthsSelling) || 0))),
            hasEInvoice: b.hasEInvoice === true,
            cardsPerQuarter: Math.max(0, Math.min(100000, Math.round(Number(b.cardsPerQuarter) || 0))),
            termsVersion: P.PROGRAM_VERSION, agreedAt: new Date(), fingerprint: fingerprintOf ? fingerprintOf(req) : '',
            status: waitlist ? 'danh-sach-cho' : 'moi', rejectReason: '',
        };
        const doc = existing ? Object.assign(existing, fields) : new Partner({ user: user._id, kind, ...fields });
        await doc.save();
        return {
            ok: true, code: existing ? 200 : 201, status: doc.status,
            message: waitlist
                ? `Đã nhận hồ sơ vào danh sách chờ${k.opensAt ? ` (nhóm ${k.label.toLowerCase()} mở từ ${k.opensAt})` : ' (đã đủ suất thí điểm)'}. iCards sẽ liên hệ khi mở thêm suất.`
                : 'Đã gửi hồ sơ! iCards báo đã nhận trong 1 ngày làm việc và trả kết quả trong 7–10 ngày làm việc qua email / Zalo.',
        };
    };

    const SELF_FIELDS = 'kind status displayName legalType contactName phone email city serviceAreas portfolioUrls intro styles experienceYears productTypes salesChannels monthsSelling hasEInvoice cardsPerQuarter code slug level founding publicProfile rejectReason testTask createdAt approvedAt';
    const myApplications = async (userId) => {
        const list = await Partner.find({ user: userId }).select(SELF_FIELDS).lean();
        return Promise.all(list.map(async (p) => {
            if (p.status !== 'da-duyet') return p;
            if (p.kind === 'designer') {
                const templates = await InvitationTemplate.find({ designer: p._id }).select('title slug price tier isActive licenseType').limit(100).lean();
                return { ...p, templates };
            }
            const [products, leads] = await Promise.all([
                Product.find({ partner: p._id }).select('title price unit').limit(100).lean(),
                Lead.countDocuments({ partner: p._id }),
            ]);
            return { ...p, products, leadCount: leads };
        }));
    };

    // ------------------------------------------------------------------
    // Trang hồ sơ công khai, mã link riêng
    // ------------------------------------------------------------------
    const isPublic = (p) => p && p.status === 'da-duyet' && (p.kind !== 'designer' || p.publicProfile);
    const profileBySlug = async (slug) => {
        const p = await Partner.findOne({ slug: String(slug || '').toLowerCase() }).select(PUBLIC_FIELDS).lean();
        if (!isPublic(p)) return null;
        const [templates, products] = await Promise.all([
            p.kind === 'designer' ? InvitationTemplate.find({ designer: p._id, isActive: true }).select('title slug imgSrc price originalPrice tier likes category group type').sort({ displayOrder: 1, createdAt: -1 }).limit(60).lean() : [],
            p.kind !== 'designer' ? Product.find({ partner: p._id }).select('title price originalPrice imgSrc images unit moq leadTimeDays').limit(60).lean() : [],
        ]);
        const { status, publicProfile, ...partner } = p; // eslint-disable-line no-unused-vars
        return { partner, templates, products };
    };
    const codeInfo = async (code) => {
        const c = String(code || '').trim().toUpperCase();
        if (!P.isPartnerCode(c)) return null;
        const p = await Partner.findOne({ code: c, status: 'da-duyet' }).select('displayName kind slug code publicProfile status').lean();
        if (!p) return null;
        return { code: p.code, displayName: p.displayName, kind: p.kind, slug: isPublic(p) ? p.slug : '' };
    };
    const trackClick = async (code) => {
        const c = String(code || '').trim().toUpperCase();
        if (!P.isPartnerCode(c)) return false;
        const r = await Partner.updateOne({ code: c, status: 'da-duyet' }, { $inc: { clicks: 1 } });
        return r.modifiedCount > 0;
    };
    /** Đối tác gắn với sản phẩm / mẫu (để hiện nhãn "Đơn vị cung cấp", "Thiết kế bởi"). null nếu chưa duyệt. */
    const publicPartner = async (partnerId) => {
        if (!partnerId) return null;
        const p = await Partner.findById(partnerId).select(PUBLIC_FIELDS).lean();
        if (!p || p.status !== 'da-duyet') return null;
        return { _id: p._id, displayName: p.displayName, kind: p.kind, level: p.level, founding: p.founding, city: p.city, serviceAreas: p.serviceAreas, slug: isPublic(p) ? p.slug : '', code: p.code };
    };

    // ------------------------------------------------------------------
    // Yêu cầu báo giá
    // ------------------------------------------------------------------
    const newLeadCode = async () => {
        const d = new Date(Date.now() + 7 * 3600 * 1000);
        const ymd = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
        for (let i = 0; i < 8; i += 1) {
            const code = randomCode(`BG${ymd}-`);
            // eslint-disable-next-line no-await-in-loop
            if (!(await Lead.exists({ code }))) return code;
        }
        return `BG${Date.now().toString(36).toUpperCase()}`;
    };

    const createLead = async ({ user, body = {} }) => {
        const b = body;
        let product = null; let partner = null;
        if (isId(b.productId)) product = await Product.findById(b.productId).select('title partner').lean();
        const partnerId = product?.partner || (isId(b.partnerId) ? b.partnerId : null);
        if (partnerId) partner = await Partner.findById(partnerId).select('displayName kind status code user founding foundingFrom').lean();
        if (!partner || partner.status !== 'da-duyet' || P.kindById(partner.kind)?.flow !== 'gioi-thieu') {
            return { ok: false, code: 404, reason: 'Sản phẩm này chưa có đối tác nhận báo giá. Vui lòng gọi hotline iCards.' };
        }
        if (String(partner.user) === String(user._id)) return { ok: false, code: 400, reason: 'Bạn không thể gửi yêu cầu báo giá cho chính cửa hàng của mình.' };
        const errors = {};
        const name = clean(b.name, 80);
        const phone = clean(b.phone, 20).replace(/[\s.-]/g, '');
        const quantity = Math.max(0, Math.min(100000, Math.round(Number(b.quantity) || 0)));
        const eventDate = b.eventDate ? new Date(b.eventDate) : null;
        if (name.length < 2) errors.name = 'Vui lòng nhập họ tên.';
        if (!PHONE_RE.test(phone)) errors.phone = 'Số điện thoại chưa đúng (vd 0912345678).';
        if (eventDate && (Number.isNaN(eventDate.getTime()) || eventDate.getTime() < Date.now() - DAY)) errors.eventDate = 'Ngày tổ chức chưa đúng.';
        if (b.consent !== true) errors.consent = `Cần tích ô đồng ý để iCards chuyển thông tin cho ${partner.displayName}.`;
        if (Object.keys(errors).length) return { ok: false, code: 400, reason: Object.values(errors)[0], errors };
        const recent = await Lead.findOne({ user: user._id, partner: partner._id, ...(product ? { product: product._id } : {}), status: { $in: ['moi', 'da-gui'] }, createdAt: { $gt: new Date(Date.now() - DAY) } }).select('code').lean();
        if (recent) return { ok: false, code: 409, reason: `Bạn đã gửi yêu cầu ${recent.code} cho đối tác này trong 24 giờ qua. iCards đang xử lý.` };
        let invitation = null;
        if (isId(b.invitationId)) invitation = await Invitation.findOne({ _id: b.invitationId, user: user._id }).select('_id').lean();
        const refCode = String(b.refCode || '').trim().toUpperCase();
        const now = new Date();
        const lead = await Lead.create({
            code: await newLeadCode(), partner: partner._id, product: product?._id, invitation: invitation?._id, user: user._id,
            contact: { name, phone }, eventDate: eventDate || undefined, district: clean(b.district, 80), quantity, note: cleanText(b.note, 1000),
            consent: { text: P.consentText(partner.displayName), version: P.PROGRAM_VERSION, at: now },
            source: refCode && refCode === partner.code ? 'link-doi-tac' : (b.source === 'goi-y-rsvp' ? 'goi-y-rsvp' : 'icards'),
            status: 'moi', history: [{ status: 'moi', at: now, by: 'khach', note: '' }],
            reportToken: crypto.randomBytes(18).toString('hex'),
            deleteDataAt: new Date(now.getTime() + P.LEAD_RULES.deleteAfterDaysIfNotSigned * DAY),
        });
        return { ok: true, code: 201, lead: { _id: lead._id, code: lead.code, partnerName: partner.displayName } };
    };

    const LEAD_SELF_FIELDS = 'code partner product status eventDate district quantity note createdAt sentAt quotedAt closedAt withdrawnAt contact.name';
    const myLeads = (userId) => Lead.find({ user: userId }).sort({ createdAt: -1 }).limit(50).select(LEAD_SELF_FIELDS)
        .populate('partner', 'displayName slug kind').populate('product', 'title').lean();

    const withdrawConsent = async ({ userId, leadId }) => {
        const lead = await Lead.findOne({ _id: leadId, user: userId });
        if (!lead) return { ok: false, reason: 'Không tìm thấy yêu cầu.' };
        if (lead.status === 'rut-dong-y') return { ok: true, lead };
        lead.status = 'rut-dong-y';
        lead.withdrawnAt = new Date();
        lead.contact.phone = '';
        lead.history.push({ status: 'rut-dong-y', at: new Date(), by: 'khach', note: `Khách rút đồng ý. iCards báo đối tác xoá dữ liệu trong ${P.LEAD_RULES.withdrawDoneDays} ngày.` });
        await lead.save();
        return { ok: true, lead };
    };

    /** Tính lại phí theo giá trị hợp đồng (khi chốt). */
    const applyFee = async (lead) => {
        const partner = await Partner.findById(lead.partner).select('kind founding foundingFrom').lean();
        const f = P.leadFee({ kind: partner?.kind, contractValue: lead.contractValue, founding: partner?.founding, foundingFrom: partner?.foundingFrom, ownLink: lead.source === 'link-doi-tac', at: lead.closedAt || new Date() });
        lead.feeRate = f.rate;
        lead.fee = f.fee;
        lead.feeNote = f.note;
        if (lead.feeStatus === 'chua-tinh' || lead.feeStatus === 'mien' || lead.feeStatus === 'chua-thu') lead.feeStatus = f.fee > 0 ? 'chua-thu' : 'mien';
        return f;
    };

    /** Ghi sổ khi đơn chốt: phí đối tác trả iCards; in từ mẫu designer thì designer được 30% phí. */
    const syncLeadLedger = async (lead, adminId) => {
        const isSigned = lead.status === 'chot' && lead.fee > 0;
        const existing = await PartnerLedger.findOne({ lead: lead._id, kind: 'phi-gioi-thieu' });
        if (!isSigned) {
            if (existing && existing.status !== 'da-tra') { existing.status = 'huy'; await existing.save(); }
            await PartnerLedger.updateMany({ lead: lead._id, kind: 'in-an', status: { $ne: 'da-tra' } }, { $set: { status: 'huy' } });
            return;
        }
        const st = lead.feeStatus === 'da-thu' ? 'da-tra' : 'cho';
        if (existing) {
            Object.assign(existing, { amount: lead.fee, gross: lead.contractValue, base: lead.contractValue, rate: lead.feeRate, status: st });
            await existing.save();
        } else {
            try {
                await PartnerLedger.create({ partner: lead.partner, kind: 'phi-gioi-thieu', direction: 'thu-doi-tac', amount: lead.fee, gross: lead.contractValue, base: lead.contractValue, rate: lead.feeRate, lead: lead._id, period: vnPeriod(lead.closedAt), status: st, note: `Yêu cầu ${lead.code}`, createdBy: adminId });
            } catch (e) { if (!isDup(e)) throw e; }
        }
        if (lead.template) {
            const tpl = await InvitationTemplate.findById(lead.template).select('designer').lean();
            const partner = await Partner.findById(lead.partner).select('kind').lean();
            if (tpl?.designer && partner?.kind === 'in-an') {
                const amount = Math.round((lead.fee * P.FEES.printDesignerSharePct) / 100);
                await PartnerLedger.updateOne({ lead: lead._id, kind: 'in-an' }, {
                    $set: { partner: tpl.designer, direction: 'tra-doi-tac', amount, gross: lead.contractValue, base: lead.fee, rate: P.FEES.printDesignerSharePct / 100, template: lead.template, period: vnPeriod(lead.closedAt), status: lead.feeStatus === 'da-thu' ? 'cho' : 'cho', note: `In thiệp từ mẫu của designer (yêu cầu ${lead.code})` },
                }, { upsert: true });
            }
        }
    };

    const setLeadStatus = async (lead, { status, contractValue, by = 'admin', note = '', adminId }) => {
        const now = new Date();
        if (status && !P.LEAD_STATUS_IDS.includes(status)) return { ok: false, reason: 'Trạng thái không hợp lệ.' };
        if (lead.status === 'rut-dong-y' && status && status !== 'rut-dong-y') return { ok: false, reason: 'Khách đã rút đồng ý, không xử lý tiếp yêu cầu này.' };
        if (contractValue !== undefined && contractValue !== '') lead.contractValue = Math.max(0, Math.round(Number(contractValue) || 0));
        if (status === 'chot' && !(lead.contractValue > 0)) return { ok: false, reason: 'Nhập giá trị hợp đồng (trước VAT) khi chốt.' };
        if (status && status !== lead.status) {
            lead.status = status;
            if (status === 'da-gui') { lead.sentAt = now; lead.quoteDueAt = new Date(now.getTime() + P.LEAD_RULES.quoteHours * 3600 * 1000); }
            if (status === 'da-bao-gia') lead.quotedAt = now;
            if (['chot', 'khong-chot', 'huy'].includes(status)) lead.closedAt = now;
            if (status === 'chot') lead.deleteDataAt = undefined;
            lead.history.push({ status, at: now, by, note: clean(note, 300) });
        } else if (note) {
            lead.history.push({ status: lead.status, at: now, by, note: clean(note, 300) });
        }
        if (lead.status === 'chot') await applyFee(lead);
        else if (lead.feeStatus !== 'da-thu') { lead.fee = 0; lead.feeRate = 0; lead.feeNote = ''; lead.feeStatus = 'chua-tinh'; }
        await lead.save();
        await syncLeadLedger(lead, adminId);
        return { ok: true, lead };
    };

    /** Trang báo kết quả cho đối tác (link có mã bí mật, không cần tài khoản). Không trả SĐT nếu khách đã rút đồng ý. */
    const reportView = async (token) => {
        if (!/^[a-f0-9]{36}$/.test(String(token || ''))) return null;
        const lead = await Lead.findOne({ reportToken: token }).select('code status contact eventDate district quantity note product partner createdAt quoteDueAt contractValue')
            .populate('product', 'title').populate('partner', 'displayName').lean();
        if (!lead) return null;
        return { ...lead, contact: lead.status === 'rut-dong-y' ? { name: lead.contact?.name || '', phone: '' } : lead.contact, statuses: P.LEAD_STATUSES.filter(s => ['da-bao-gia', 'chot', 'khong-chot'].includes(s.id)) };
    };
    const reportByPartner = async (token, { status, contractValue, note }) => {
        if (!/^[a-f0-9]{36}$/.test(String(token || ''))) return { ok: false, reason: 'Link không hợp lệ.' };
        if (!['da-bao-gia', 'chot', 'khong-chot'].includes(status)) return { ok: false, reason: 'Chọn kết quả: đã báo giá, đã chốt hoặc không chốt.' };
        const lead = await Lead.findOne({ reportToken: token });
        if (!lead) return { ok: false, reason: 'Link không hợp lệ.' };
        lead.reportedAt = new Date();
        lead.partnerNote = clean(note, 500);
        return setLeadStatus(lead, { status, contractValue, by: 'doi-tac', note: lead.partnerNote });
    };

    /** Tin nhắn Zalo gửi đối tác (admin chép và gửi). */
    const partnerMessage = (lead, partner, siteUrl) => [
        `iCards gửi ${partner?.displayName || 'quý đối tác'} yêu cầu báo giá ${lead.code}:`,
        `- Khách: ${lead.contact?.name || ''} – ${lead.contact?.phone || '(đã rút đồng ý)'}`,
        lead.product ? `- Sản phẩm: ${lead.product.title || ''}` : '',
        lead.eventDate ? `- Ngày tổ chức: ${new Date(lead.eventDate).toLocaleDateString('vi-VN')}` : '',
        lead.district ? `- Khu vực: ${lead.district}` : '',
        lead.quantity ? `- Số lượng: ${lead.quantity}` : '',
        lead.note ? `- Ghi chú: ${lead.note}` : '',
        `Vui lòng xác nhận trong ${P.LEAD_RULES.ackHours} giờ và gửi báo giá cho khách trong ${P.LEAD_RULES.quoteHours} giờ.`,
        `Báo kết quả tại: ${siteUrl}/doi-tac/bao-ket-qua/${lead.reportToken}`,
        `Thông tin khách chỉ dùng để báo giá; xoá sau ${P.LEAD_RULES.deleteAfterDaysIfNotSigned} ngày nếu khách không đặt.`,
    ].filter(Boolean).join('\n');

    // ------------------------------------------------------------------
    // Gợi ý theo RSVP cho chủ tiệc (chỉ hiện trong trang quản lý thiệp của chính chủ)
    // ------------------------------------------------------------------
    const confirmedPeople = (inv) => (inv.guests || []).filter(g => g.status === 'attending').reduce((s, g) => s + Math.max(1, Number(g.attendingCount) || 1), 0);
    const suggestionFor = async ({ invitationId, userId, now = Date.now() }) => {
        if (!isId(invitationId)) return null;
        const inv = await Invitation.findOne({ _id: invitationId, user: userId }).select('guests settings.eventDate goiY template').populate('template', 'price tier').lean();
        if (!inv) return null;
        const cfg = P.SUGGESTIONS['qua-cam-on'];
        const state = inv.goiY || {};
        const cat = state['qua-cam-on'] || {};
        if (state.off || cat.dismissed || (cat.shown || 0) >= P.SUGGESTIONS.maxShowsPerCategory) return { show: false, canTurnOff: canTurnOff(inv) };
        const ev = inv.settings?.eventDate ? new Date(inv.settings.eventDate).getTime() : null;
        if (!ev) return { show: false, canTurnOff: canTurnOff(inv) };
        const daysBefore = (ev - now) / DAY;
        const n = confirmedPeople(inv);
        if (n < cfg.minConfirmed || daysBefore < cfg.minDaysBefore) return { show: false, canTurnOff: canTurnOff(inv), confirmed: n };
        const partners = await Partner.find({ kind: { $in: cfg.partnerKinds }, status: 'da-duyet' }).select('_id displayName slug level founding city').limit(10).lean();
        const products = partners.length ? await Product.find({ partner: { $in: partners.map(p => p._id) } }).select('title price imgSrc images unit moq partner').limit(6).lean() : [];
        if (!products.length) return { show: false, canTurnOff: canTurnOff(inv), confirmed: n };
        const byId = Object.fromEntries(partners.map(p => [String(p._id), p]));
        return {
            show: true, category: 'qua-cam-on', label: cfg.label, confirmed: n, suggestQty: P.suggestQty(n), daysLeft: Math.ceil(daysBefore),
            products: products.slice(0, 3).map(pr => ({ ...pr, partner: byId[String(pr.partner)] ? { displayName: byId[String(pr.partner)].displayName, slug: byId[String(pr.partner)].slug } : null })),
            canTurnOff: canTurnOff(inv),
        };
    };
    function canTurnOff(inv) {
        const tier = AP.tierOfTemplate(inv.template || {}).tier;
        const rank = AP.tierById(tier)?.rank || 1;
        return rank >= (AP.tierById(P.SUGGESTIONS.offSwitchFromTier)?.rank || 4);
    }
    const recordSuggestion = async ({ invitationId, userId, action, category = 'qua-cam-on' }) => {
        if (!isId(invitationId) || !['shown', 'dismiss', 'off', 'on'].includes(action)) return { ok: false, reason: 'Thao tác không hợp lệ.' };
        const inv = await Invitation.findOne({ _id: invitationId, user: userId }).select('_id template').populate('template', 'price tier').lean();
        if (!inv) return { ok: false, reason: 'Không tìm thấy thiệp.' };
        if (category !== 'qua-cam-on') return { ok: false, reason: 'Loại gợi ý không hợp lệ.' };
        let update;
        if (action === 'shown') update = { $inc: { 'goiY.qua-cam-on.shown': 1 } };
        else if (action === 'dismiss') update = { $set: { 'goiY.qua-cam-on.dismissed': true } };
        else {
            if (!canTurnOff(inv)) return { ok: false, reason: 'Nút tắt gợi ý dành cho thiệp từ cấp Luxury.' };
            update = { $set: { 'goiY.off': action === 'off' } };
        }
        await Invitation.collection.updateOne({ _id: inv._id }, update);
        return { ok: true };
    };

    // ------------------------------------------------------------------
    // Quản trị đối tác
    // ------------------------------------------------------------------
    const uniqueSlug = async (name, id) => {
        const base = slugify(name) || 'doi-tac';
        let s = base; let i = 2;
        // eslint-disable-next-line no-await-in-loop
        while (await Partner.exists({ slug: s, _id: { $ne: id } })) { s = `${base}-${i}`; i += 1; }
        return s;
    };
    const newPartnerCode = async (partner) => {
        const prefix = P.kindById(partner.kind)?.codePrefix || 'DT';
        const base = stripAccents(partner.displayName).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'ICARDS';
        for (let i = 0; i < 20; i += 1) {
            const code = `${prefix}-${base}${i === 0 ? '' : crypto.randomInt(10, 99)}`;
            // eslint-disable-next-line no-await-in-loop
            if (P.isPartnerCode(code) && !(await Partner.exists({ code, _id: { $ne: partner._id } }))) return code;
        }
        return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    };

    const updatePartner = async (partner, b = {}, adminId) => {
        const action = String(b.action || 'update');
        const now = new Date();
        if (b.scores && typeof b.scores === 'object') {
            const scores = {};
            P.APPLICATION_SCORECARD.forEach(c => { scores[c.id] = Math.max(0, Math.min(c.max, Math.round(Number(b.scores[c.id]) || 0))); });
            partner.scores = scores;
            partner.scoreTotal = P.applicationVerdict(partner.kind, scores).total;
        }
        if (b.verified && typeof b.verified === 'object') {
            ['identity', 'tax', 'bank'].forEach(k => { if (b.verified[k] !== undefined) partner.verified[k] = Boolean(b.verified[k]); });
            if (b.verified.note !== undefined) partner.verified.note = clean(b.verified.note, 300);
            partner.verified.at = now; partner.verified.by = adminId;
        }
        ['adminNote'].forEach(k => { if (b[k] !== undefined) partner[k] = cleanText(b[k], 1000); });
        if (b.displayName !== undefined && clean(b.displayName, 80).length >= 2) partner.displayName = clean(b.displayName, 80);
        if (b.intro !== undefined) partner.intro = cleanText(b.intro, 1500);
        if (b.city !== undefined) partner.city = clean(b.city, 60);
        if (b.avatar !== undefined) partner.avatar = URL_RE.test(String(b.avatar)) ? clean(b.avatar, 500) : '';
        if (b.publicProfile !== undefined) partner.publicProfile = Boolean(b.publicProfile);
        if (b.serviceAreas !== undefined) partner.serviceAreas = (Array.isArray(b.serviceAreas) ? b.serviceAreas : String(b.serviceAreas).split(',')).map(s => clean(s, 40)).filter(Boolean).slice(0, 10);
        if (b.level !== undefined) {
            const allowed = partner.kind === 'designer' ? P.DESIGNER_LEVEL_IDS : P.SUPPLIER_LEVEL_IDS;
            if (b.level && !allowed.includes(b.level)) return { ok: false, reason: 'Cấp không hợp lệ.' };
            partner.level = b.level || '';
        }
        if (b.shareOverride !== undefined) {
            const v = b.shareOverride === null || b.shareOverride === '' ? null : Number(b.shareOverride);
            if (v !== null && (!Number.isFinite(v) || v < 0 || v > 0.8)) return { ok: false, reason: 'Tỷ lệ chia riêng từ 0 đến 0,8 (80%).' };
            partner.shareOverride = v;
        }
        if (b.founding !== undefined) {
            const want = Boolean(b.founding);
            if (want && !partner.founding) {
                const counts = await pilotCounts();
                const group = counts.founding.find(g => P.FOUNDING.slotGroups.find(x => x.id === g.id).kinds.includes(partner.kind));
                if (!group || group.left <= 0) return { ok: false, reason: 'Nhóm này đã hết suất đối tác sáng lập.' };
                if (!counts.foundingOpen) return { ok: false, reason: `Đã quá hạn nhận đối tác sáng lập (${P.FOUNDING.deadline}).` };
            }
            partner.founding = want;
            if (want && !partner.foundingFrom) partner.foundingFrom = partner.approvedAt || now;
        }
        if (b.code !== undefined && b.code) {
            const c = String(b.code).trim().toUpperCase();
            if (!P.isPartnerCode(c)) return { ok: false, reason: 'Mã dạng TG-XXX (designer), DT-XXX (nhà cung cấp) hoặc DN-XXX (doanh nghiệp).' };
            if (await Partner.exists({ code: c, _id: { $ne: partner._id } })) return { ok: false, reason: `Mã ${c} đã có người dùng.` };
            partner.code = c;
        }
        if (b.testTask && typeof b.testTask === 'object') {
            if (b.testTask.brief !== undefined) partner.testTask.brief = cleanText(b.testTask.brief, 1000);
            if (b.testTask.result !== undefined && ['', 'dat', 'chua-dat'].includes(b.testTask.result)) partner.testTask.result = b.testTask.result;
            if (b.testTask.note !== undefined) partner.testTask.note = clean(b.testTask.note, 500);
            if (b.testTask.submitted) partner.testTask.submittedAt = now;
        }
        if (b.fault && typeof b.fault === 'object') {
            const fk = P.FAULTS.kinds.find(f => f.id === b.fault.kind);
            if (!fk) return { ok: false, reason: 'Loại lỗi không hợp lệ.' };
            partner.faults.push({ kind: fk.id, points: fk.points, reason: clean(b.fault.reason, 300), at: now, by: adminId });
        }

        if (action === 'approve') {
            if (partner.kind === 'designer' && partner.testTask?.result !== 'dat' && !b.skipTest) return { ok: false, reason: 'Designer cần bài thử đạt trước khi duyệt (hoặc chọn bỏ qua bài thử cho designer đặc cách).' };
            partner.status = 'da-duyet';
            partner.approvedAt = partner.approvedAt || now;
            partner.rejectReason = '';
            if (!partner.level) partner.level = partner.kind === 'designer' ? 'moi' : 'thu-nghiem';
            if (!partner.slug) partner.slug = await uniqueSlug(partner.displayName, partner._id);
            if (!partner.code && P.kindById(partner.kind)?.codePrefix) partner.code = await newPartnerCode(partner);
            if (partner.kind !== 'designer') partner.publicProfile = true;
            if (partner.founding && !partner.foundingFrom) partner.foundingFrom = partner.approvedAt;
        } else if (action === 'test') {
            partner.status = 'bai-thu';
            partner.testTask.dueAt = new Date(now.getTime() + P.DESIGNER_RULES.testHours * 3600 * 1000);
            if (b.testBrief) partner.testTask.brief = cleanText(b.testBrief, 1000);
        } else if (action === 'more') {
            partner.status = 'cho-bo-sung';
            partner.rejectReason = clean(b.rejectReason, 500);
        } else if (action === 'reject') {
            partner.status = 'tu-choi';
            partner.rejectReason = clean(b.rejectReason, 500);
        } else if (action === 'waitlist') {
            partner.status = 'danh-sach-cho';
        } else if (action === 'suspend') {
            if (partner.status !== 'da-duyet') return { ok: false, reason: 'Chỉ tạm dừng được đối tác đang hợp tác.' };
            partner.status = 'tam-dung';
        } else if (action === 'reactivate') {
            if (partner.status !== 'tam-dung') return { ok: false, reason: 'Chỉ mở lại được đối tác đang tạm dừng.' };
            partner.status = 'da-duyet';
        } else if (action === 'end') {
            partner.status = 'cham-dut';
        } else if (action !== 'update') {
            return { ok: false, reason: 'Thao tác không hợp lệ.' };
        }
        if (action !== 'update') { partner.reviewedBy = adminId; partner.reviewedAt = now; }
        try {
            await partner.save();
        } catch (e) {
            if (isDup(e)) return { ok: false, reason: 'Mã hoặc đường dẫn hồ sơ đã có người dùng.' };
            throw e;
        }
        return { ok: true, partner };
    };

    /** Gắn / bỏ mẫu thiệp của designer. Mẫu Free mới gắn (ký gửi) được phí 200.000đ, tối đa 5 mẫu/tháng. */
    const attachTemplate = async ({ partner, templateId, licenseType, sharePct, detach = false, adminId }) => {
        if (partner.kind !== 'designer') return { ok: false, reason: 'Chỉ gắn mẫu thiệp cho designer.' };
        const tpl = await InvitationTemplate.findById(templateId);
        if (!tpl) return { ok: false, reason: 'Không tìm thấy mẫu thiệp.' };
        if (detach) {
            if (String(tpl.designer) !== String(partner._id)) return { ok: false, reason: 'Mẫu không thuộc designer này.' };
            tpl.designer = undefined; tpl.licenseType = ''; tpl.sharePct = null;
            await tpl.save();
            return { ok: true, template: tpl };
        }
        if (!P.LICENSE_IDS.includes(licenseType)) return { ok: false, reason: 'Chọn hình thức cấp phép.' };
        if (tpl.designer && String(tpl.designer) !== String(partner._id)) return { ok: false, reason: 'Mẫu đang ghi tên designer khác.' };
        const fresh = !tpl.designer;
        tpl.designer = partner._id;
        tpl.licenseType = licenseType;
        tpl.sharePct = sharePct === '' || sharePct == null ? null : Math.max(0, Math.min(0.8, Number(sharePct)));
        if (fresh) tpl.licenseFrom = new Date();
        await tpl.save();
        let freeFee = null;
        const isFree = !(Number(tpl.price) > 0);
        if (fresh && isFree && ['khong-doc-quyen', 'doc-quyen'].includes(licenseType)) {
            const period = vnPeriod();
            const count = await PartnerLedger.countDocuments({ partner: partner._id, kind: 'phi-mau-free', period, status: { $ne: 'huy' } });
            if (count < P.DESIGNER_RULES.freeTemplatesPerMonth && !(await PartnerLedger.exists({ partner: partner._id, kind: 'phi-mau-free', template: tpl._id }))) {
                freeFee = await PartnerLedger.create({ partner: partner._id, kind: 'phi-mau-free', direction: 'tra-doi-tac', amount: P.DESIGNER_RULES.freeTemplateFee, template: tpl._id, period, status: 'cho', availableAt: new Date(), note: `Mẫu Free được duyệt: ${tpl.title}`, createdBy: adminId });
            }
        }
        return { ok: true, template: tpl, freeFee };
    };

    /** Gắn / bỏ sản phẩm của đối tác giới thiệu + thông tin bắt buộc (đơn vị tính, tối thiểu, đặt trước, khu vực). */
    const attachProduct = async ({ partner, productId, unit, moq, leadTimeDays, serviceAreas, detach = false }) => {
        if (P.kindById(partner.kind)?.flow !== 'gioi-thieu') return { ok: false, reason: 'Chỉ gắn sản phẩm cho đối tác quà / in / trang trí / dịch vụ.' };
        const prod = await Product.findById(productId);
        if (!prod) return { ok: false, reason: 'Không tìm thấy sản phẩm.' };
        if (detach) {
            if (String(prod.partner) !== String(partner._id)) return { ok: false, reason: 'Sản phẩm không thuộc đối tác này.' };
            prod.partner = undefined;
            await prod.save();
            return { ok: true, product: prod };
        }
        if (prod.partner && String(prod.partner) !== String(partner._id)) return { ok: false, reason: 'Sản phẩm đang gắn với đối tác khác.' };
        const u = clean(unit, 40);
        if (!u) return { ok: false, reason: 'Nhập đơn vị tính (hộp, bộ, gói, buổi...).' };
        prod.partner = partner._id;
        prod.unit = u;
        prod.moq = Math.max(0, Math.round(Number(moq) || 0));
        prod.leadTimeDays = Math.max(0, Math.round(Number(leadTimeDays) || 0));
        prod.serviceAreas = (Array.isArray(serviceAreas) ? serviceAreas : String(serviceAreas || '').split(',')).map(s => clean(s, 40)).filter(Boolean).slice(0, 10);
        await prod.save();
        return { ok: true, product: prod };
    };

    // ------------------------------------------------------------------
    // Brief đặt hàng
    // ------------------------------------------------------------------
    const newBriefCode = async () => {
        const d = new Date(Date.now() + 7 * 3600 * 1000);
        const ym = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
        for (let i = 0; i < 8; i += 1) {
            const code = randomCode(`BR${ym}-`, 3);
            // eslint-disable-next-line no-await-in-loop
            if (!(await Brief.exists({ code }))) return code;
        }
        return `BR${Date.now().toString(36).toUpperCase()}`;
    };
    const briefFields = (brief, b) => {
        if (b.title !== undefined) brief.title = clean(b.title, 150);
        if (b.purpose !== undefined && ['cuoi', 'su-kien', 'chuc-mung'].includes(b.purpose)) brief.purpose = b.purpose;
        if (b.tier !== undefined && P.BRIEF_FEES[b.tier]) brief.tier = b.tier;
        if (b.form !== undefined && P.BRIEF_FORMS.some(f => f.id === b.form)) brief.form = b.form;
        if (b.pages !== undefined) brief.pages = Math.max(1, Math.min(12, Math.round(Number(b.pages) || 1)));
        if (b.extraPalettes !== undefined) brief.extraPalettes = Math.max(0, Math.min(3, Math.round(Number(b.extraPalettes) || 0)));
        if (b.rush !== undefined) brief.rush = Boolean(b.rush);
        if (b.description !== undefined) brief.description = cleanText(b.description, 3000);
        if (b.campaign !== undefined) brief.campaign = P.CAMPAIGNS.some(c => c.id === b.campaign) ? b.campaign : '';
        if (b.publishBy !== undefined) brief.publishBy = b.publishBy ? new Date(b.publishBy) : undefined;
        if (b.isPublic !== undefined) brief.isPublic = Boolean(b.isPublic);
        if (!brief.sketchApprovedAt) brief.fee = P.briefFee({ tier: brief.tier, purpose: brief.purpose, form: brief.form, extraPalettes: brief.extraPalettes, rush: brief.rush });
    };
    const createBrief = async (b, adminId) => {
        const brief = new Brief({ code: await newBriefCode(), title: 'Brief', createdBy: adminId, history: [{ status: 'nhap', at: new Date(), by: 'admin' }] });
        briefFields(brief, b);
        if (!brief.title || brief.title.length < 3) return { ok: false, reason: 'Nhập tên brief.' };
        if (b.status === 'mo') { brief.status = 'mo'; brief.history.push({ status: 'mo', at: new Date(), by: 'admin' }); }
        await brief.save();
        return { ok: true, brief };
    };

    const briefPay = async (brief, kind, amount, note, adminId) => {
        if (!(amount > 0) || !brief.designer) return null;
        const exists = await PartnerLedger.findOne({ brief: brief._id, kind: 'dat-hang', note: new RegExp(`^${kind}`) }).lean();
        if (exists) return exists;
        return PartnerLedger.create({ partner: brief.designer, kind: 'dat-hang', direction: 'tra-doi-tac', amount, gross: brief.fee.total, base: brief.fee.total, brief: brief._id, period: vnPeriod(), status: 'cho', availableAt: new Date(), note: `${kind}: ${note}`, createdBy: adminId });
    };

    const updateBrief = async (brief, b = {}, adminId) => {
        const action = String(b.action || 'update');
        const now = new Date();
        const by = 'admin';
        if (action === 'update') {
            briefFields(brief, b);
        } else if (action === 'open') {
            if (!['nhap', 'mo'].includes(brief.status)) return { ok: false, reason: 'Brief đã giao, không mở lại được.' };
            brief.status = 'mo';
        } else if (action === 'assign') {
            if (!['nhap', 'mo', 'da-giao'].includes(brief.status)) return { ok: false, reason: 'Brief đã qua bước phác thảo, không đổi designer.' };
            const designer = isId(b.designerId) ? await Partner.findById(b.designerId).select('kind status level').lean() : null;
            if (!designer || designer.kind !== 'designer' || designer.status !== 'da-duyet') return { ok: false, reason: 'Chọn một designer đang hợp tác.' };
            const lv = P.designerLevelById(designer.level);
            if (!lv.briefTiers.includes(brief.tier) && !b.override) return { ok: false, reason: `Designer cấp ${lv.name} chưa nhận brief ${brief.tier}. Chọn "đặc cách" nếu là đợt sáng lập.` };
            brief.designer = designer._id;
            brief.assignedAt = now;
            brief.dueAt = P.addWorkingDays(now, brief.fee?.days || 5);
            brief.status = 'da-giao';
        } else if (action === 'sketch') {
            if (brief.status !== 'da-giao') return { ok: false, reason: 'Chỉ duyệt phác thảo khi brief đã giao.' };
            brief.status = 'phac-thao';
            brief.sketchApprovedAt = now;
            await briefPay(brief, '30%', brief.fee.sketchPay, `duyệt phác thảo ${brief.code}`, adminId);
        } else if (action === 'submit') {
            if (!['da-giao', 'phac-thao'].includes(brief.status)) return { ok: false, reason: 'Brief chưa giao hoặc đã nghiệm thu.' };
            brief.status = 'cho-duyet';
            brief.submittedAt = now;
            brief.lateDays = P.workingDaysLate(brief.dueAt, now);
            brief.deductPct = brief.lateDays > P.BRIEF_RULES.lateDeductAfterDays ? P.BRIEF_RULES.lateDeductPct : 0;
        } else if (action === 'score') {
            const scores = {};
            P.TEMPLATE_SCORECARD.forEach(c => { scores[c.id] = Math.max(0, Math.min(c.max, Math.round(Number(b.scores?.[c.id]) || 0))); });
            brief.scores = scores;
            brief.scoreTotal = Object.values(scores).reduce((s, v) => s + v, 0);
            if (b.reviewNote !== undefined) brief.reviewNote = cleanText(b.reviewNote, 2000);
        } else if (action === 'accept') {
            if (brief.status !== 'cho-duyet') return { ok: false, reason: 'Chỉ nghiệm thu bản đã nộp.' };
            const pass = P.templatePassMark(brief.tier);
            if ((brief.scoreTotal || 0) < pass) return { ok: false, reason: `Phiếu chấm cần đạt từ ${pass} điểm (hiện ${brief.scoreTotal || 0}).` };
            brief.status = 'nghiem-thu';
            brief.acceptedAt = now;
            const sketch = brief.sketchApprovedAt ? brief.fee.sketchPay : 0;
            const final = Math.round((brief.fee.total * (100 - (brief.deductPct || 0))) / 100) - sketch;
            await briefPay(brief, brief.sketchApprovedAt ? '70%' : '100%', final, `nghiệm thu ${brief.code}${brief.deductPct ? ` (trừ ${brief.deductPct}% do trễ ${brief.lateDays} ngày làm việc)` : ''}`, adminId);
            if (isId(b.templateId)) {
                const tpl = await InvitationTemplate.findById(b.templateId);
                if (tpl) {
                    tpl.designer = brief.designer;
                    tpl.licenseType = brief.form === 'mua-dut' ? 'mua-dut' : 'dat-hang-lai';
                    tpl.sharePct = brief.form === 'mua-dut' ? null : (brief.fee.sharePct || 0) / 100;
                    tpl.licenseFrom = now;
                    if (!tpl.tier) tpl.tier = brief.tier;
                    await tpl.save();
                    brief.template = tpl._id;
                }
            }
        } else if (action === 'cancel') {
            if (['nghiem-thu', 'huy'].includes(brief.status)) return { ok: false, reason: 'Brief đã kết thúc.' };
            brief.status = 'huy';
            brief.cancelledAt = now;
        } else {
            return { ok: false, reason: 'Thao tác không hợp lệ.' };
        }
        if (action !== 'update' && action !== 'score') brief.history.push({ status: brief.status, at: now, by, note: clean(b.note, 300) });
        await brief.save();
        return { ok: true, brief };
    };

    // ------------------------------------------------------------------
    // Thưởng lượt dùng mẫu Free của designer + bảng kê tháng
    // ------------------------------------------------------------------
    /** Thiệp hợp lệ (cùng quy tắc "thành viên hợp lệ" của Đại sứ): ≥ 5 khách hoặc ≥ 1 phản hồi; không phải của chính designer. */
    const usageBonus = async (period) => {
        const { from, to } = monthRange(period);
        const designers = await Partner.find({ kind: 'designer', status: { $in: ['da-duyet', 'tam-dung'] } }).select('_id user displayName').lean();
        const rows = [];
        for (const d of designers) {
            // eslint-disable-next-line no-await-in-loop
            const templates = await InvitationTemplate.find({ designer: d._id, $or: [{ price: 0 }, { price: null }], licenseType: { $in: ['khong-doc-quyen', 'doc-quyen', 'dat-hang-lai'] } }).select('_id title').lean();
            for (const t of templates) {
                // eslint-disable-next-line no-await-in-loop
                const invs = await Invitation.find({ template: t._id, createdAt: { $gte: from, $lt: to }, user: { $ne: d.user } }).select('guests wishes').lean();
                const valid = invs.filter(inv => (inv.guests || []).length >= AP.RULES.qualifyMinGuests
                    || (inv.guests || []).filter(g => g.status && g.status !== 'pending').length + (inv.wishes || []).length >= AP.RULES.qualifyMinResponses).length;
                if (valid > 0) rows.push({ partner: d._id, displayName: d.displayName, template: t._id, title: t.title, valid, amount: Math.min(valid * P.DESIGNER_RULES.usageBonusPerCard, P.DESIGNER_RULES.usageBonusCapPerTemplate) });
            }
        }
        const total = rows.reduce((s, r) => s + r.amount, 0);
        const fund = P.DESIGNER_RULES.usageBonusFundPerMonth;
        const scale = total > fund ? fund / total : 1;
        rows.forEach((r) => { r.paid = Math.floor(r.amount * scale); });
        return { period, rows, total, fund, scaled: scale < 1, paidTotal: rows.reduce((s, r) => s + r.paid, 0) };
    };
    const recordUsageBonus = async (period, adminId) => {
        const ub = await usageBonus(period);
        let created = 0;
        for (const r of ub.rows) {
            if (!r.paid) continue;
            // eslint-disable-next-line no-await-in-loop
            const exists = await PartnerLedger.exists({ partner: r.partner, kind: 'thuong-luot-dung', period, template: r.template });
            if (exists) continue;
            // eslint-disable-next-line no-await-in-loop
            await PartnerLedger.create({ partner: r.partner, kind: 'thuong-luot-dung', direction: 'tra-doi-tac', amount: r.paid, base: r.valid, template: r.template, period, status: 'cho', availableAt: new Date(), note: `${r.valid} thiệp hợp lệ từ mẫu "${r.title}" tháng ${period}${ub.scaled ? ' (chia theo quỹ)' : ''}`, createdBy: adminId });
            created += 1;
        }
        return { ...ub, created };
    };

    const LEDGER_KIND_LABEL = {
        'chia-doanh-thu': 'Chia doanh thu mẫu', 'phi-mau-free': 'Phí mẫu Free', 'thuong-luot-dung': 'Thưởng lượt dùng', 'dat-hang': 'Đặt hàng mẫu',
        'thiet-ke-rieng': 'Thiết kế riêng', 'in-an': 'Chia phí in từ mẫu', 'phi-gioi-thieu': 'Phí giới thiệu (đối tác trả)', 'dieu-chinh': 'Điều chỉnh', 'thuong-mua': 'Thưởng mùa mẫu',
    };
    /** Bảng kê tháng (CSV): mọi dòng sổ của tháng + dòng iCards phải trả đã qua 14 ngày. */
    const statementCsv = async (period) => {
        const { to } = monthRange(period);
        const entries = await PartnerLedger.find({ $or: [{ period }, { period: { $lt: period }, status: 'cho' }], status: { $ne: 'huy' } })
            .populate('partner', 'displayName kind code legalType').populate('template', 'title').populate('lead', 'code').populate('brief', 'code').populate('order', 'code')
            .sort({ partner: 1, createdAt: 1 }).lean();
        const header = ['Đối tác', 'Nhóm', 'Mã', 'Loại khoản', 'Chiều', 'Số tiền (đ)', 'Giá trị gốc (đ)', 'Cơ sở tính (đ)', 'Tỷ lệ', 'Tháng ghi nhận', 'Đủ điều kiện chi', 'Trạng thái', 'Chứng từ', 'Ghi chú'];
        const rows = entries.map(e => [
            e.partner?.displayName || '', P.kindById(e.partner?.kind)?.label || '', e.partner?.code || '', LEDGER_KIND_LABEL[e.kind] || e.kind,
            e.direction === 'thu-doi-tac' ? 'Đối tác trả iCards' : 'iCards trả đối tác', e.amount, e.gross || '', e.base || '', e.rate ? `${Math.round(e.rate * 1000) / 10}%` : '',
            e.period, e.direction === 'tra-doi-tac' ? (!e.availableAt || new Date(e.availableAt) < to ? 'Có' : `Từ ${new Date(e.availableAt).toLocaleDateString('vi-VN')}`) : '',
            e.status, e.order?.code || e.lead?.code || e.brief?.code || e.template?.title || '', e.note || '',
        ]);
        return { csv: toCsv(header, rows), count: rows.length };
    };
    const leadsCsv = async (period) => {
        const { from, to } = monthRange(period);
        const leads = await Lead.find({ createdAt: { $gte: from, $lt: to } }).populate('partner', 'displayName code').populate('product', 'title').sort({ partner: 1, createdAt: 1 }).lean();
        const header = ['Mã yêu cầu', 'Ngày gửi', 'Đối tác', 'Sản phẩm', 'Nguồn', 'Trạng thái', 'Giá trị hợp đồng trước VAT (đ)', 'Tỷ lệ phí', 'Phí iCards (đ)', 'Tình trạng phí', 'Ghi chú phí'];
        const rows = leads.map(l => [l.code, new Date(l.createdAt).toLocaleDateString('vi-VN'), l.partner?.displayName || '', l.product?.title || '', l.source,
            P.LEAD_STATUSES.find(s => s.id === l.status)?.label || l.status, l.contractValue || '', l.feeRate ? `${Math.round(l.feeRate * 1000) / 10}%` : '', l.fee || '', l.feeStatus, l.feeNote || '']);
        return { csv: toCsv(header, rows), count: rows.length };
    };

    return {
        pilotCounts, publicInfo, openBriefs, bespokeProduct, apply, myApplications, profileBySlug, codeInfo, trackClick, publicPartner,
        createLead, myLeads, withdrawConsent, setLeadStatus, reportView, reportByPartner, partnerMessage,
        suggestionFor, recordSuggestion, updatePartner, attachTemplate, attachProduct,
        createBrief, updateBrief, usageBonus, recordUsageBonus, statementCsv, leadsCsv, LEDGER_KIND_LABEL,
        _internals: { slugify, monthRange, vnPeriod, toCsv, applyFee },
    };
};
