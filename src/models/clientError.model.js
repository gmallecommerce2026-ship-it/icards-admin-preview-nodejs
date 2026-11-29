// src/models/clientError.model.js — Lỗi giao diện khách gặp (25/11/2026, P0 đo lường)
// Trình duyệt gửi lỗi JavaScript về /api/client-errors; cùng một lỗi (cùng chữ ký) chỉ tăng bộ đếm.
// Tự xoá sau 30 ngày không gặp lại. Trang admin "Phễu & lỗi" đọc collection này.
// GIỮ GIỐNG HỆT ở 2 backend.
const mongoose = require('mongoose');

const clientErrorSchema = new mongoose.Schema({
    sig: { type: String, required: true, unique: true },     // băm message + vị trí lỗi
    message: { type: String, maxlength: 500 },
    stack: { type: String, maxlength: 2000 },
    page: { type: String, maxlength: 200 },                   // đường dẫn đã che mã khách / mã link
    release: { type: String, maxlength: 40 },
    ua: { type: String, maxlength: 200 },
    count: { type: Number, default: 1 },
    firstAt: { type: Date },
    lastAt: { type: Date },
}, { timestamps: false });

clientErrorSchema.index({ lastAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });

module.exports = mongoose.models.ClientError || mongoose.model('ClientError', clientErrorSchema);
