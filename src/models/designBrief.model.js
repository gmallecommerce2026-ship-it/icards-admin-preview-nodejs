// src/models/designBrief.model.js
// Brief đặt hàng mẫu thiệp gửi designer (hình thức B, 16/11/2026): phí tính từ partnerProgram.briefFee,
// trả 30% khi duyệt phác thảo, 70% khi nghiệm thu; chấm phiếu 100 điểm; theo dõi trễ hạn.
// Dùng chung collection với backend admin: bản ở icards-dashboard-backend-master phải giống hệt.
const mongoose = require('mongoose');
const P = require('../config/partnerProgram');

const briefSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    purpose: { type: String, enum: ['cuoi', 'su-kien', 'chuc-mung'], default: 'cuoi' },
    tier: { type: String, enum: ['standard', 'premium', 'luxury', 'royal'], default: 'standard' },
    form: { type: String, enum: P.BRIEF_FORMS.map(f => f.id), default: 'lai' },
    pages: { type: Number, min: 1, max: 12, default: 2 },
    extraPalettes: { type: Number, min: 0, max: 3, default: 0 },
    rush: { type: Boolean, default: false },
    description: { type: String, trim: true, maxlength: 3000, default: '' },
    campaign: { type: String, default: '' },
    publishBy: { type: Date },                     // mẫu cần lên kho trước ngày này
    isPublic: { type: Boolean, default: true },    // hiện ở mục "Brief đang mở" trên trang Designer
    fee: {
        total: Number, sketchPay: Number, finalPay: Number, sharePct: Number, days: Number,
    },
    status: { type: String, enum: P.BRIEF_STATUS_IDS, default: 'nhap', index: true },
    designer: { type: mongoose.Schema.ObjectId, ref: 'Partner', index: true },
    assignedAt: { type: Date },
    dueAt: { type: Date },
    sketchApprovedAt: { type: Date },
    submittedAt: { type: Date },
    acceptedAt: { type: Date },
    cancelledAt: { type: Date },
    template: { type: mongoose.Schema.ObjectId, ref: 'InvitationTemplate' },
    scores: { type: mongoose.Schema.Types.Mixed, default: {} },
    scoreTotal: { type: Number, default: 0 },
    reviewNote: { type: String, trim: true, maxlength: 2000, default: '' },
    lateDays: { type: Number, default: 0 },
    deductPct: { type: Number, default: 0 },
    history: { type: [{ _id: false, status: String, at: Date, by: String, note: String }], default: [] },
    createdBy: { type: mongoose.Schema.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.models.DesignBrief || mongoose.model('DesignBrief', briefSchema);
