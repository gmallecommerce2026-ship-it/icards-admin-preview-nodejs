// src/config/serviceCatalog.js
// DỊCH VỤ LÀM HỘ CỦA iCards (25/11/2026, học từ web thật icards.com.vn/services) — NGUỒN SỐ LIỆU DUY NHẤT cho
// trang /dich-vu, /dich-vu/:id, form "Gửi yêu cầu báo giá" và trang admin "Yêu cầu dịch vụ".
// Giá "từ", thời gian, "bao gồm" chép theo web thật ngày 25/11/2026 — đổi ở đây (2 backend), không sửa giao diện.
// Lưu ý: Cửa hàng còn sản phẩm "Dịch vụ thiết kế thiệp theo yêu cầu" giá 1.500.000đ; chủ web cần chốt một mức giá.
//
// Có BẢN SAO Y HỆT ở icards-dashboard-backend-master/src/config/serviceCatalog.js; 5_kiem-thu/dich-vu.js báo lỗi nếu khác nhau.

const VERSION = '2026-11-25';

const SERVICES = [
    {
        id: 'thiet-ke-theo-yeu-cau',
        title: 'Thiết kế thiệp theo yêu cầu',
        short: 'Nhà thiết kế làm riêng một mẫu thiệp theo màu sắc, ảnh và câu chuyện của bạn.',
        intro: 'Dành cho người muốn thiệp khác hẳn mẫu có sẵn. Bạn gửi ảnh, màu chủ đạo và vài ví dụ bạn thích, iCards dựng thành thiệp online hoàn chỉnh và chỉnh theo góp ý của bạn.',
        priceFrom: 499000,
        duration: '3 đến 5 ngày',
        fit: 'Đám cưới, tiệc lớn, sự kiện doanh nghiệp',
        includes: ['Trao đổi ý tưởng qua Zalo hoặc điện thoại', '1 bản thiết kế riêng', '3 lần chỉnh sửa', 'Tối ưu hiển thị trên điện thoại', 'Bàn giao thiệp trong tài khoản của bạn, sẵn sàng gửi'],
        selfServe: { text: 'Muốn tự làm? Chọn một mẫu có sẵn rồi sửa trong trình thiết kế.', href: '/invitations' },
    },
    {
        id: 'viet-loi-moi',
        title: 'Viết lời mời và nội dung thiệp',
        short: 'Biên tập lời mời, lời cảm ơn và các đoạn giới thiệu cho đúng giọng của gia đình bạn.',
        intro: 'Nhiều người bí ở đoạn lời mời. Bạn kể ngắn về sự kiện và người nhận, iCards viết vài phương án để bạn chọn, từ trang trọng đến thân mật.',
        priceFrom: 149000,
        duration: '1 ngày',
        fit: 'Mọi loại sự kiện',
        includes: ['3 phương án lời mời', 'Lời cảm ơn cuối thiệp', 'Chỉnh sửa theo góp ý', 'Bản cho nhà trai, nhà gái nếu cần'],
        selfServe: { text: 'Cần ý tưởng nhanh? Xem các bài mẫu lời mời trên blog.', href: '/page' },
    },
    {
        id: 'nhap-danh-sach-khach',
        title: 'Nhập và phân nhóm khách mời',
        short: 'Chuyển danh sách từ sổ tay, Excel hoặc tin nhắn thành danh sách khách mời có phân nhóm.',
        intro: 'Gửi cho iCards danh sách ở bất kỳ dạng nào. iCards làm sạch, loại trùng, phân nhóm (gia đình, bạn bè, đồng nghiệp), điền xưng hô và nhập vào sự kiện của bạn để mỗi nhóm nhận đúng lời mời.',
        priceFrom: 199000,
        duration: '1 đến 2 ngày',
        fit: 'Danh sách trên 100 khách',
        includes: ['Làm sạch và loại trùng', 'Phân nhóm, điền xưng hô từng khách', 'Nhập vào sự kiện của bạn', 'File Excel bản sạch để lưu'],
        selfServe: { text: 'Bạn cũng có thể tự nhập file Excel ở mục Khách mời trong Quản lý thiệp.', href: '/invitation-management' },
    },
    {
        id: 'gui-thiep-hang-loat',
        title: 'Gửi thiệp hàng loạt',
        short: 'Gửi mỗi khách một đường link gọi đúng tên, lên lịch gửi và nhắc khách chưa trả lời.',
        intro: 'Mỗi khách nhận một link có tên riêng, nên bạn biết ai đã mở và ai đã trả lời. Bạn chọn thời điểm gửi và nội dung tin nhắn đi kèm, iCards lo phần còn lại.',
        priceFrom: 299000,
        duration: 'Trong ngày bạn chọn',
        fit: 'Danh sách từ 50 khách',
        includes: ['Link riêng gọi đúng tên từng khách', 'Lên lịch gửi', 'Báo cáo ai đã mở thiệp', 'Nhắc lại khách chưa trả lời'],
        selfServe: { text: 'Bạn cũng có thể tự gửi và đặt nhắc lịch ở mục Khách mời trong Quản lý thiệp.', href: '/invitation-management' },
    },
    {
        id: 'check-in-qr',
        title: 'Check-in bằng mã QR tại sự kiện',
        short: 'Khách quét mã QR ở cửa, bạn thấy ngay ai đã đến và còn thiếu ai.',
        intro: 'Mỗi khách có mã QR riêng trong thiệp. Nhân viên iCards hoặc người nhà bạn quét bằng điện thoại, số liệu cập nhật ngay trên trang quản lý sự kiện.',
        priceFrom: 990000,
        duration: 'Theo ngày tổ chức',
        fit: 'Sự kiện từ 100 khách',
        includes: ['Mã QR riêng cho từng khách', 'Quét bằng điện thoại, không cần cài ứng dụng', 'Bảng theo dõi khách đến theo thời gian thực', 'Hướng dẫn người nhà trước ngày diễn ra'],
        selfServe: { text: 'Thiệp đã mở khoá có sẵn màn hình Check-in trong Quản lý thiệp (mục Kết nối) để người nhà tự quét.', href: '/invitation-management' },
    },
    // 27/11/2026: chủ web chốt "in thiệp giấy thoả thuận khi chọn mẫu và số lượng", bán thêm tên miền riêng báo giá theo tên miền.
    // quote: true = không có giá "từ", giao diện hiện priceNote; khách gửi yêu cầu ngay trong trang quản lý thiệp (kèm mã thiệp).
    {
        id: 'in-thiep-giay',
        title: 'In thiệp giấy có QR riêng từng khách',
        short: 'In thiệp giấy theo mẫu bạn chọn, mỗi thiệp có tên và mã QR mở đúng link riêng của khách.',
        intro: 'Bạn chọn mẫu, loại giấy và số lượng; iCards gửi bản in thử để duyệt rồi in và giao tận nơi. Khách quét QR trên thiệp là vào đúng trang thiệp có tên mình để xác nhận tham dự.',
        priceFrom: 0,
        quote: true,
        priceNote: 'Báo giá theo mẫu, giấy và số lượng',
        duration: '5 đến 7 ngày làm việc sau khi duyệt bản in thử',
        fit: 'Cưới hỏi, khách lớn tuổi, sự kiện cần thiệp trao tay',
        includes: ['Tên khách và QR riêng trên từng thiệp', 'Bản in thử để duyệt', 'Phong bì theo mẫu', 'Giao tận nơi'],
        selfServe: { text: 'Muốn tự in? Tải file PDF thẻ QR hoặc thiệp A6 ở Quản lý thiệp > Chia sẻ & in ấn.', href: '/invitation-management' },
    },
    {
        id: 'ten-mien-rieng',
        title: 'Tên miền riêng cho trang web cưới',
        short: 'Trang web cưới trên tên miền của bạn, vd anbinh.vn, thay cho địa chỉ tên miền con.',
        intro: 'Bạn gửi tên miền muốn dùng; iCards kiểm tra còn trống, báo giá theo giá đăng ký thực tế cộng phí cài đặt, đăng ký giúp và gắn vào trang web cưới. Khách mở tên miền là thấy trang thiệp, link riêng từng khách vẫn chạy.',
        priceFrom: 0,
        quote: true,
        priceNote: 'Báo giá theo tên miền',
        duration: '1 đến 2 ngày làm việc',
        fit: 'Cặp đôi muốn địa chỉ dễ nhớ để in lên thiệp giấy',
        includes: ['Kiểm tra tên miền còn trống', 'Đăng ký và cài chứng chỉ bảo mật', 'Gắn vào trang web cưới', 'Hỗ trợ gia hạn'],
        selfServe: { text: 'Địa chỉ tên miền con (vd an-binh.icards.vn) đã có sẵn trong gói thiệp.', href: '/invitation-management' },
    },
];
const SERVICE_IDS = SERVICES.map(s => s.id);
const serviceById = (id) => SERVICES.find(s => s.id === id) || null;

const PROCESS_STEPS = [
    { title: 'Gửi yêu cầu', text: 'Chọn dịch vụ và để lại số điện thoại. iCards liên hệ trong giờ làm việc.' },
    { title: 'Nhận báo giá', text: 'Sau khi hỏi rõ nhu cầu, iCards báo giá cụ thể và thời gian hoàn thành.' },
    { title: 'Làm và duyệt', text: 'Bạn xem bản đầu, góp ý, iCards chỉnh cho đến khi bạn ưng ý.' },
    { title: 'Bàn giao', text: 'Thiệp và dữ liệu được đưa vào tài khoản của bạn, sẵn sàng gửi.' },
];

const STATUSES = [
    { id: 'moi', label: 'Mới' },
    { id: 'dang-tu-van', label: 'Đang tư vấn' },
    { id: 'da-bao-gia', label: 'Đã báo giá' },
    { id: 'dang-lam', label: 'Đang làm' },
    { id: 'hoan-thanh', label: 'Hoàn thành' },
    { id: 'khong-dat', label: 'Khách không đặt' },
    { id: 'huy', label: 'Huỷ / yêu cầu rác' },
];
const STATUS_IDS = STATUSES.map(s => s.id);

// Giữ thông tin liên hệ: chưa đặt thì xoá sau 180 ngày kể từ lúc gửi; khách không đặt / huỷ thì xoá sau 30 ngày.
// Đã đặt (đang làm, hoàn thành) thì giữ theo hồ sơ đơn hàng, không tự xoá. MongoDB xoá bằng chỉ mục TTL trên purgeAt.
const RETENTION = { openDays: 180, closedDays: 30 };
const KEEP_STATUSES = ['dang-lam', 'hoan-thanh'];
const CLOSED_STATUSES = ['khong-dat', 'huy'];
const DAY = 24 * 60 * 60 * 1000;

/** Ngày tự xoá theo trạng thái (null = không tự xoá). */
const purgeAtFor = (status, createdAt, now = new Date()) => {
    if (KEEP_STATUSES.includes(status)) return null;
    const open = new Date(new Date(createdAt || now).getTime() + RETENTION.openDays * DAY);
    if (CLOSED_STATUSES.includes(status)) {
        const closed = new Date(new Date(now).getTime() + RETENTION.closedDays * DAY);
        return closed < open ? closed : open;
    }
    return open;
};

const CONSENT_VERSION = VERSION;
const consentText = () => 'Tôi đồng ý để iCards dùng họ tên, số điện thoại và ghi chú này để liên hệ tư vấn, báo giá dịch vụ tôi chọn. '
    + `Nếu tôi không đặt dịch vụ, thông tin được xoá tự động sau ${RETENTION.openDays} ngày (hoặc ${RETENTION.closedDays} ngày sau khi tôi báo không đặt). `
    + 'Tôi có thể yêu cầu xoá sớm qua hotline của iCards.';

/** "0931 283 999", "+84 931283999" -> "0931283999"; không hợp lệ -> '' */
const normalizePhone = (v = '') => {
    const digits = String(v).replace(/[\s.\-()]/g, '');
    const m = digits.match(/^(?:\+?84|0)(\d{9})$/);
    return m ? `0${m[1]}` : '';
};

const LIMITS = { name: 80, note: 1000, maxEventYears: 3 };

/**
 * Kiểm tra form gửi lên. Trả { ok, errors, value }.
 * value: { service, name, phone, eventDate, note, consent: { text, version, at } }
 */
const validateRequest = (body = {}, now = new Date()) => {
    const errors = {};
    const service = serviceById(String(body.service || ''));
    if (!service) errors.service = 'Vui lòng chọn dịch vụ.';
    const name = String(body.name || '').replace(/\s+/g, ' ').trim();
    if (name.length < 2) errors.name = 'Vui lòng nhập họ tên.';
    else if (name.length > LIMITS.name) errors.name = `Họ tên tối đa ${LIMITS.name} ký tự.`;
    const phone = normalizePhone(body.phone);
    if (!phone) errors.phone = 'Số điện thoại chưa đúng, vd 0931 283 999.';
    let eventDate = null;
    if (body.eventDate) {
        const d = new Date(body.eventDate);
        const min = new Date(now.getTime() - DAY);
        const max = new Date(now.getTime() + LIMITS.maxEventYears * 365 * DAY);
        if (Number.isNaN(d.getTime()) || d < min || d > max) errors.eventDate = 'Ngày tổ chức chưa đúng.';
        else eventDate = d;
    }
    const note = String(body.note || '').trim();
    if (note.length > LIMITS.note) errors.note = `Ghi chú tối đa ${LIMITS.note} ký tự.`;
    if (body.consent !== true) errors.consent = 'Vui lòng tích ô đồng ý để iCards liên hệ với bạn.';
    const ok = Object.keys(errors).length === 0;
    return {
        ok,
        errors,
        value: ok ? { service: service.id, serviceTitle: service.title, priceFrom: service.priceFrom, name, phone, eventDate, note, consent: { text: consentText(), version: CONSENT_VERSION, at: now } } : null,
    };
};

/** Dữ liệu công khai cho trang /dich-vu */
const publicCatalog = () => ({
    version: VERSION,
    services: SERVICES,
    steps: PROCESS_STEPS,
    consent: { text: consentText(), version: CONSENT_VERSION },
});

module.exports = {
    VERSION, SERVICES, SERVICE_IDS, serviceById, PROCESS_STEPS, STATUSES, STATUS_IDS, RETENTION, KEEP_STATUSES, CLOSED_STATUSES,
    purgeAtFor, consentText, CONSENT_VERSION, normalizePhone, LIMITS, validateRequest, publicCatalog,
};
