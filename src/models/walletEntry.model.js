// src/models/walletEntry.model.js
// Sổ ví điểm của MỌI tài khoản (16/11/2026), ngoài điểm Đại sứ (sổ AmbassadorLedger). Mỗi dòng một lần cộng / trừ:
//   cong        +điểm (iCards tặng, chăm sóc khách hàng, bù lỗi...) — có hạn dùng
//   tru         -điểm do admin điều chỉnh
//   thanh-toan  -điểm trả cho đơn hàng (order)
// status 'reversed' = đã huỷ (vd đơn bị huỷ thì trả lại điểm). channel 'gmall' để dành cho tích hợp Gmall.com.vn.
// Dùng chung collection với backend admin: bản ở icards-dashboard-backend-master phải giống hệt.
const mongoose = require('mongoose');
const W = require('../config/walletProgram');

const walletEntrySchema = new mongoose.Schema({
    user: { type: mongoose.Schema.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: W.ENTRY_KIND_IDS, required: true },
    points: { type: Number, required: true },
    status: { type: String, enum: ['available', 'reversed'], default: 'available' },
    reason: { type: String, default: '' },
    channel: { type: String, enum: W.CHANNEL_IDS, default: 'icards' },
    order: { type: mongoose.Schema.ObjectId, ref: 'Order' },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    expiresAt: { type: Date },
    createdBy: { type: mongoose.Schema.ObjectId, ref: 'User' },
}, { timestamps: true });

walletEntrySchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.models.WalletEntry || mongoose.model('WalletEntry', walletEntrySchema);
