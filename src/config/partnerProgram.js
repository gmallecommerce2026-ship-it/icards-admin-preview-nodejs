// src/config/partnerProgram.js
// CHƯƠNG TRÌNH "BÁN HÀNG CÙNG iCards" + "CHƯƠNG TRÌNH DESIGNER iCards" (giai đoạn 0, 16/11/2026) — NGUỒN SỐ LIỆU DUY NHẤT.
// Số liệu lấy từ 2 bản chính sách đã thống nhất:
//   ICARDS/ban-hang-cung-icards/CHINH_SACH_BAN_HANG_CUNG_ICARDS.md (mục 3–9)
//   ICARDS/cong-tac-vien-thiet-ke/PHAN_TICH_VA_CHINH_SACH_CTV_THIET_KE.md (Phần B, nguồn chính cho điều khoản designer)
// Mọi con số là ĐỀ XUẤT chờ chủ iCards duyệt; chỗ ghi [LS] cần luật sư / kế toán xác nhận trước khi công bố.
//
// Giai đoạn 0 (GĐ0): iCards TỰ BÁN hàng số (mẫu thiệp, thiết kế riêng; designer cấp phép cho iCards) và CHỈ GIỚI THIỆU
// quà / in / trang trí / dịch vụ: khách bấm "Nhận báo giá", đối tác tự báo giá, ký và thu tiền, iCards thu phí khi đơn
// thành công. Đối tác KHÔNG có tài khoản người bán (Luật TMĐT 122/2025: cho người khác tự đăng bán = sàn, phải đăng ký).
//
// Có BẢN SAO Y HỆT ở icards-dashboard-backend-master/src/config/partnerProgram.js (2 backend chạy riêng).
// Sửa file này thì chép đè sang bản kia; bài kiểm thử 5_kiem-thu/ban-hang.js báo lỗi nếu 2 file khác nhau.
const { tierPrice, CARD_PURPOSES } = require('./ambassadorProgram');

const PROGRAM_VERSION = '2026-11-16';
const DAY = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// 1. NHÓM ĐỐI TÁC VÀ TRẠNG THÁI HỒ SƠ
// flow: 'designer' (bán hàng số qua iCards) | 'gioi-thieu' (iCards chỉ giới thiệu khách, thu phí khi chốt) | 'mua-hang' (đối tác là người mua)
// open: false = nhận vào danh sách chờ (dịch vụ sự kiện mở Q3/2027, trang trí mở Q2/2027)
// ---------------------------------------------------------------------------
const PARTNER_KINDS = [
    {
        id: 'designer', label: 'Designer thiệp', flow: 'designer', open: true, codePrefix: 'TG',
        short: 'Bán mẫu thiệp, nhận brief đặt hàng, làm thiết kế riêng.',
        docs: ['CCCD (cũng là mã số thuế cá nhân)', 'Tài khoản ngân hàng chính chủ', 'Portfolio từ 10 sản phẩm', 'Cam kết bản quyền'],
    },
    {
        id: 'qua-tang', label: 'Quà tặng, quà cảm ơn khách', flow: 'gioi-thieu', open: true, codePrefix: 'DT', feeTable: 'hang',
        short: 'Hộp quà cảm ơn khách cưới, quà doanh nghiệp, quà sự kiện.',
        docs: ['Giấy đăng ký kinh doanh, mã số thuế', 'Ít nhất 5 sản phẩm có ảnh tự chụp', 'Đã bán ở kênh khác từ 6 tháng hoặc có từ 50 đánh giá'],
    },
    {
        id: 'in-an', label: 'In thiệp giấy, in ấn', flow: 'gioi-thieu', open: true, codePrefix: 'DT', feeTable: 'hang',
        short: 'In thiệp giấy đồng bộ với thiệp online, thẻ tên, standee.',
        docs: ['Giấy đăng ký kinh doanh, mã số thuế', 'Gửi 3 bản in mẫu', 'Bảng giá theo số lượng'],
    },
    {
        id: 'trang-tri', label: 'Trang trí sinh nhật, thôi nôi', flow: 'gioi-thieu', open: false, opensAt: 'Q2/2027', codePrefix: 'DT', feeTable: 'hang',
        short: 'Bóng bay, backdrop, bàn tiệc. Mở cùng chiến dịch 1/6/2027.',
        docs: ['Giấy đăng ký kinh doanh, mã số thuế', 'Ảnh từ ít nhất 3 sự kiện đã làm'],
    },
    {
        id: 'dich-vu', label: 'Dịch vụ cưới, sự kiện', flow: 'gioi-thieu', open: false, opensAt: 'Q3/2027', codePrefix: 'DT', feeTable: 'dich-vu',
        short: 'Chụp ảnh, trang trí, âm thanh ánh sáng, MC. Đang nhận vào danh sách chờ.',
        docs: ['Giấy đăng ký kinh doanh (cá nhân: CCCD + mã số thuế)', 'Ít nhất 5 sự kiện trong 12 tháng', 'Có nhân sự dự phòng'],
    },
    {
        id: 'doanh-nghiep', label: 'Doanh nghiệp, agency mua thiệp', flow: 'mua-hang', open: true, codePrefix: 'DN',
        short: 'Planner, agency mua thiệp trả phí cho khách của mình với chiết khấu theo quý.',
        docs: ['Giấy đăng ký kinh doanh, mã số thuế', '3 dự án đã làm'],
    },
];
const PARTNER_KIND_IDS = PARTNER_KINDS.map(k => k.id);
const kindById = (id) => PARTNER_KINDS.find(k => k.id === id) || null;

const PARTNER_STATUSES = [
    { id: 'moi', label: 'Mới gửi' },
    { id: 'cho-bo-sung', label: 'Cần bổ sung' },       // 60–69 điểm: bổ sung trong 14 ngày
    { id: 'bai-thu', label: 'Đang làm bài thử' },      // designer: dựng 1 trang bìa trong 72 giờ
    { id: 'danh-sach-cho', label: 'Danh sách chờ' },   // nhóm chưa mở hoặc đã đủ suất thí điểm
    { id: 'da-duyet', label: 'Đang hợp tác' },
    { id: 'tu-choi', label: 'Chưa phù hợp' },
    { id: 'tam-dung', label: 'Tạm dừng' },
    { id: 'cham-dut', label: 'Đã chấm dứt' },
];
const PARTNER_STATUS_IDS = PARTNER_STATUSES.map(s => s.id);
const LEGAL_TYPES = [
    { id: 'ca-nhan', label: 'Cá nhân' },
    { id: 'ho-kinh-doanh', label: 'Hộ kinh doanh' },
    { id: 'doanh-nghiep', label: 'Doanh nghiệp' },
];

// ---------------------------------------------------------------------------
// 2. GIỚI HẠN THÍ ĐIỂM 6 THÁNG VÀ ĐỐI TÁC SÁNG LẬP
// ---------------------------------------------------------------------------
const PILOT = {
    months: 6,
    maxPerKind: 5,          // tối đa 5 đối tác mỗi nhóm giới thiệu
    maxTotal: 20,           // tổng đối tác giới thiệu
    maxDesigners: 15,       // designer làm hàng số, không giới hạn thành phố
    city: '',               // thành phố thí điểm: chờ chủ iCards chọn (Hà Nội hay TP.HCM)
};
const FOUNDING = {
    deadline: '2027-03-31',
    // 30 suất: 15 designer, 5 nhà cung cấp quà / in (Q1/2027), 5 trang trí (Q2), 5 dịch vụ (Q3)
    slotGroups: [
        { id: 'designer', label: 'Designer', kinds: ['designer'], slots: 15 },
        { id: 'qua-in', label: 'Quà tặng, in ấn', kinds: ['qua-tang', 'in-an'], slots: 5 },
        { id: 'trang-tri', label: 'Trang trí', kinds: ['trang-tri'], slots: 5 },
        { id: 'dich-vu', label: 'Dịch vụ sự kiện', kinds: ['dich-vu'], slots: 5 },
    ],
    total: 30,
    designerBonusPct: 10,        // +10 điểm % tỷ lệ chia trong 12 tháng
    designerBonusMonths: 12,
    supplierFeeSteps: [          // phí khi đơn thành công của nhà cung cấp hàng sáng lập theo tháng kể từ ngày duyệt
        { untilMonth: 6, rate: 0 },
        { untilMonth: 12, rate: 0.05 },
    ],
    serviceFreeMonths: 6,        // dịch vụ: miễn phí 6 tháng, sau đó theo bảng
};

// ---------------------------------------------------------------------------
// 3. PHÍ KHI ĐƠN THÀNH CÔNG (luồng giới thiệu). Giá trị hợp đồng là giá TRƯỚC VAT.
// ---------------------------------------------------------------------------
const FEES = {
    hang: { rate: 0.10, minFee: 30000, enterpriseFrom: 20000000, enterpriseRate: 0.07 },
    'dich-vu': {
        brackets: [
            { upTo: 10000000, rate: 0.08, minFee: 200000 },
            { upTo: 50000000, rate: 0.05 },
            { upTo: null, rate: 0.03, maxFee: 5000000 },
        ],
    },
    printDesignerSharePct: 30,   // in thiệp giấy từ mẫu của designer: designer nhận 30% phần phí iCards thu
    leadProtectMonths: 12,       // khách iCards giới thiệu ký trong 12 tháng vẫn tính phí
};

const monthsBetween = (from, to) => {
    const a = new Date(from); const b = new Date(to);
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
    return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) - (b.getDate() < a.getDate() ? 1 : 0);
};

/**
 * Phí iCards thu khi một yêu cầu báo giá chốt thành hợp đồng.
 * { kind, contractValue, founding, foundingFrom, ownLink, at } -> { rate, fee, note }
 * ownLink: khách đến từ link riêng của chính đối tác -> miễn phí đơn đó (chính sách mục 6, ý 5).
 */
const leadFee = ({ kind, contractValue, founding = false, foundingFrom = null, ownLink = false, at = new Date() } = {}) => {
    const value = Math.max(0, Math.round(Number(contractValue) || 0));
    const k = kindById(kind);
    if (!k || k.flow !== 'gioi-thieu') return { rate: 0, fee: 0, note: 'Nhóm này không thu phí giới thiệu.' };
    if (value <= 0) return { rate: 0, fee: 0, note: 'Chưa có giá trị hợp đồng.' };
    if (ownLink) return { rate: 0, fee: 0, note: 'Khách đến từ link riêng của đối tác: miễn phí đơn này.' };
    const months = founding && foundingFrom ? monthsBetween(foundingFrom, at) : null;
    if (k.feeTable === 'dich-vu') {
        if (months != null && months < FOUNDING.serviceFreeMonths) return { rate: 0, fee: 0, note: `Đối tác sáng lập: miễn phí ${FOUNDING.serviceFreeMonths} tháng đầu.` };
        const b = FEES['dich-vu'].brackets.find(x => x.upTo == null || value < x.upTo);
        let fee = Math.round(value * b.rate);
        if (b.minFee) fee = Math.max(fee, b.minFee);
        if (b.maxFee) fee = Math.min(fee, b.maxFee);
        return { rate: b.rate, fee: Math.min(fee, value), note: '' };
    }
    const t = FEES.hang;
    let rate = value >= t.enterpriseFrom ? t.enterpriseRate : t.rate;
    let note = value >= t.enterpriseFrom ? 'Đơn doanh nghiệp từ 20 triệu: 7%.' : '';
    if (months != null) {
        const step = FOUNDING.supplierFeeSteps.find(s => months < s.untilMonth);
        if (step && step.rate < rate) { rate = step.rate; note = `Đối tác sáng lập: phí ${Math.round(rate * 100)}% (tháng thứ ${months + 1}).`; }
    }
    if (rate === 0) return { rate: 0, fee: 0, note };
    const fee = Math.min(value, Math.max(Math.round(value * rate), t.minFee));
    return { rate, fee, note };
};

// ---------------------------------------------------------------------------
// 4. YÊU CẦU BÁO GIÁ (lead) VÀ DỮ LIỆU CÁ NHÂN (Luật 91/2025, Nghị định 356/2025)
// ---------------------------------------------------------------------------
const LEAD_RULES = {
    ackHours: 4,                // đối tác xác nhận đã nhận
    quoteHours: 24,             // gửi báo giá; quá hạn thì chuyển đối tác khác
    maxPartnersPerRequest: 3,
    deleteAfterDaysIfNotSigned: 90,
    withdrawReplyDays: 2,       // khách rút đồng ý: phản hồi trong 2 ngày làm việc, thực hiện trong 15 ngày
    withdrawDoneDays: 15,
    fieldsShared: ['Họ tên', 'Số điện thoại', 'Ngày tổ chức', 'Quận / huyện', 'Số lượng'],
    neverShared: 'Danh sách khách mời, phản hồi RSVP của từng người và lời chúc không bao giờ được chuyển cho đối tác. Địa chỉ tiệc chính xác chỉ gửi sau khi bạn đã đặt.',
};
const LEAD_STATUSES = [
    { id: 'moi', label: 'Mới nhận' },
    { id: 'da-gui', label: 'Đã chuyển đối tác' },
    { id: 'da-bao-gia', label: 'Đối tác đã báo giá' },
    { id: 'chot', label: 'Đã chốt' },
    { id: 'khong-chot', label: 'Không chốt' },
    { id: 'huy', label: 'Đã huỷ' },
    { id: 'rut-dong-y', label: 'Khách rút đồng ý' },
];
const LEAD_STATUS_IDS = LEAD_STATUSES.map(s => s.id);
const consentText = (partnerName) => `Tôi đồng ý để iCards chuyển ${LEAD_RULES.fieldsShared.join(', ').toLowerCase()} của tôi cho ${partnerName} `
    + `để nhận báo giá. ${partnerName} chỉ dùng thông tin này để báo giá và phải xoá sau ${LEAD_RULES.deleteAfterDaysIfNotSigned} ngày nếu tôi không đặt. `
    + 'Tôi có thể rút lại đồng ý bất cứ lúc nào ở trang "Đơn hàng & báo giá".';

// ---------------------------------------------------------------------------
// 5. DESIGNER: CẤP, TỶ LỆ CHIA, PHÍ MẪU FREE, ĐẶT HÀNG, THIẾT KẾ RIÊNG
// DTT (doanh thu thuần) = tiền khách thực trả − VAT − phí cổng thanh toán − tiền đã hoàn.
// Khách trả bằng điểm: iCards vẫn chia cho designer như tiền mặt.
// ---------------------------------------------------------------------------
const VAT = { digital: 0.10, goods: 0.08 }; // [LS] kế toán xác nhận
const DESIGNER_LEVELS = [
    {
        id: 'moi', rank: 1, name: 'Mới', share: { 'khong-doc-quyen': 0.40, 'doc-quyen': 0.50 }, bespoke: 0.60, reviewDays: 5,
        briefTiers: ['standard', 'premium'], bespokePurposes: ['su-kien', 'chuc-mung'], monthlyUploadCap: 10,
        requires: 'Hồ sơ được duyệt và bài thử đạt.',
    },
    {
        id: 'doi-tac', rank: 2, name: 'Đối tác', share: { 'khong-doc-quyen': 0.45, 'doc-quyen': 0.55 }, bespoke: 0.65, reviewDays: 3,
        briefTiers: ['standard', 'premium', 'luxury'], bespokePurposes: ['cuoi', 'su-kien', 'chuc-mung'], monthlyUploadCap: null,
        requires: '≥ 10 mẫu, điểm duyệt TB ≥ 80, đúng hạn ≥ 90%, và ≥ 30 lượt bán hoặc DTT ≥ 5 triệu hoặc ≥ 300 thiệp hợp lệ trong 6 tháng.',
    },
    {
        id: 'ngoi-sao', rank: 3, name: 'Ngôi sao', share: { 'khong-doc-quyen': 0.50, 'doc-quyen': 0.60 }, bespoke: 0.70, reviewDays: 2,
        briefTiers: ['standard', 'premium', 'luxury', 'royal'], bespokePurposes: ['cuoi', 'su-kien', 'chuc-mung'], monthlyUploadCap: null, advancePct: 50,
        requires: '≥ 25 mẫu, điểm duyệt TB ≥ 85, đúng hạn ≥ 95%, và ≥ 150 lượt bán hoặc DTT ≥ 30 triệu hoặc ≥ 2.000 thiệp hợp lệ trong 12 tháng.',
    },
];
const DESIGNER_LEVEL_IDS = DESIGNER_LEVELS.map(l => l.id);
const designerLevelById = (id) => DESIGNER_LEVELS.find(l => l.id === id) || DESIGNER_LEVELS[0];

const SUPPLIER_LEVELS = [
    { id: 'thu-nghiem', name: 'Đối tác mới', note: 'Thử việc tối thiểu 60 ngày và 5 đơn; tối đa 3 đơn cùng lúc, hợp đồng ≤ 15 triệu.' },
    { id: 'chinh-thuc', name: 'Chính thức', note: 'Qua thử việc, ≥ 4,5 sao, ≤ 2 điểm lỗi. Vào combo và gợi ý theo dịp.' },
    { id: 'uu-tien', name: 'Ưu tiên', note: '≥ 6 tháng Chính thức, ≥ 15 đơn / 180 ngày, ≥ 4,8 sao.' },
];
const SUPPLIER_LEVEL_IDS = SUPPLIER_LEVELS.map(l => l.id);

// licenseType của mẫu thiệp: '' = mẫu do iCards tự làm (không chia doanh thu)
const LICENSE_TYPES = [
    { id: 'khong-doc-quyen', label: 'Ký gửi, không độc quyền', note: 'iCards được dùng tối thiểu 12 tháng, tự gia hạn; designer bán nơi khác được (trừ file dựng trên trình thiết kế iCards).' },
    { id: 'doc-quyen', label: 'Ký gửi, độc quyền 24 tháng', note: 'Hết hạn chuyển thành không độc quyền. Không bán nơi khác, kể cả bản gần giống.' },
    { id: 'dat-hang-lai', label: 'Đặt hàng kiểu lai', note: 'Trả trước + % DTT trong 24 tháng; iCards được cấp phép độc quyền.' },
    { id: 'mua-dut', label: 'Mua đứt', note: 'iCards nhận quyền tài sản vĩnh viễn (lập văn bản theo Luật SHTT Điều 45–46). Không chia doanh thu.' },
];
const LICENSE_IDS = LICENSE_TYPES.map(l => l.id);

const DESIGNER_RULES = {
    ownLinkBonusPct: 10, ownLinkCapPct: 70,       // khách đến từ link riêng của designer
    foundingCapPct: 60, foundingBespokeCapPct: 80,
    selfBroughtBespoke: 0.80,                     // designer tự mang khách thiết kế riêng
    holdDays: 14,                                 // chỉ tính giao dịch đã qua 14 ngày không hoàn tiền
    payoutDay: 15, statementDay: 5, disputeUntilDay: 10,
    minPayout: 200000, forcePayoutMonths: 6,
    freeTemplateFee: 200000, freeTemplatesPerMonth: 5,
    usageBonusPerCard: 1000, usageBonusCapPerTemplate: 200000, usageBonusFundPerMonth: 3000000,
    freeShareMaxPct: 20,                          // mẫu Free không quá 20% kho mẫu của một designer
    testHours: 72,
    pitWithholdFromVnd: 5000000,                  // thù lao thiết kế cho cá nhân: khấu trừ 10% TNCN từ 5 triệu/lần [LS]
    royaltyTaxPct: 5,                             // chia doanh thu mẫu có thể là "thu nhập từ bản quyền" 5% [LS]
};

/**
 * Tỷ lệ chia doanh thu một lượt bán mẫu ký gửi.
 * { level, licenseType, ownLink, foundingActive, override } -> số thập phân (vd 0.5)
 */
const designerShareRate = ({ level = 'moi', licenseType = 'khong-doc-quyen', ownLink = false, foundingActive = false, override = null } = {}) => {
    if (licenseType === 'mua-dut' || !licenseType) return 0;
    if (override != null && Number.isFinite(Number(override))) return Math.max(0, Math.min(0.8, Number(override)));
    const lv = designerLevelById(level);
    if (licenseType === 'dat-hang-lai') return 0; // phần % của kiểu lai lấy theo brief (revenueSharePct), xem briefFee
    let pctNum = Math.round((lv.share[licenseType] ?? lv.share['khong-doc-quyen']) * 100);
    if (foundingActive) pctNum = Math.min(DESIGNER_RULES.foundingCapPct, pctNum + FOUNDING.designerBonusPct);
    if (ownLink) pctNum = Math.min(DESIGNER_RULES.ownLinkCapPct, pctNum + DESIGNER_RULES.ownLinkBonusPct);
    return pctNum / 100;
};

/** DTT của một lượt bán hàng số (gồm cả phần trả bằng điểm). gatewayFee: phí cổng thanh toán (chuyển khoản thủ công = 0). */
const netRevenue = (gross, { vat = VAT.digital, gatewayFee = 0 } = {}) => Math.max(0, Math.round((Number(gross) || 0) / (1 + vat) - (Number(gatewayFee) || 0)));

// Đặt hàng mẫu (hình thức B): giá cho thiệp cưới; sự kiện ×0,7; chúc mừng ×0,4
const BRIEF_FEES = {
    standard: { buyout: 600000, upfront: 300000, sharePct: 20, days: 5 },
    premium: { buyout: 1200000, upfront: 600000, sharePct: 20, days: 7 },
    luxury: { buyout: 2200000, upfront: 1100000, sharePct: 25, days: 10 },
    royal: { buyout: 3800000, upfront: 1800000, sharePct: 25, days: 14 },
};
const PURPOSE_MULTIPLIER = { cuoi: 1, 'su-kien': 0.7, 'chuc-mung': 0.4 };
const BRIEF_RULES = {
    sketchPct: 30,                 // trả 30% khi duyệt phác thảo, 70% khi nghiệm thu
    extraPalettePct: 15, maxExtraPalettes: 3,
    rushPct: 30,
    lateDeductPct: 10, lateDeductAfterDays: 2, cancelAfterLateDays: 5,
    budgetPerQuarter: 15000000,
    revisions: 2,
};
const BRIEF_FORMS = [
    { id: 'lai', label: 'Kiểu lai (trả trước + % DTT 24 tháng)' },
    { id: 'mua-dut', label: 'Mua đứt' },
];
const BRIEF_STATUSES = [
    { id: 'nhap', label: 'Nháp' },
    { id: 'mo', label: 'Đang mở nhận' },
    { id: 'da-giao', label: 'Đã giao designer' },
    { id: 'phac-thao', label: 'Đã duyệt phác thảo' },
    { id: 'cho-duyet', label: 'Chờ duyệt bản hoàn chỉnh' },
    { id: 'nghiem-thu', label: 'Đã nghiệm thu' },
    { id: 'huy', label: 'Đã huỷ' },
];
const BRIEF_STATUS_IDS = BRIEF_STATUSES.map(s => s.id);

const roundK = (n) => Math.round(n / 1000) * 1000;
/** Phí một brief đặt hàng. -> { total, upfront, sharePct, days, sketchPay, finalPay } */
const briefFee = ({ tier = 'standard', purpose = 'cuoi', form = 'lai', extraPalettes = 0, rush = false } = {}) => {
    const base = BRIEF_FEES[tier] || BRIEF_FEES.standard;
    const mult = PURPOSE_MULTIPLIER[purpose] ?? 1;
    const extras = 1 + (Math.min(BRIEF_RULES.maxExtraPalettes, Math.max(0, Number(extraPalettes) || 0)) * BRIEF_RULES.extraPalettePct) / 100
        + (rush ? BRIEF_RULES.rushPct / 100 : 0);
    const total = roundK((form === 'mua-dut' ? base.buyout : base.upfront) * mult * extras);
    const sketchPay = roundK((total * BRIEF_RULES.sketchPct) / 100);
    return {
        total, sketchPay, finalPay: total - sketchPay,
        sharePct: form === 'mua-dut' ? 0 : base.sharePct,
        days: rush ? Math.ceil(base.days / 2) : base.days,
    };
};

/** Cộng n ngày làm việc (bỏ thứ Bảy, Chủ nhật; chưa tính ngày lễ). */
const addWorkingDays = (from, n) => {
    const d = new Date(from);
    let left = Math.max(0, Math.round(n));
    while (left > 0) {
        d.setDate(d.getDate() + 1);
        if (d.getDay() !== 0 && d.getDay() !== 6) left -= 1;
    }
    return d;
};
const workingDaysLate = (due, done = new Date()) => {
    if (!due) return 0;
    const a = new Date(due); const b = new Date(done);
    if (b <= a) return 0;
    let n = 0;
    const d = new Date(a);
    while (d < b) {
        d.setDate(d.getDate() + 1);
        if (d <= b && d.getDay() !== 0 && d.getDay() !== 6) n += 1;
    }
    return n;
};

// Phiếu chấm mẫu 100 điểm (CTV mục 5.9 B) và chấm hồ sơ đối tác 100 điểm (Bán hàng mục 8.1)
const TEMPLATE_SCORECARD = [
    { id: 'tham-my', label: 'Thẩm mỹ, bố cục, phối màu', max: 25 },
    { id: 'ca-nhan-hoa', label: 'Khả năng cá nhân hoá', max: 20 },
    { id: 'dien-thoai', label: 'Hiển thị trên điện thoại, dễ đọc', max: 15 },
    { id: 'ky-thuat', label: 'Kỹ thuật file', max: 15 },
    { id: 'van-hoa', label: 'Phù hợp văn hoá, thị hiếu người Việt', max: 15 },
    { id: 'dung-brief', label: 'Đúng brief, đúng phân khúc', max: 10 },
];
const templatePassMark = (tier) => (['luxury', 'royal'].includes(tier) ? 80 : 70);
const TEMPLATE_MUSTS = [
    'Tiếng Việt có dấu đúng, kể cả chữ hoa có dấu (Ặ, Ừ, Ỡ).',
    'Chỉ dùng font trong Thư viện font iCards, tối đa 3 font; 11 font không có dấu chỉ dùng cho monogram, chữ số, chữ Latin.',
    'Không dùng hình vòm (khung, mặt nạ ảnh hay viền có đỉnh cong): dùng hình tròn, oval, chữ nhật bo góc hoặc vòng nguyệt quế.',
    'Đúng khổ chuẩn iCards đã chốt.',
    'Đủ khối: tên, ngày giờ (thiệp cưới có ngày âm lịch, Nhà trai / Nhà gái), địa điểm, RSVP, bản đồ.',
    'Đọc rõ trên màn hình rộng 360px, độ tương phản chữ ít nhất 4,5:1.',
    'Tên dài 22 ký tự và địa chỉ 2 dòng không làm vỡ bố cục.',
    'Có Bảng kê tài nguyên (nguồn, giấy phép) và không trùng mẫu đang có.',
];
const APPLICATION_SCORECARD = [
    { id: 'chat-luong', label: 'Chất lượng, hợp gu iCards, không dùng hình vòm', max: 30 },
    { id: 'uy-tin', label: 'Uy tín', max: 20 },
    { id: 'gia', label: 'Giá minh bạch', max: 15 },
    { id: 'van-hanh', label: 'Năng lực vận hành, có phương án dự phòng', max: 15 },
    { id: 'nhom-thieu', label: 'Thuộc nhóm iCards đang thiếu', max: 10 },
    { id: 'phan-hoi', label: 'Phản hồi nhanh', max: 10 },
];
/** Kết quả chấm hồ sơ: 'dat' (≥ 70; dịch vụ cưới ≥ 75 và chất lượng ≥ 20) | 'bo-sung' (60–69) | 'chua-dat' */
const applicationVerdict = (kind, scores = {}) => {
    const total = APPLICATION_SCORECARD.reduce((s, c) => s + Math.max(0, Math.min(c.max, Number(scores[c.id]) || 0)), 0);
    const need = kind === 'dich-vu' ? 75 : 70;
    if (total >= need && (kind !== 'dich-vu' || (Number(scores['chat-luong']) || 0) >= 20)) return { total, verdict: 'dat' };
    if (total >= 60) return { total, verdict: 'bo-sung' };
    return { total, verdict: 'chua-dat' };
};

// Điểm lỗi đối tác (hết hạn sau 90 ngày): 3 cảnh cáo, 6 khoá 30 ngày, 9 chấm dứt
const FAULTS = {
    expireDays: 90,
    kinds: [
        { id: 'tre-han', label: 'Trễ hạn', points: 1 },
        { id: 'huy-don', label: 'Huỷ đơn / khiếu nại hợp lệ', points: 2 },
        { id: 'huy-su-kien', label: 'Huỷ sự kiện', points: 4 },
        { id: 'nghiem-trong', label: 'Không đến, hàng giả, gian lận đánh giá, giấu đơn', points: 9 },
    ],
    warnAt: 3, lockAt: 6, endAt: 9,
};
const activeFaultPoints = (faults = [], now = Date.now()) => faults
    .filter(f => now - new Date(f.at).getTime() < FAULTS.expireDays * DAY)
    .reduce((s, f) => s + (Number(f.points) || 0), 0);

// ---------------------------------------------------------------------------
// 6. GỢI Ý THEO HÀNH TRÌNH (chỉ cho chính chủ tiệc; không quảng cáo trên trang thiệp khách mời xem)
// ---------------------------------------------------------------------------
const SUGGESTIONS = {
    'qua-cam-on': {
        label: 'Quà cảm ơn khách',
        partnerKinds: ['qua-tang'],
        minConfirmed: 30, minDaysBefore: 10, factor: 1.1,
    },
    maxShowsPerCategory: 2,
    quietBeforeDays: 1, quietAfterDays: 1,    // từ hôm trước đến hôm sau sự kiện không bán gì
    offSwitchFromTier: 'luxury',              // thiệp từ cấp Luxury có nút tắt mọi gợi ý
};
const suggestQty = (confirmed) => Math.ceil((Number(confirmed) || 0) * SUGGESTIONS['qua-cam-on'].factor);

// ---------------------------------------------------------------------------
// 7. LỊCH CHIẾN DỊCH VÀ BRIEF THEO MÙA (CTV mục 7, Bán hàng mục 9.3)
// ---------------------------------------------------------------------------
const CAMPAIGNS = [
    { id: 'cuoi-2026', name: 'Mùa cưới "Trọn lời cảm ơn"', from: '2026-11-20', to: '2027-01-24' },
    { id: 'tet-dn', name: 'Tết doanh nghiệp, tất niên', from: '2026-12-01', to: '2027-01-20' },
    { id: 'khai-xuan', name: 'Khai xuân, khai trương', from: '2027-02-08', to: '2027-03-15' },
    { id: 'thieu-nhi', name: 'Sinh nhật bé, Quốc tế Thiếu nhi', from: '2027-05-10', to: '2027-06-15' },
    { id: 'trung-thu', name: 'Trung thu doanh nghiệp', from: '2027-08-10', to: '2027-09-12' },
    { id: 'cuoi-2027', name: 'Khởi động mùa cưới 2027', from: '2027-09-01', to: '2027-10-31' },
];
// ---------------------------------------------------------------------------
// 6b. DESIGNER GIAI ĐOẠN 1 (26/11/2026): tự gửi mẫu + mùa mẫu ký gửi (ĐỀ XUẤT chờ chủ web duyệt)
// Chính sách đã chốt "không tổ chức cuộc thi nhiều người nộp, chọn một" (designer làm không công). Mùa mẫu ở đây khác:
// mẫu nào đạt chuẩn (≥ 70 điểm thang 5.9) đều lên kho và chia doanh thu như mẫu ký gửi thường; chỉ thêm thưởng cho
// các mẫu được dùng nhiều nhất trong mùa, lấy từ quỹ thưởng lượt dùng hằng tháng (không thêm ngân sách).
// Brief đặt hàng (trả trước) vẫn giao đích danh như cũ. Lịch theo mục 7 bản chính sách CTV.
// ---------------------------------------------------------------------------
const SEASONS = [
    { id: 'cuoi-sau-tet-2027', name: 'Thiệp cưới sau Tết 2027', occasion: 'Thiệp mời cưới', brief: 'Cưới tháng 2–4/2027: sắc xuân, hoa mai hoa đào nhẹ nhàng, có bản Royal. Ưu tiên mẫu sửa được chữ, có khối lễ theo phía.', openFrom: '2026-11-26', submitBy: '2026-12-18', liveBy: '2027-01-15', scoreTo: '2027-04-30' },
    { id: 'khai-truong-2027', name: 'Khai xuân, khai trương 2027', occasion: 'Thiệp mời khai trương', brief: 'Cửa hàng, văn phòng, chi nhánh mở đầu năm: đỏ vàng tiết chế, chỗ đặt logo, bản đồ, giờ khai trương.', openFrom: '2026-11-26', submitBy: '2026-12-28', liveBy: '2027-01-18', scoreTo: '2027-03-15' },
    { id: 'valentine-8-3-2027', name: 'Valentine, 8/3 (mẫu Free)', occasion: 'Thiệp chúc mừng', brief: 'Chỉ nhận mẫu Free (phí mẫu Free 200.000đ/mẫu theo chính sách). Ngắn gọn, dễ gửi.', openFrom: '2026-12-01', submitBy: '2027-01-03', liveBy: '2027-01-24', scoreTo: '2027-03-08', freeOnly: true },
    { id: 'ngay-cua-me-2027', name: 'Ngày của Mẹ 09/05/2027 (mẫu Free)', occasion: 'Thiệp chúc mừng', brief: 'Mẫu Free, có chỗ cho ảnh gia đình và lời cảm ơn dài.', openFrom: '2027-02-15', submitBy: '2027-03-28', liveBy: '2027-04-18', scoreTo: '2027-05-09', freeOnly: true },
    { id: 'sinh-nhat-be-2027', name: 'Sinh nhật bé, 1/6 năm 2027', occasion: 'Thiệp mời sinh nhật', brief: 'Thôi nôi, sinh nhật bé: màu tươi, chỗ ảnh bé, tuổi, chủ đề con vật / vũ trụ.', openFrom: '2027-02-15', submitBy: '2027-03-29', liveBy: '2027-04-19', scoreTo: '2027-06-15' },
    { id: 'trung-thu-dn-2027', name: 'Trung thu doanh nghiệp 2027', occasion: 'Thiệp mời sự kiện', brief: 'Tiệc Trung thu công ty, tặng bánh khách hàng: chỗ logo, lời tri ân.', openFrom: '2027-05-15', submitBy: '2027-06-29', liveBy: '2027-07-20', scoreTo: '2027-09-12' },
    { id: 'cuoi-2027', name: 'Mùa cưới cuối năm 2027', occasion: 'Thiệp mời cưới', brief: 'Mùa cưới chính: Luxury, Royal, song ngữ, có lễ theo phía và tiền mừng theo phía.', openFrom: '2027-05-15', submitBy: '2027-07-14', liveBy: '2027-08-11', scoreTo: '2027-10-31' },
];
const SEASON_RULES = {
    prizes: [1000000, 600000, 400000],   // hạng 1–3 theo số thiệp hợp lệ trong mùa, trả qua sổ đối soát (dòng "thuong-mua")
    minValidToWin: 5,                    // cần ít nhất 5 thiệp hợp lệ mới nhận thưởng
    fromFund: true,                      // trừ vào quỹ thưởng lượt dùng của tháng kết thúc mùa
};
const SUBMISSION_STATUSES = [
    { id: 'cho-duyet', label: 'Chờ duyệt' },
    { id: 'can-sua', label: 'Cần sửa' },
    { id: 'da-duyet', label: 'Đã nhận lên kho' },
    { id: 'tu-choi', label: 'Chưa phù hợp' },
    { id: 'rut', label: 'Đã rút' },
];
const SUBMISSION_STATUS_IDS = SUBMISSION_STATUSES.map(s => s.id);
const SUBMISSION_RULES = {
    maxOpen: 10,                          // tối đa 10 mẫu đang chờ duyệt / cần sửa cùng lúc
    licenseTypes: ['khong-doc-quyen', 'doc-quyen'], // tự gửi = ký gửi; đặt hàng / mua đứt đi theo brief
    tiers: ['free', 'standard', 'premium', 'luxury', 'royal'],
    minSourceChars: 20,                   // bảng kê tài nguyên (ảnh, font, hoạ tiết) bắt buộc
    passMark: 70,                         // điểm đạt theo thang 100 (mục 5.9)
};
/** Trạng thái mùa tại thời điểm now: sap-mo | dang-nhan | cho-len-kho | dang-tinh | da-ket-thuc */
const seasonState = (s, now = new Date()) => {
    const t = new Date(now).getTime();
    const day = (d, end) => new Date(`${d}T${end ? '23:59:59' : '00:00:00'}+07:00`).getTime();
    if (t < day(s.openFrom)) return 'sap-mo';
    if (t <= day(s.submitBy, true)) return 'dang-nhan';
    if (t < day(s.liveBy)) return 'cho-len-kho';
    if (t <= day(s.scoreTo, true)) return 'dang-tinh';
    return 'da-ket-thuc';
};
const seasonById = (id) => SEASONS.find(s => s.id === id) || null;

const COMBOS = [
    { id: 'tron-loi-cam-on', name: 'Trọn Lời Cảm Ơn (cưới)', parts: 'Thiệp Premium + hộp quà 20–45k mỗi khách + tag QR + thiệp cảm ơn online', range: '3–12 triệu' },
    { id: 'thoi-noi', name: 'Thôi Nôi Bé Yêu', parts: 'Thiệp Premium + bóng, backdrop tên bé + 20–40 phần quà nhỏ', range: '2,5–6 triệu' },
    { id: 'khai-truong', name: 'Khai Trương Hồng Phát', parts: 'Thiệp Luxury + standee + voucher của chủ cửa hàng', range: '3–10 triệu' },
    { id: 'hoi-nghi', name: 'Hội Nghị Chuyên Nghiệp', parts: 'Thiệp Bespoke có logo + check-in QR + thẻ tên + quà', range: '10–100 triệu' },
    { id: 'tet-tri-an', name: 'Tết Tri Ân', parts: 'Thiệp chúc Tết có logo + hộp quà 300k–1,5 triệu', range: '5–100 triệu' },
];
const COMBO_RULES = { twoItemsPct: 5, threeItemsPct: 8, icardsCapVnd: 300000 };
const ENTERPRISE_DISCOUNTS = [{ minCards: 10, pct: 20 }, { minCards: 50, pct: 30 }]; // gói đối tác doanh nghiệp, trả trước theo quý

// ---------------------------------------------------------------------------
// 8. TIỆN ÍCH
// ---------------------------------------------------------------------------
const CODE_RE = /^(TG|DT|DN)-[A-Z0-9]{3,12}$/;
const isPartnerCode = (code) => CODE_RE.test(String(code || '').toUpperCase());

/** Tiền designer nhận ước tính cho một lượt bán thiệp cưới (để hiện bảng ví dụ). */
const exampleDesignerPayout = (tier, level, licenseType) => {
    const gross = tierPrice(tier, 'cuoi');
    return Math.round(netRevenue(gross) * designerShareRate({ level, licenseType }));
};

const publicProgram = () => ({
    version: PROGRAM_VERSION,
    kinds: PARTNER_KINDS,
    legalTypes: LEGAL_TYPES,
    pilot: PILOT,
    founding: FOUNDING,
    fees: FEES,
    leadRules: LEAD_RULES,
    designerLevels: DESIGNER_LEVELS,
    supplierLevels: SUPPLIER_LEVELS,
    licenseTypes: LICENSE_TYPES,
    designerRules: DESIGNER_RULES,
    briefFees: Object.entries(BRIEF_FEES).map(([tier, f]) => ({
        tier, days: f.days, sharePct: f.sharePct,
        byPurpose: CARD_PURPOSES.map(p => ({ purpose: p.id, buyout: roundK(f.buyout * PURPOSE_MULTIPLIER[p.id]), upfront: roundK(f.upfront * PURPOSE_MULTIPLIER[p.id]) })),
    })),
    briefRules: BRIEF_RULES,
    templateScorecard: TEMPLATE_SCORECARD,
    templateMusts: TEMPLATE_MUSTS,
    campaigns: CAMPAIGNS,
    seasons: SEASONS.map(s => ({ ...s, state: seasonState(s) })),
    seasonRules: SEASON_RULES,
    submissionRules: SUBMISSION_RULES,
    combos: COMBOS,
    comboRules: COMBO_RULES,
    enterpriseDiscounts: ENTERPRISE_DISCOUNTS,
    examplePayouts: ['standard', 'premium', 'luxury', 'royal'].map(tier => ({
        tier, price: tierPrice(tier, 'cuoi'),
        moi: exampleDesignerPayout(tier, 'moi', 'khong-doc-quyen'),
        ngoiSao: exampleDesignerPayout(tier, 'ngoi-sao', 'doc-quyen'),
    })),
    suggestions: { minConfirmed: SUGGESTIONS['qua-cam-on'].minConfirmed, minDaysBefore: SUGGESTIONS['qua-cam-on'].minDaysBefore },
});

module.exports = {
    PROGRAM_VERSION, DAY,
    PARTNER_KINDS, PARTNER_KIND_IDS, PARTNER_STATUSES, PARTNER_STATUS_IDS, LEGAL_TYPES, PILOT, FOUNDING, FEES,
    LEAD_RULES, LEAD_STATUSES, LEAD_STATUS_IDS, VAT,
    DESIGNER_LEVELS, DESIGNER_LEVEL_IDS, SUPPLIER_LEVELS, SUPPLIER_LEVEL_IDS, LICENSE_TYPES, LICENSE_IDS, DESIGNER_RULES,
    BRIEF_FEES, PURPOSE_MULTIPLIER, BRIEF_RULES, BRIEF_FORMS, BRIEF_STATUSES, BRIEF_STATUS_IDS,
    TEMPLATE_SCORECARD, TEMPLATE_MUSTS, APPLICATION_SCORECARD, FAULTS, SUGGESTIONS, CAMPAIGNS, COMBOS, COMBO_RULES, ENTERPRISE_DISCOUNTS,
    SEASONS, SEASON_RULES, SUBMISSION_STATUSES, SUBMISSION_STATUS_IDS, SUBMISSION_RULES, seasonState, seasonById,
    kindById, designerLevelById, leadFee, monthsBetween, consentText, designerShareRate, netRevenue, briefFee,
    addWorkingDays, workingDaysLate, templatePassMark, applicationVerdict, activeFaultPoints, suggestQty, isPartnerCode,
    publicProgram,
};
