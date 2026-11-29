// src/models/partner.model.js
// Đối tác "Bán hàng cùng iCards" và designer "Chương trình Designer iCards" (giai đoạn 0, 16/11/2026).
// Đối tác KHÔNG có tài khoản người bán: hồ sơ gắn với tài khoản khách đã gửi form (user), iCards duyệt và đăng thay.
// Designer bên ngoài là Partner kind 'designer' — KHÔNG dùng vai trò nhân viên 'designer' của model User
// (vai trò đó được xoá mẫu / sản phẩm hàng loạt).
// Không lưu ảnh CCCD hay số tài khoản: chỉ ghi đã xác minh qua gọi video Zalo (Luật 91/2025).
// Dùng chung collection với backend admin: icards-dashboard-backend-master/src/models/partner.model.js phải giống hệt.
const mongoose = require('mongoose');
const P = require('../config/partnerProgram');

const partnerSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: P.PARTNER_KIND_IDS, required: true },
    status: { type: String, enum: P.PARTNER_STATUS_IDS, default: 'moi', index: true },

    // Thông tin đăng ký
    displayName: { type: String, required: true, trim: true, maxlength: 80 },
    legalType: { type: String, enum: P.LEGAL_TYPES.map(t => t.id), default: 'ca-nhan' },
    contactName: { type: String, trim: true, maxlength: 80, default: '' },
    phone: { type: String, trim: true, maxlength: 20, required: true },
    email: { type: String, trim: true, lowercase: true, maxlength: 120, required: true },
    city: { type: String, trim: true, maxlength: 60, default: '' },
    serviceAreas: { type: [String], default: [] },
    portfolioUrls: { type: [String], default: [] },
    intro: { type: String, trim: true, maxlength: 1500, default: '' },
    styles: { type: [String], default: [] },               // designer: phong cách sở trường
    experienceYears: { type: Number, min: 0, max: 60, default: 0 },
    productTypes: { type: String, trim: true, maxlength: 300, default: '' }, // nhà cung cấp: loại hàng / dịch vụ
    salesChannels: { type: String, trim: true, maxlength: 300, default: '' },
    monthsSelling: { type: Number, min: 0, max: 600, default: 0 },
    hasEInvoice: { type: Boolean, default: false },
    cardsPerQuarter: { type: Number, min: 0, max: 100000, default: 0 }, // doanh nghiệp / agency
    termsVersion: { type: String, default: '' },
    agreedAt: { type: Date },
    fingerprint: { type: String, default: '', select: false },

    // Phần iCards
    slug: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
    code: { type: String, trim: true, uppercase: true, unique: true, sparse: true }, // link riêng ?ref=TG-... / DT-...
    level: { type: String, default: '' },                  // designer: moi | doi-tac | ngoi-sao; nhà cung cấp: thu-nghiem | chinh-thuc | uu-tien
    founding: { type: Boolean, default: false },
    foundingFrom: { type: Date },
    publicProfile: { type: Boolean, default: false },
    avatar: { type: String, trim: true, maxlength: 500, default: '' },
    shareOverride: { type: Number, min: 0, max: 0.8, default: null }, // tỷ lệ chia riêng theo hợp đồng (designer)
    scores: { type: mongoose.Schema.Types.Mixed, default: {} },
    scoreTotal: { type: Number, default: 0 },
    verified: {
        identity: { type: Boolean, default: false },
        tax: { type: Boolean, default: false },
        bank: { type: Boolean, default: false },
        note: { type: String, trim: true, maxlength: 300, default: '' },
        at: { type: Date },
        by: { type: mongoose.Schema.ObjectId, ref: 'User' },
    },
    testTask: {
        brief: { type: String, trim: true, maxlength: 1000, default: '' },
        dueAt: { type: Date },
        submittedAt: { type: Date },
        result: { type: String, enum: ['', 'dat', 'chua-dat'], default: '' },
        note: { type: String, trim: true, maxlength: 500, default: '' },
    },
    faults: {
        type: [{ _id: false, kind: String, points: Number, reason: String, at: Date, by: { type: mongoose.Schema.ObjectId, ref: 'User' } }],
        default: [],
    },
    clicks: { type: Number, default: 0, min: 0 },
    adminNote: { type: String, trim: true, maxlength: 1000, default: '' },
    rejectReason: { type: String, trim: true, maxlength: 500, default: '' },
    reviewedBy: { type: mongoose.Schema.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    approvedAt: { type: Date },
}, { timestamps: true });

partnerSchema.index({ user: 1, kind: 1 }, { unique: true });
partnerSchema.index({ kind: 1, status: 1, createdAt: -1 });

module.exports = mongoose.models.Partner || mongoose.model('Partner', partnerSchema);
