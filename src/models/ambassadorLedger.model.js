// src/models/ambassadorLedger.model.js
// Sổ điểm & quyền lợi của đại sứ (14/11/2026). Mỗi dòng là một lần cộng / trừ:
//   member     +điểm khi một người được giới thiệu thành thành viên hợp lệ (mỗi lượt giới thiệu 1 dòng)
//   commission +điểm hoa hồng khi admin ghi nhận đơn trả phí của người được giới thiệu
//   milestone  quà lên cấp (mẫu thiệp / thiết kế + điểm); status 'pending' tới khi admin trao xong -> 'issued'
//   redeem     -điểm khi đại sứ dùng điểm (admin ghi lại, hoặc trả đơn hàng bằng ví điểm: có trường order)
//   adjust     điều chỉnh tay (+/-) có ghi chú
// status 'reversed' = đã huỷ (không tính vào số dư).
// Dùng chung collection với backend admin: bản ở icards-dashboard-backend-master phải giống hệt.
const mongoose = require('mongoose');

const ledgerSchema = new mongoose.Schema({
    ambassador: { type: mongoose.Schema.ObjectId, ref: 'Ambassador', required: true, index: true },
    kind: { type: String, enum: ['member', 'commission', 'milestone', 'redeem', 'adjust'], required: true },
    points: { type: Number, default: 0 },
    status: { type: String, enum: ['available', 'pending', 'issued', 'reversed'], default: 'available' },
    referral: { type: mongoose.Schema.ObjectId, ref: 'Referral' },
    level: { type: String, default: '' },
    items: {
        type: [{ _id: false, tier: String, purpose: String, qty: Number, label: String, value: Number }],
        default: undefined,
    },
    orderAmount: { type: Number, min: 0 },
    // 16/11/2026: loại đơn của dòng hoa hồng ('icards' | 'doi-tac') và số tiền đã dùng để tính điểm
    // (đơn iCards: = orderAmount; đơn đối tác: phí iCards thu). Dòng cũ không có = 'icards'.
    orderKind: { type: String, enum: ['icards', 'doi-tac'] },
    baseAmount: { type: Number, min: 0 },
    // 16/11/2026: đơn hàng trên web (ví điểm / chuyển khoản) sinh ra dòng này: hoa hồng của đơn, hoặc dùng điểm trả đơn
    order: { type: mongoose.Schema.ObjectId, ref: 'Order' },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    expiresAt: { type: Date },
    createdBy: { type: mongoose.Schema.ObjectId, ref: 'User' },
}, { timestamps: true });

ledgerSchema.index({ ambassador: 1, createdAt: -1 });
// Chặn cộng trùng khi 2 lần xét chạy cùng lúc
ledgerSchema.index({ referral: 1 }, { unique: true, partialFilterExpression: { kind: 'member' } });
ledgerSchema.index({ ambassador: 1, level: 1 }, { unique: true, partialFilterExpression: { kind: 'milestone' } });

module.exports = mongoose.models.AmbassadorLedger || mongoose.model('AmbassadorLedger', ledgerSchema);
