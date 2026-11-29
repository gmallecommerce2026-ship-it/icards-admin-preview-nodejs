// src/config/ambassadorProgram.js
// CHƯƠNG TRÌNH ĐẠI SỨ THƯƠNG HIỆU iCards (14/11/2026) — NGUỒN SỐ LIỆU DUY NHẤT.
// Bảng cấp độ thiệp + giá, cấp đại sứ, quyền lợi, quy tắc ghi nhận đều nằm ở đây; web khách và trang admin
// đọc lại qua API (GET /api/ambassadors/program) nên không có con số nào bị gõ lặp ở nơi khác.
//
// Có BẢN SAO Y HỆT ở icards-dashboard-backend-master/src/config/ambassadorProgram.js (2 backend chạy riêng).
// Sửa file này thì chép đè sang bản kia; bài kiểm thử 5_kiem-thu/dai-su.js báo lỗi nếu 2 file khác nhau.
//
// Giá thiệp là ĐỀ XUẤT: hệ thống chưa có cổng thanh toán, giá dùng để (1) quy đổi giá trị quyền lợi của đại sứ
// ra tiền một cách nhất quán, (2) gợi ý giá khi admin xếp cấp mẫu thiệp. Khi mở thanh toán, chỉ cần sửa bảng dưới.

// 16/11/2026: ngưỡng khấu trừ thuế TNCN 5.000.000đ/lần (Nghị định 253/2026, hiệu lực 01/7/2026) và loại đơn
// "Hàng / dịch vụ đối tác" (chính sách Bán hàng cùng iCards): hoa hồng tính trên PHÍ iCards thu được, không trên giá trị đơn.
const PROGRAM_VERSION = '2026-11-16';

// 1 điểm iCards = 1.000đ giá trị sử dụng (trừ vào giá mẫu thiệp / dịch vụ). Không phải tiền, không chuyển nhượng.
const POINT_VALUE_VND = 1000;

// ---------------------------------------------------------------------------
// 1. MỤC ĐÍCH THIỆP: cùng một cấp, thiệp cưới có giá trị cao hơn thiệp sự kiện, thiệp chúc mừng thấp nhất
// ---------------------------------------------------------------------------
const CARD_PURPOSES = [
    { id: 'cuoi', label: 'Thiệp mời cưới', hint: 'Lễ cưới, ăn hỏi, dạm ngõ, báo hỷ, Save the Date' },
    { id: 'su-kien', label: 'Thiệp mời sự kiện', hint: 'Sinh nhật, đầy tháng, thôi nôi, tân gia, khai trương, hội nghị, tốt nghiệp, gala' },
    { id: 'chuc-mung', label: 'Thiệp chúc mừng, cảm ơn', hint: 'Lễ Tết, sinh nhật, 8/3, 20/10, 20/11, cảm ơn, tri ân, thiệp theo mùa' },
];

const WEDDING_RE = /cưới|hôn lễ|thành hôn|kết hôn|báo hỷ|vu quy|tân hôn|ăn hỏi|đính hôn|dạm ngõ|save the date|wedding/i;
const INVITE_RE = /mời|save the date|invitation/i;
const GREETING_RE = /chúc mừng|cảm ơn|tri ân|theo mùa|chia buồn/i;

/**
 * Mục đích của một mẫu thiệp, suy từ danh mục / nhóm / loại / tên.
 * Nhóm hoặc loại có chữ "mời" là thiệp mời (kể cả khi danh mục cha ghi lệch, vd "Thiệp chúc mừng > Thiệp mời cưới");
 * "Thiệp chúc mừng cưới" là thiệp chúc mừng, không phải thiệp mời cưới.
 */
const purposeOf = (template = {}) => {
    const cat = String(template.category || '');
    const groupType = [template.group, template.type].filter(Boolean).join(' | ');
    const all = [cat, groupType, template.title].filter(Boolean).join(' | ');
    if (INVITE_RE.test(groupType)) return WEDDING_RE.test(all) ? 'cuoi' : 'su-kien';
    if (GREETING_RE.test(cat) || GREETING_RE.test(groupType)) return 'chuc-mung';
    if (WEDDING_RE.test(all)) return 'cuoi';
    if (INVITE_RE.test(cat)) return 'su-kien';
    return 'chuc-mung';
};

// ---------------------------------------------------------------------------
// 2. CẤP ĐỘ THIỆP (6 phân khúc theo sheet "03 Phân khúc" của Thu_vien_danh_muc_thiep_iCards.xlsx)
// prices: giá niêm yết đề xuất cho 1 thiệp (1 sự kiện, không giới hạn khách), đơn vị đồng.
// Mốc tham khảo: Vesey.vn gói chuyên nghiệp 99.000đ; Canva Pro ~150.000đ/tháng; dịch vụ thiết kế riêng
// của iCards đang bán 1.500.000đ (sản phẩm "Dịch vụ thiết kế thiệp theo yêu cầu").
// ---------------------------------------------------------------------------
const CARD_TIERS = [
    {
        id: 'free', rank: 1, name: 'Free', label: 'Miễn phí',
        summary: 'Mẫu có sẵn, chỉnh sửa cơ bản',
        audience: 'Đại chúng',
        prices: { cuoi: 0, 'su-kien': 0, 'chuc-mung': 0 },
        features: ['Đủ tính năng cốt lõi: RSVP, bản đồ, mã QR, sổ lời chúc, danh sách khách', 'Tem phong bì in logo iCards'],
    },
    {
        id: 'standard', rank: 2, name: 'Standard', label: 'Phổ thông',
        summary: 'Nhiều lựa chọn, cá nhân hoá đơn giản',
        audience: 'Cá nhân, gia đình',
        prices: { cuoi: 99000, 'su-kien': 69000, 'chuc-mung': 29000 },
        features: ['Mọi tính năng của Free', 'Tem phong bì chữ lồng tên hoặc logo riêng'],
    },
    {
        id: 'premium', rank: 3, name: 'Premium', label: 'Cao cấp',
        summary: 'Thiết kế tinh tế, tuỳ chỉnh sâu hơn',
        audience: 'Người dùng yêu cầu cao',
        prices: { cuoi: 199000, 'su-kien': 129000, 'chuc-mung': 49000 },
        features: ['Mọi tính năng của Standard', 'Bố cục nhiều trang, hoạ tiết và bảng màu tinh chỉnh sâu'],
    },
    {
        id: 'luxury', rank: 4, name: 'Luxury', label: 'Sang trọng',
        summary: 'Mẫu độc đáo, nhiều chi tiết, hiệu ứng cao cấp',
        audience: 'Đám cưới, sự kiện quan trọng',
        prices: { cuoi: 349000, 'su-kien': 229000, 'chuc-mung': 89000 },
        features: ['Mọi tính năng của Premium', 'Hiệu ứng chuyển động, phong bì và lót phong bì cao cấp'],
    },
    {
        id: 'royal', rank: 5, name: 'Royal', label: 'Hoàng gia',
        summary: 'Ngôn ngữ quyền quý, chi tiết tinh xảo',
        audience: 'Khách VIP, lễ cưới, gala',
        prices: { cuoi: 599000, 'su-kien': 399000, 'chuc-mung': 149000 },
        features: ['Mọi tính năng của Luxury', 'Bộ hoạ tiết và bảng màu Hoàng gia, sáp niêm phong bì'],
    },
    {
        id: 'bespoke', rank: 6, name: 'Bespoke', label: 'Độc bản',
        summary: 'Thiết kế riêng theo yêu cầu, báo giá theo phạm vi',
        audience: 'Doanh nghiệp, cá nhân VIP',
        prices: { cuoi: 1500000, 'su-kien': 1200000, 'chuc-mung': 500000 },
        fromPrice: true, // giá khởi điểm ("từ ...")
        features: ['Thiết kế riêng 100% theo nhận diện của bạn', 'Có thể kèm file in thiệp giấy đồng bộ'],
    },
];
const CARD_TIER_IDS = CARD_TIERS.map(t => t.id);

const tierById = (id) => CARD_TIERS.find(t => t.id === id) || null;
const tierPrice = (tierId, purpose) => {
    const tier = tierById(tierId);
    if (!tier) return 0;
    return tier.prices[purpose] ?? tier.prices['chuc-mung'];
};

/**
 * Cấp của một mẫu thiệp: dùng trường `tier` admin đã xếp; chưa xếp thì suy từ giá niêm yết
 * (giá 0 = Free, còn lại lấy cấp có giá đề xuất gần nhất trong cùng mục đích).
 */
const tierOfTemplate = (template = {}) => {
    if (CARD_TIER_IDS.includes(template.tier)) return { tier: template.tier, inferred: false };
    const listed = Math.max(Number(template.originalPrice) || 0, Number(template.price) || 0);
    if (listed <= 0) return { tier: 'free', inferred: true };
    const purpose = purposeOf(template);
    let best = 'standard';
    let bestGap = Infinity;
    CARD_TIERS.filter(t => t.id !== 'free').forEach((t) => {
        const gap = Math.abs(Math.log(listed / tierPrice(t.id, purpose)));
        if (gap < bestGap) { bestGap = gap; best = t.id; }
    });
    return { tier: best, inferred: true };
};

// ---------------------------------------------------------------------------
// 3. CẤP ĐẠI SỨ
// Đạt cấp khi đủ SỐ THÀNH VIÊN HỢP LỆ hoặc đủ DOANH THU HỢP LỆ (lấy cấp cao hơn).
// commissionRate: % doanh thu hợp lệ của người được giới thiệu, trả bằng điểm.
// refereeDiscount: % giảm đơn trả phí đầu tiên cho người được giới thiệu (tối đa REFEREE_DISCOUNT_CAP).
// milestone: quà một lần khi lên cấp (cộng dồn qua các cấp). items quy ra tiền theo bảng giá thiệp.
// ---------------------------------------------------------------------------
const AMBASSADOR_LEVELS = [
    {
        id: 'moi', rank: 1, name: 'Người giới thiệu mới', minMembers: 1, minRevenue: null,
        commissionRate: 0.10, refereeDiscount: 0.10,
        milestone: { points: 0, items: [{ tier: 'standard', purpose: 'chuc-mung', qty: 1 }] },
        perks: ['Mã và link giới thiệu riêng', 'Bộ bài đăng mẫu đã điền sẵn mã của bạn'],
    },
    {
        id: 'dong', rank: 2, name: 'Đại sứ Đồng', minMembers: 10, minRevenue: 1000000,
        commissionRate: 0.10, refereeDiscount: 0.10,
        milestone: { points: 50, items: [{ tier: 'premium', purpose: 'cuoi', qty: 1 }] },
        perks: ['Giảm 10% dịch vụ thiết kế riêng cho chính bạn'],
    },
    {
        id: 'bac', rank: 3, name: 'Đại sứ Bạc', minMembers: 30, minRevenue: 3000000,
        commissionRate: 0.12, refereeDiscount: 0.10,
        milestone: { points: 100, items: [{ tier: 'luxury', purpose: 'cuoi', qty: 1 }, { tier: 'premium', purpose: 'su-kien', qty: 1 }] },
        perks: ['Giảm 15% dịch vụ thiết kế riêng', 'Hoa hồng điểm tăng lên 12%'],
    },
    {
        id: 'vang', rank: 4, name: 'Đại sứ Vàng', minMembers: 100, minRevenue: 10000000,
        commissionRate: 0.15, refereeDiscount: 0.15,
        milestone: { points: 300, items: [{ tier: 'royal', purpose: 'cuoi', qty: 1 }, { tier: 'bespoke', purpose: 'chuc-mung', qty: 1 }] },
        perks: ['Huy hiệu Đại sứ iCards', 'Ưu tiên hỗ trợ', 'Được quy đổi điểm ra tiền khi ký hợp đồng cộng tác'],
    },
    {
        id: 'kim-cuong', rank: 5, name: 'Đại sứ Kim Cương', minMembers: 300, minRevenue: 30000000,
        commissionRate: 0.18, refereeDiscount: 0.15,
        milestone: { points: 1000, items: [{ tier: 'royal', purpose: 'cuoi', qty: 2 }, { tier: 'bespoke', purpose: 'cuoi', qty: 1 }] },
        perks: ['Trang hồ sơ đại sứ trên iCards', 'Được giới thiệu trên kênh truyền thông của iCards'],
    },
    {
        id: 'chien-luoc', rank: 6, name: 'Đại sứ Chiến lược', minMembers: 1000, minRevenue: 50000000,
        commissionRate: 0.20, refereeDiscount: 0.15,
        milestone: { points: 3000, items: [{ tier: 'bespoke', purpose: 'cuoi', qty: 2 }] },
        perks: ['Hợp đồng hợp tác riêng', 'Đồng phát triển bộ sưu tập thiệp mang tên bạn'],
    },
];
const LEVEL_IDS = AMBASSADOR_LEVELS.map(l => l.id);
const levelById = (id) => AMBASSADOR_LEVELS.find(l => l.id === id) || null;

/** Cấp đạt được theo số thành viên hợp lệ và doanh thu hợp lệ; null nếu chưa có thành viên hợp lệ nào. */
const levelFor = ({ members = 0, revenue = 0 } = {}) => {
    let reached = null;
    AMBASSADOR_LEVELS.forEach((lv) => {
        const byMembers = members >= lv.minMembers;
        const byRevenue = lv.minRevenue != null && revenue >= lv.minRevenue;
        if (byMembers || byRevenue) reached = lv;
    });
    return reached;
};

/** Cấp kế tiếp + tiến độ (0..1) theo tiêu chí đang gần đạt hơn. */
const nextLevelProgress = ({ members = 0, revenue = 0, levelId = null } = {}) => {
    const current = levelById(levelId);
    const next = AMBASSADOR_LEVELS.find(l => l.rank === (current ? current.rank + 1 : 1));
    if (!next) return null;
    const pm = Math.min(1, members / next.minMembers);
    const pr = next.minRevenue ? Math.min(1, revenue / next.minRevenue) : 0;
    return {
        level: next.id, name: next.name,
        membersNeeded: Math.max(0, next.minMembers - members),
        revenueNeeded: next.minRevenue ? Math.max(0, next.minRevenue - revenue) : null,
        progress: Math.max(pm, pr),
    };
};

const itemValue = (item) => tierPrice(item.tier, item.purpose) * (item.qty || 1);
const itemLabel = (item) => {
    const tier = tierById(item.tier);
    const purpose = CARD_PURPOSES.find(p => p.id === item.purpose);
    const what = item.tier === 'bespoke' ? `thiết kế Độc bản – ${purpose?.label.toLowerCase()}` : `mẫu ${tier?.name} – ${purpose?.label.toLowerCase()}`;
    return `${item.qty > 1 ? `${item.qty} ` : '1 '}${what}`;
};
const milestoneValue = (level) => {
    if (!level) return 0;
    return level.milestone.items.reduce((s, it) => s + itemValue(it), 0) + level.milestone.points * POINT_VALUE_VND;
};

// ---------------------------------------------------------------------------
// 4. QUY TẮC GHI NHẬN (xem bài Thể lệ để đọc bằng lời)
// ---------------------------------------------------------------------------
const RULES = {
    linkMemoryDays: 30,        // mã trong link được trình duyệt nhớ 30 ngày; link bấm gần nhất trước khi đăng ký được tính
    claimWindowDays: 7,        // chỉ tài khoản tạo chưa quá 7 ngày mới gắn được mã giới thiệu (mỗi tài khoản 1 lần, không đổi)
    holdDays: 7,               // chờ 7 ngày sau đăng ký mới xét "thành viên hợp lệ" (để lọc tài khoản ảo)
    qualifyMinGuests: 5,       // hợp lệ khi có ít nhất 1 thiệp với >= 5 khách mời ...
    qualifyMinResponses: 1,    // ... hoặc nhận >= 1 phản hồi thật (RSVP hoặc lời chúc)
    dailyQualifiedCap: 30,     // tối đa 30 thành viên hợp lệ / ngày / đại sứ; vượt thì chờ admin xem xét
    memberPoints: 10,          // mỗi thành viên hợp lệ: +10 điểm (= 10.000đ)
    pointsExpireMonths: 12,    // điểm có hạn 12 tháng kể từ ngày cộng
    attributionMonths: 12,     // doanh thu của người được giới thiệu tính cho đại sứ trong 12 tháng đầu
    refereeDiscountCap: 100000, // giảm tối đa 100.000đ cho đơn trả phí đầu tiên của người được giới thiệu
    refereeWelcome: { tier: 'standard', purpose: 'chuc-mung', qty: 1 }, // quà chào mừng người được giới thiệu
    maxPointsShareOnService: 0.5, // điểm trừ tối đa 50% giá dịch vụ thiết kế riêng (mẫu thiệp: tối đa 100%)
    cashOutMinLevel: 'vang',   // quy đổi điểm ra tiền: từ cấp Vàng, có hợp đồng cộng tác
    cashOutMinPoints: 500,
    // Khoản chi từ 5.000.000đ/lần cho cá nhân (không có hợp đồng lao động): khấu trừ 10% thuế TNCN
    // (Nghị định 253/2026, hiệu lực 01/7/2026; trước đó là 2.000.000đ). Cần kế toán xác nhận trước khi chi trả.
    pitWithholdFromVnd: 5000000,
    changeNoticeDays: 15,      // thay đổi thể lệ báo trước 15 ngày, quyền lợi đã ghi nhận được giữ nguyên
};

// ---------------------------------------------------------------------------
// 4b. LOẠI ĐƠN KHI GHI NHẬN HOA HỒNG (16/11/2026, chính sách "Bán hàng cùng iCards")
// iCards bán thiệp số trực tiếp, còn quà / in / trang trí / dịch vụ sự kiện của đối tác thì iCards chỉ giới thiệu:
// khách trả tiền cho đối tác, iCards thu phí khi đơn thành công. Tính hoa hồng trên giá trị đơn của đối tác thì
// có lúc vượt cả phí iCards thu (vd đơn trang trí 30 triệu, phí 5% = 1,5 triệu, hoa hồng 15% đơn = 4,5 triệu),
// nên với đơn đối tác cả hoa hồng lẫn "doanh thu hợp lệ" (để xét cấp) đều tính trên PHÍ iCards thu được.
// ---------------------------------------------------------------------------
const ORDER_KINDS = [
    {
        id: 'icards', label: 'Thiệp / thiết kế iCards',
        hint: 'Mẫu thiệp trả phí, thiết kế riêng (kể cả mẫu của designer): tính trên số tiền khách đã trả.',
    },
    {
        id: 'doi-tac', label: 'Hàng / dịch vụ đối tác',
        hint: 'Quà, in ấn, trang trí, dịch vụ sự kiện do đối tác bán: tính trên phí iCards thu được từ đơn đó.',
    },
];
const ORDER_KIND_IDS = ORDER_KINDS.map(k => k.id);

/**
 * Số tiền dùng để tính hoa hồng và doanh thu hợp lệ của một đơn.
 * kind 'icards': số tiền khách trả. kind 'doi-tac': phí iCards thu (bắt buộc, 0 < phí <= giá trị đơn).
 * Trả { ok, base, reason }.
 */
const commissionBase = ({ kind = 'icards', amount, fee } = {}) => {
    const value = Math.round(Number(amount) || 0);
    if (!ORDER_KIND_IDS.includes(kind)) return { ok: false, reason: 'Loại đơn không hợp lệ.' };
    if (value <= 0) return { ok: false, reason: 'Số tiền đơn phải lớn hơn 0.' };
    if (kind === 'icards') return { ok: true, base: value };
    const f = Math.round(Number(fee) || 0);
    if (f <= 0) {
        return { ok: false, reason: 'Đơn của đối tác cần nhập phí iCards thu được. Đơn miễn phí (phí 0đ) không tính hoa hồng và không tính lên cấp.' };
    }
    if (f > value) return { ok: false, reason: 'Phí iCards thu không thể lớn hơn giá trị đơn.' };
    return { ok: true, base: f };
};

const commissionPoints = (amount, levelId, rateOverride) => {
    const level = levelById(levelId) || AMBASSADOR_LEVELS[0];
    const rate = rateOverride != null ? rateOverride : level.commissionRate;
    return Math.floor((Math.max(0, Number(amount) || 0) * rate) / POINT_VALUE_VND);
};

// ---------------------------------------------------------------------------
// 5. NHÓM ĐẠI SỨ (form đăng ký)
// ---------------------------------------------------------------------------
const APPLICANT_TYPES = [
    { id: 'ca-nhan', label: 'Cá nhân giới thiệu bạn bè, người thân' },
    { id: 'koc', label: 'KOC / người sáng tạo nội dung' },
    { id: 'cong-dong', label: 'Admin cộng đồng, hội nhóm' },
    { id: 'su-kien', label: 'Wedding / event planner, studio, nhà hàng tiệc' },
    { id: 'designer', label: 'Designer, freelancer sáng tạo' },
    { id: 'cua-hang', label: 'Chủ shop quà tặng, hoa, vật phẩm sự kiện' },
    { id: 'doanh-nghiep', label: 'Doanh nghiệp, tổ chức, trường học' },
    { id: 'khac', label: 'Khác' },
];
const APPLICANT_TYPE_IDS = APPLICANT_TYPES.map(t => t.id);

/** Dữ liệu công khai cho web khách (bảng cấp độ, bảng giá, quy tắc): GET /api/ambassadors/program */
const publicProgram = () => ({
    version: PROGRAM_VERSION,
    pointValue: POINT_VALUE_VND,
    purposes: CARD_PURPOSES,
    tiers: CARD_TIERS,
    levels: AMBASSADOR_LEVELS.map(l => ({
        ...l,
        milestoneItems: l.milestone.items.map(it => ({ ...it, label: itemLabel(it), value: itemValue(it) })),
        milestoneValue: milestoneValue(l),
    })),
    rules: { ...RULES, refereeWelcomeLabel: itemLabel(RULES.refereeWelcome), refereeWelcomeValue: itemValue(RULES.refereeWelcome) },
    applicantTypes: APPLICANT_TYPES,
    orderKinds: ORDER_KINDS,
});

module.exports = {
    PROGRAM_VERSION, POINT_VALUE_VND,
    CARD_PURPOSES, CARD_TIERS, CARD_TIER_IDS, AMBASSADOR_LEVELS, LEVEL_IDS, RULES, APPLICANT_TYPES, APPLICANT_TYPE_IDS,
    ORDER_KINDS, ORDER_KIND_IDS,
    purposeOf, tierById, tierPrice, tierOfTemplate,
    levelById, levelFor, nextLevelProgress, itemValue, itemLabel, milestoneValue, commissionBase, commissionPoints,
    publicProgram,
};
