// src/models/activationCode.model.js — Mã kích hoạt gói đối tác B2B (26/11/2026, P2)
// Studio ảnh cưới, nhà hàng tiệc cưới, wedding planner, công ty mua trước một lô mã (trả tiền ngoài hệ thống, theo bảng
// chiết khấu ENTERPRISE_DISCOUNTS của partnerProgram). Mỗi mã mở khoá một thiệp làm từ mẫu có giá tới maxPrice.
// Thiệp mở bằng mã hiện dòng "Thiệp do <đối tác> tặng" ở chân thiệp.
// Dùng chung collection với backend admin: bản ở icards-dashboard-backend-master phải giống hệt.
const mongoose = require('mongoose');

const SEGMENTS = ['studio', 'nha-hang', 'planner', 'doanh-nghiep'];

const activationCodeSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true },          // ICD-XXXX-XXXX
    batch: { type: String, required: true, index: true },          // LO-YYMMDD-XXXX
    partner: { type: mongoose.Schema.ObjectId, ref: 'Partner', required: true, index: true },
    segment: { type: String, enum: SEGMENTS, default: 'doanh-nghiep' },
    maxPrice: { type: Number, min: 0, default: 0 },                // mở được mẫu có giá tới mức này (0 = mọi mẫu)
    expiresAt: { type: Date },
    branding: { type: Boolean, default: true },                    // hiện "Thiệp do … tặng" trên thiệp
    usedAt: { type: Date },
    usedBy: { type: mongoose.Schema.ObjectId, ref: 'User' },
    invitation: { type: mongoose.Schema.ObjectId, ref: 'Invitation' },
    revokedAt: { type: Date },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    createdBy: { type: mongoose.Schema.ObjectId, ref: 'User' },
}, { timestamps: true });

activationCodeSchema.statics.SEGMENTS = SEGMENTS;

module.exports = mongoose.model('ActivationCode', activationCodeSchema);
