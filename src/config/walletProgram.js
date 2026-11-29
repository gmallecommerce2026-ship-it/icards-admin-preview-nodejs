// src/config/walletProgram.js
// VÍ ĐIỂM iCards + ĐƠN HÀNG (16/11/2026) — NGUỒN SỐ LIỆU DUY NHẤT.
//
// - Mỗi tài khoản có một ví điểm. 1 điểm = 1.000đ giá trị sử dụng (POINT_VALUE_VND của chương trình Đại sứ).
//   Điểm KHÔNG phải tiền: không nạp tiền mua điểm, không chuyển cho người khác, không đổi ra tiền
//   (trừ đại sứ từ cấp Vàng có hợp đồng, xem ambassadorProgram.RULES.cashOutMinLevel). Bán điểm lấy tiền có thể bị coi
//   là phát hành phương tiện thanh toán / ví điện tử [LS], nên giai đoạn này điểm chỉ được TẶNG / KIẾM.
// - Số dư = điểm Đại sứ còn hạn (sổ AmbassadorLedger) + điểm khác trong ví (sổ WalletEntry: iCards tặng, bù lỗi...).
//   Khi trả bằng điểm: trừ điểm Đại sứ trước, thiếu thì trừ điểm khác.
// - Dùng điểm để: mở khoá thiệp, thêm người gửi (điểm trả tối đa 100%) và đặt dịch vụ của chính iCards (tối đa 50%).
//   Hàng / dịch vụ của đối tác KHÔNG trả bằng điểm được (iCards chỉ giới thiệu, đối tác thu tiền).
// - Phần còn lại trả bằng chuyển khoản; nhân viên iCards xác nhận đã nhận tiền thì đơn hoàn tất (chưa có cổng thanh toán).
//
// GMALL.com.vn (sau này): ví và đơn đã có trường `channel` ('icards' | 'gmall'). Khi tích hợp, Gmall gọi API máy chủ–máy chủ
// của iCards (có khoá ký HMAC) để: xem số dư, giữ điểm cho đơn Gmall, xác nhận / huỷ. Chi tiết: ICARDS/vi-diem/THIET_KE_VI_DIEM.md.
// Trước khi bật cần: thoả thuận giữa 2 pháp nhân (nếu khác pháp nhân), khách đồng ý riêng cho việc chia sẻ số dư.
//
// Có BẢN SAO Y HỆT ở icards-dashboard-backend-master/src/config/walletProgram.js; 5_kiem-thu/ban-hang.js báo lỗi nếu khác nhau.
const { POINT_VALUE_VND, RULES: AMB_RULES } = require('./ambassadorProgram');

const PROGRAM_VERSION = '2026-11-16';

const WALLET_RULES = {
    pointValue: POINT_VALUE_VND,
    pointsExpireMonths: AMB_RULES.pointsExpireMonths, // điểm có hạn 12 tháng kể từ ngày cộng (giống điểm Đại sứ)
    expiringSoonDays: 30,
    maxPointsShare: { 'mo-khoa-thiep': 1, 'dich-vu': AMB_RULES.maxPointsShareOnService, 'them-nguoi-gui': 1 },
    adminGrantMax: 5000,     // một lần cộng tay tối đa 5.000 điểm (5 triệu đồng giá trị)
};

const ORDER_KINDS = [
    { id: 'mo-khoa-thiep', label: 'Mở khoá thiệp', hint: '1 thiệp cho 1 sự kiện, gửi không giới hạn khách, bỏ dấu iCards.com.vn' },
    { id: 'dich-vu', label: 'Dịch vụ của iCards', hint: 'Thiết kế riêng và các dịch vụ do iCards thực hiện' },
    { id: 'them-nguoi-gui', label: 'Thêm người gửi', hint: 'Người gửi thêm sau khi thiệp đã mở khoá (bố mẹ, anh chị em...)' },
];

// Bảng giá chủ web chốt 27/11/2026: MỌI thiệp (mẫu nào cũng vậy) 399.000đ giảm còn 199.000đ; tạo và xem thử miễn phí
// (có dấu iCards). Chủ thiệp đã gồm trong giá; mỗi người gửi thêm (mục "Người gửi": bố mẹ, anh chị em...) +50.000đ.
// In thiệp giấy và tên miền riêng: báo giá theo mẫu, số lượng, tên miền (yêu cầu dịch vụ, config/serviceCatalog.js).
const PRICING = { listPrice: 399000, cardPrice: 199000, extraSenderPrice: 50000 };
const ORDER_KIND_IDS = ORDER_KINDS.map(k => k.id);

// Ưu đãi thiệp thứ hai (26/11/2026, P2 "Hành trình một đời"): đã mở khoá 1 thiệp (trả tiền) trong 12 tháng qua thì lần mở khoá
// tiếp theo giảm 20% (tối đa 100.000đ). Không cộng dồn với ưu đãi đơn đầu của người được Đại sứ giới thiệu (lấy mức cao hơn).
// ĐỀ XUẤT chờ chủ web duyệt con số.
const SECOND_CARD = { pct: 20, cap: 100000, windowMonths: 12 };

const ORDER_STATUSES = [
    { id: 'cho-thanh-toan', label: 'Chờ chuyển khoản' },
    { id: 'da-thanh-toan', label: 'Đã thanh toán' },
    { id: 'hoan-thanh', label: 'Hoàn thành' },
    { id: 'da-huy', label: 'Đã huỷ' },
    { id: 'hoan-tien', label: 'Đã hoàn tiền' },
];
const ORDER_STATUS_IDS = ORDER_STATUSES.map(s => s.id);

const PAYMENT = {
    unpaidCancelDays: 3,             // đơn chờ chuyển khoản quá 3 ngày tự huỷ, trả lại điểm đã giữ
    refundDaysTemplate: 7,           // mẫu thiệp: hoàn tiền trong 7 ngày nếu chưa gửi cho khách mời nào
    // Thông tin chuyển khoản (18/11/2026, P0.8): điền trong .env của CẢ HAI backend, không sửa code.
    //   BANK_NAME=Vietcombank  BANK_BIN=970436  BANK_ACCOUNT_NO=...  BANK_ACCOUNT_NAME=CONG TY ...  BANK_BRANCH=...
    // BANK_BIN (mã NAPAS) để trang thanh toán tạo mã VietQR có sẵn số tiền + mã đơn. Để trống thì trang thanh toán ghi
    // "iCards sẽ gửi thông tin chuyển khoản qua Zalo / email" kèm mã đơn.
    bankTransfer: {
        bank: process.env.BANK_NAME || '',
        bin: process.env.BANK_BIN || '',
        accountNo: process.env.BANK_ACCOUNT_NO || '',
        accountName: process.env.BANK_ACCOUNT_NAME || '',
        branch: process.env.BANK_BRANCH || '',
    },
    // Có SEPAY_API_KEY: SePay báo tiền vào là đơn tự chuyển "Đã thanh toán" (POST /api/payments/sepay)
    autoConfirm: Boolean(process.env.SEPAY_API_KEY),
    // Thẻ ATM, Visa / Master, ví VNPAY, QR ngân hàng qua cổng VNPAY (25/11/2026): bật khi có VNPAY_TMN_CODE + VNPAY_HASH_SECRET
    cards: { provider: 'vnpay', enabled: Boolean(process.env.VNPAY_TMN_CODE && process.env.VNPAY_HASH_SECRET) },
    // Hoá đơn điện tử: khách gửi yêu cầu ở trang Đơn hàng, kế toán xuất tay cho tới khi ký hợp đồng nhà cung cấp hoá đơn
    invoice: { requestDays: 30 },
    hotline: '0931 283 999',
    // Dịch vụ của iCards đặt / trả bằng điểm được: sản phẩm thuộc các danh mục này VÀ không gắn đối tác
    serviceCategories: ['Shop - Service'],
};

// Thiệp TẠO TỪ NGÀY NÀY trở đi phải mở khoá (27/11/2026: mọi thiệp, kể cả từ mẫu miễn phí) (trả bằng điểm / chuyển khoản) mới bỏ dấu iCards.
// Thiệp tạo trước giữ cách cũ (mẫu có giá = không dấu) để không làm đổi thiệp khách đã gửi.
// Lên web thật: đặt bằng ngày triển khai.
const PAYWALL = { requireUnlockFrom: '2026-11-15T17:00:00.000Z' }; // 00:00 ngày 16/11/2026 giờ Việt Nam

const CHANNELS = [
    { id: 'icards', label: 'iCards.com.vn', enabled: true, note: 'Mở khoá thiệp, thêm người gửi, thiết kế riêng và dịch vụ của iCards.' },
    { id: 'gmall', label: 'Gmall.com.vn', enabled: false, note: 'Dùng điểm mua quà trên Gmall.com.vn: đang chuẩn bị tích hợp.' },
];
const CHANNEL_IDS = CHANNELS.map(c => c.id);

const ENTRY_KINDS = [
    { id: 'cong', label: 'Được cộng điểm', sign: 1 },
    { id: 'tru', label: 'Bị trừ điểm', sign: -1 },
    { id: 'thanh-toan', label: 'Thanh toán đơn hàng', sign: -1 },
];
const ENTRY_KIND_IDS = ENTRY_KINDS.map(k => k.id);
const GRANT_REASONS = [
    { id: 'khuyen-mai', label: 'Khuyến mãi / quà tặng' },
    { id: 'cham-soc', label: 'Chăm sóc khách hàng' },
    { id: 'bu-loi', label: 'Bù lỗi dịch vụ' },
    { id: 'chuyen-diem', label: 'Chuyển điểm từ chương trình khác' },
    { id: 'khac', label: 'Khác' },
];
const GRANT_REASON_IDS = GRANT_REASONS.map(r => r.id);

/** Giá thực của mẫu thiệp (giá bán admin đặt; 0 = Miễn phí). */
const templatePrice = (template) => Math.max(0, Math.round(Number(template?.price) || 0));

const paywallApplies = (invitation) => {
    const created = invitation?.createdAt ? new Date(invitation.createdAt) : new Date();
    return created.getTime() >= new Date(PAYWALL.requireUnlockFrom).getTime();
};

/**
 * Quyền dùng của một thiệp (template đã populate ít nhất { price }).
 * -> { free, locked, unlocked, legacy, price }
 *   free: mẫu miễn phí (luôn có dấu iCards) · locked: mẫu trả phí chưa mở khoá (có dấu, mở khoá được)
 *   unlocked: đã mở khoá · legacy: thiệp mẫu trả phí tạo trước khi bật mở khoá (giữ cách cũ, không dấu)
 */
/** Số người gửi đang hoạt động của thiệp (mục "Người gửi", không tính người bị khoá) */
const activeSenderCount = (invitation) => {
    const list = typeof invitation?.get === 'function' ? invitation.get('senders') : invitation?.senders;
    return Array.isArray(list) ? list.filter(x => x && !x.disabled).length : 0;
};
/** Giá mở khoá một thiệp: 199.000đ + 50.000đ mỗi người gửi */
const unlockPriceOf = (invitation, senders = activeSenderCount(invitation)) => PRICING.cardPrice + PRICING.extraSenderPrice * Math.max(0, senders);

/**
 * Quyền dùng của một thiệp (27/11/2026: mọi thiệp cùng giá, không còn mẫu "miễn phí không mở khoá được").
 * -> { free (luôn false, giữ cho mã cũ), locked, unlocked, legacy, price, senders, sendersPaid, sendersDue, dueAmount }
 *   locked: chưa mở khoá (có dấu iCards, người gửi chưa mở được link) · unlocked: đã mở khoá
 *   legacy: thiệp tạo trước ngày bật thu phí (giữ cách cũ, không dấu, người gửi không giới hạn)
 *   sendersDue: người gửi thêm sau khi mở khoá, chưa trả 50.000đ / người
 */
const accessOf = (invitation) => {
    const senders = activeSenderCount(invitation);
    const price = unlockPriceOf(invitation, senders);
    // unlock không có trong schema thiệp (schema strict: false) nên tài liệu mongoose phải đọc bằng get()
    const unlock = typeof invitation?.get === 'function' ? invitation.get('unlock') : invitation?.unlock;
    if (unlock?.paidAt) {
        // Mở khoá trước 27/11 không ghi số người gửi: coi như đã gồm mọi người gửi
        const paid = Number.isFinite(Number(unlock.senders)) && unlock.senders !== null && unlock.senders !== undefined ? Number(unlock.senders) : Infinity;
        const due = Math.max(0, senders - paid);
        return { free: false, locked: false, unlocked: true, legacy: false, price, unlockedAt: unlock.paidAt, orderCode: unlock.orderCode || '',
            senders, sendersPaid: paid === Infinity ? senders : paid, sendersDue: due, dueAmount: due * PRICING.extraSenderPrice };
    }
    // Thiệp tạo trước ngày bật khoá: thiệp mẫu trả phí giữ cách cũ (không dấu, đủ người gửi).
    // Thiệp cũ từ mẫu miễn phí trước đây luôn có dấu: nay mở khoá 199.000đ như mọi thiệp (template phải populate { price }).
    const tpl = invitation && typeof invitation.template === 'object' ? invitation.template : null;
    if (!paywallApplies(invitation) && templatePrice(tpl) > 0) return { free: false, locked: false, unlocked: false, legacy: true, price, senders, sendersPaid: senders, sendersDue: 0, dueAmount: 0 };
    return { free: false, locked: true, unlocked: false, legacy: false, price, senders, sendersPaid: 0, sendersDue: senders, dueAmount: 0 };
};
/** Người gửi thứ index (0 = người đầu, theo thứ tự tạo, chỉ người đang hoạt động) đã được trả phí chưa */
const senderSlotPaid = (invitation, index) => {
    const a = accessOf(invitation);
    if (a.legacy) return true;
    if (!a.unlocked) return false;
    return index < a.sendersPaid;
};
const needsWatermark = (invitation) => {
    const a = accessOf(invitation);
    return a.free || a.locked;
};

/**
 * Tính tiền một đơn.
 * { kind, unitPrice, qty, discountRate, discountCap, pointsWanted, balance }
 * -> { subtotal, discount, payable, maxPoints, points, pointsValue, cashDue }
 * Giảm giá (ưu đãi người được Đại sứ giới thiệu) tính trước, rồi mới trừ điểm trên phần còn lại.
 */
const pricing = ({ kind = 'mo-khoa-thiep', unitPrice = 0, qty = 1, discountRate = 0, discountCap = 0, pointsWanted = 0, balance = 0 } = {}) => {
    const subtotal = Math.max(0, Math.round(Number(unitPrice) || 0)) * Math.max(1, Math.round(Number(qty) || 1));
    let discount = Math.round(subtotal * Math.max(0, Number(discountRate) || 0));
    if (discountCap > 0) discount = Math.min(discount, discountCap);
    const payable = Math.max(0, subtotal - discount);
    const share = WALLET_RULES.maxPointsShare[kind] ?? 0;
    const maxByShare = Math.floor((payable * share) / POINT_VALUE_VND);
    const maxPoints = Math.max(0, Math.min(maxByShare, Math.floor(Number(balance) || 0)));
    const points = Math.max(0, Math.min(maxPoints, Math.floor(Number(pointsWanted) || 0)));
    const pointsValue = points * POINT_VALUE_VND;
    return { subtotal, discount, payable, maxPoints, points, pointsValue, cashDue: Math.max(0, payable - pointsValue) };
};

/** Mã đơn: DH + yymmdd + 4 ký tự (không dùng 0/O/1/I để đọc qua điện thoại không nhầm). */
const ORDER_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeOrderCode = (now = new Date(), rand = Math.random) => {
    const vn = new Date(new Date(now).getTime() + 7 * 3600 * 1000);
    const ymd = `${String(vn.getUTCFullYear()).slice(2)}${String(vn.getUTCMonth() + 1).padStart(2, '0')}${String(vn.getUTCDate()).padStart(2, '0')}`;
    let tail = '';
    for (let i = 0; i < 4; i += 1) tail += ORDER_CODE_CHARS[Math.floor(rand() * ORDER_CODE_CHARS.length)];
    return `DH${ymd}-${tail}`;
};

const publicProgram = () => ({
    version: PROGRAM_VERSION,
    rules: WALLET_RULES,
    orderKinds: ORDER_KINDS,
    orderStatuses: ORDER_STATUSES,
    payment: PAYMENT,
    channels: CHANNELS,
    entryKinds: ENTRY_KINDS,
    grantReasons: GRANT_REASONS,
    paywall: PAYWALL,
    pricing: PRICING,
});

module.exports = {
    PROGRAM_VERSION, WALLET_RULES, ORDER_KINDS, ORDER_KIND_IDS, ORDER_STATUSES, ORDER_STATUS_IDS, PAYMENT, PAYWALL, SECOND_CARD, PRICING,
    CHANNELS, CHANNEL_IDS, ENTRY_KINDS, ENTRY_KIND_IDS, GRANT_REASONS, GRANT_REASON_IDS,
    templatePrice, paywallApplies, accessOf, needsWatermark, pricing, makeOrderCode, publicProgram, activeSenderCount, unlockPriceOf, senderSlotPaid,
};
