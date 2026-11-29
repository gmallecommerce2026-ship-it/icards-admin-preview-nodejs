// src/models/partnerLead.model.js
// Yêu cầu báo giá ("Nhận báo giá") gửi cho đối tác quà / in / trang trí / dịch vụ (16/11/2026).
// Chỉ tạo khi khách TỰ bấm và tích ô đồng ý riêng (không tích sẵn); nội dung ô đồng ý được lưu lại làm nhật ký.
// Đối tác báo kết quả qua link có mã bí mật (reportToken), không cần tài khoản. [LS] xác nhận link này không bị coi là
// "tài khoản" người bán; nếu bị coi là tài khoản thì đối tác báo qua Zalo cho nhân viên iCards nhập.
// Dùng chung collection với backend admin: bản ở icards-dashboard-backend-master phải giống hệt.
const mongoose = require('mongoose');
const P = require('../config/partnerProgram');

const leadSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true },
    partner: { type: mongoose.Schema.ObjectId, ref: 'Partner', required: true, index: true },
    product: { type: mongoose.Schema.ObjectId, ref: 'Product' },
    template: { type: mongoose.Schema.ObjectId, ref: 'InvitationTemplate' }, // in thiệp giấy từ mẫu của designer
    invitation: { type: mongoose.Schema.ObjectId, ref: 'Invitation' },
    user: { type: mongoose.Schema.ObjectId, ref: 'User', required: true, index: true },
    contact: {
        name: { type: String, trim: true, maxlength: 80, default: '' },
        phone: { type: String, trim: true, maxlength: 20, default: '' },
    },
    eventDate: { type: Date },
    district: { type: String, trim: true, maxlength: 80, default: '' },
    quantity: { type: Number, min: 0, max: 100000, default: 0 },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
    consent: {
        text: { type: String, default: '' },
        version: { type: String, default: '' },
        at: { type: Date },
    },
    source: { type: String, enum: ['icards', 'link-doi-tac', 'goi-y-rsvp'], default: 'icards' },
    status: { type: String, enum: P.LEAD_STATUS_IDS, default: 'moi', index: true },
    history: {
        type: [{ _id: false, status: String, at: Date, by: String, note: String }],
        default: [],
    },
    sentAt: { type: Date },
    quoteDueAt: { type: Date },
    quotedAt: { type: Date },
    closedAt: { type: Date },
    contractValue: { type: Number, min: 0, default: 0 },   // trước VAT
    feeRate: { type: Number, min: 0, default: 0 },
    fee: { type: Number, min: 0, default: 0 },
    feeNote: { type: String, default: '' },
    feeStatus: { type: String, enum: ['chua-tinh', 'chua-thu', 'da-thu', 'mien', 'hoan'], default: 'chua-tinh' },
    reportToken: { type: String, index: true, select: false },
    reportedAt: { type: Date },
    partnerNote: { type: String, trim: true, maxlength: 500, default: '' },
    withdrawnAt: { type: Date },
    deleteDataAt: { type: Date },
    adminNote: { type: String, trim: true, maxlength: 1000, default: '' },
}, { timestamps: true });

leadSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.models.PartnerLead || mongoose.model('PartnerLead', leadSchema);
