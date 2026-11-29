// src/models/serviceRequest.model.js
// Yêu cầu báo giá dịch vụ làm hộ của chính iCards (/dich-vu, 25/11/2026): thiết kế riêng, viết lời mời, nhập khách,
// gửi hàng loạt, check-in QR. Khách không cần đăng nhập; chỉ lưu khi khách tự tích ô đồng ý (lưu lại câu chữ làm nhật ký).
// Tự xoá bằng chỉ mục TTL trên purgeAt (xem config/serviceCatalog.js purgeAtFor).
// Dùng chung collection với backend admin: bản ở icards-dashboard-backend-master phải giống hệt.
const mongoose = require('mongoose');
const C = require('../config/serviceCatalog');

const serviceRequestSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true },
    service: { type: String, enum: C.SERVICE_IDS, required: true, index: true },
    serviceTitle: { type: String, default: '' },   // ảnh chụp tên + giá lúc gửi (đổi bảng giá không làm sai yêu cầu cũ)
    priceFrom: { type: Number, min: 0, default: 0 },
    contact: {
        name: { type: String, trim: true, maxlength: C.LIMITS.name, required: true },
        phone: { type: String, trim: true, maxlength: 20, required: true },
    },
    eventDate: { type: Date },
    note: { type: String, trim: true, maxlength: C.LIMITS.note, default: '' },
    user: { type: mongoose.Schema.ObjectId, ref: 'User', index: true },   // có khi khách đang đăng nhập
    invitation: { type: mongoose.Schema.ObjectId, ref: 'Invitation' },
    sourcePath: { type: String, maxlength: 200, default: '' },
    consent: {
        text: { type: String, default: '' },
        version: { type: String, default: '' },
        at: { type: Date },
    },
    status: { type: String, enum: C.STATUS_IDS, default: 'moi', index: true },
    staffNote: { type: String, trim: true, maxlength: 2000, default: '' },
    history: {
        type: [{ _id: false, status: String, at: Date, by: String, note: String }],
        default: [],
    },
    purgeAt: { type: Date },
}, { timestamps: true });

serviceRequestSchema.index({ createdAt: -1 });
serviceRequestSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.models.ServiceRequest || mongoose.model('ServiceRequest', serviceRequestSchema);
