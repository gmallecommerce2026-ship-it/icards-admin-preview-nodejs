// src/models/referral.model.js
// Một tài khoản mới được đại sứ giới thiệu (14/11/2026). Mỗi tài khoản chỉ được giới thiệu 1 lần, không đổi được.
// registered: vừa đăng ký qua mã/link -> qualified: thành viên hợp lệ (xem RULES trong config/ambassadorProgram.js)
// -> rejected: admin huỷ do gian lận / trùng lặp.
// Dùng chung collection với backend admin: bản ở icards-dashboard-backend-master phải giống hệt.
const mongoose = require('mongoose');

const referralSchema = new mongoose.Schema({
    ambassador: { type: mongoose.Schema.ObjectId, ref: 'Ambassador', required: true, index: true },
    code: { type: String, trim: true, uppercase: true },
    referredUser: { type: mongoose.Schema.ObjectId, ref: 'User', required: true, unique: true },
    source: { type: String, enum: ['link', 'code'], default: 'link' },
    status: { type: String, enum: ['registered', 'qualified', 'rejected'], default: 'registered', index: true },
    qualifiedAt: { type: Date },
    rejectReason: { type: String, trim: true, maxlength: 300, default: '' },
    // Cảnh báo, có cảnh báo thì KHÔNG tự xét hợp lệ, chờ admin xem:
    // 'trung-thiet-bi' (cùng thiết bị + mạng với một lượt giới thiệu khác), 'trung-thiet-bi-dai-su' (cùng thiết bị với chính đại sứ)
    flags: { type: [String], default: [] },
    // Dấu vân tay ẩn danh (băm IP + trình duyệt) để phát hiện tài khoản ảo; không lưu IP thật
    fingerprint: { type: String, default: '', select: false },
    // Doanh thu hợp lệ admin ghi nhận từ người này (đồng) trong thời hạn ghi nhận
    revenue: { type: Number, default: 0, min: 0 },
    firstPaidAt: { type: Date },
}, { timestamps: true });

referralSchema.index({ ambassador: 1, createdAt: -1 });

module.exports = mongoose.models.Referral || mongoose.model('Referral', referralSchema);
