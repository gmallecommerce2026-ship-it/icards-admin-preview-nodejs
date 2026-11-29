// src/models/ambassador.model.js
// Hồ sơ Đại sứ thương hiệu iCards (14/11/2026). Mỗi tài khoản tối đa 1 hồ sơ.
// pending -> admin duyệt (approved, được cấp mã) | từ chối (rejected, khách sửa và gửi lại được) | tạm dừng (suspended).
// Dùng chung collection với backend admin: icards-dashboard-backend-master/src/models/ambassador.model.js phải giống hệt.
const mongoose = require('mongoose');
const { APPLICANT_TYPE_IDS, LEVEL_IDS } = require('../config/ambassadorProgram');

const ambassadorSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.ObjectId, ref: 'User', required: true, unique: true },
    // Mã giới thiệu: chỉ có khi đã duyệt. Chữ in hoa, số và dấu gạch ngang, 4–20 ký tự.
    code: { type: String, trim: true, uppercase: true, unique: true, sparse: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'suspended'], default: 'pending', index: true },

    // Thông tin đăng ký
    applicantType: { type: String, enum: APPLICANT_TYPE_IDS, default: 'ca-nhan' },
    fullName: { type: String, required: true, trim: true, maxlength: 80 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    channels: {
        type: [{ _id: false, platform: { type: String, trim: true, maxlength: 30 }, url: { type: String, trim: true, maxlength: 300 } }],
        default: [],
    },
    audienceSize: { type: String, trim: true, maxlength: 40, default: '' },
    plan: { type: String, trim: true, maxlength: 1000, default: '' },
    desiredCode: { type: String, trim: true, uppercase: true, maxlength: 20, default: '' },
    termsVersion: { type: String, default: '' },
    agreedAt: { type: Date },

    // Phần admin
    adminNote: { type: String, trim: true, maxlength: 1000, default: '' },
    rejectReason: { type: String, trim: true, maxlength: 500, default: '' },
    reviewedBy: { type: mongoose.Schema.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    approvedAt: { type: Date },
    // Nâng cấp theo hợp đồng riêng (vd Đại sứ Chiến lược): '' = tính tự động
    levelOverride: { type: String, enum: ['', ...LEVEL_IDS], default: '' },
    commissionRateOverride: { type: Number, min: 0, max: 0.5, default: null },

    clicks: { type: Number, default: 0, min: 0 },
    // Dấu vân tay ẩn danh lúc đăng ký (băm IP + trình duyệt): phát hiện tự giới thiệu chính mình bằng tài khoản phụ
    fingerprint: { type: String, default: '', select: false },
    // Số liệu tổng hợp, tính lại mỗi lần xét (ambassadorCore.recompute)
    stats: {
        registered: { type: Number, default: 0 },
        qualified: { type: Number, default: 0 },
        revenue: { type: Number, default: 0 },
        points: { type: Number, default: 0 },
        level: { type: String, default: '' },
        updatedAt: { type: Date },
    },
}, { timestamps: true });

ambassadorSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.models.Ambassador || mongoose.model('Ambassador', ambassadorSchema);
