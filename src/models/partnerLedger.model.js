// src/models/partnerLedger.model.js
// Sổ đối soát với đối tác / designer (16/11/2026). Mỗi dòng là một khoản:
//   direction 'tra-doi-tac' (iCards trả): chia-doanh-thu (bán mẫu ký gửi), phi-mau-free, thuong-luot-dung,
//       dat-hang (brief: 30% phác thảo / 70% nghiệm thu), thiet-ke-rieng, in-an (30% phí in từ mẫu designer), dieu-chinh
//   direction 'thu-doi-tac' (đối tác trả iCards): phi-gioi-thieu (phí khi đơn giới thiệu thành công)
// status: cho (chờ đủ 14 ngày / chờ chốt sổ) -> da-chot (đã vào bảng kê tháng) -> da-tra (đã chuyển / đã thu) | huy
// Dùng chung collection với backend admin: bản ở icards-dashboard-backend-master phải giống hệt.
const mongoose = require('mongoose');

const KINDS = ['chia-doanh-thu', 'phi-mau-free', 'thuong-luot-dung', 'dat-hang', 'thiet-ke-rieng', 'in-an', 'phi-gioi-thieu', 'dieu-chinh', 'thuong-mua']; // thuong-mua: thưởng mùa mẫu (26/11/2026)

const partnerLedgerSchema = new mongoose.Schema({
    partner: { type: mongoose.Schema.ObjectId, ref: 'Partner', required: true, index: true },
    kind: { type: String, enum: KINDS, required: true },
    direction: { type: String, enum: ['tra-doi-tac', 'thu-doi-tac'], required: true },
    amount: { type: Number, required: true },    // đồng; dieu-chinh có thể âm
    gross: { type: Number, default: 0 },         // tiền khách trả (gồm phần điểm) / giá trị hợp đồng
    base: { type: Number, default: 0 },          // DTT hoặc phí dùng để tính
    rate: { type: Number, default: 0 },
    order: { type: mongoose.Schema.ObjectId, ref: 'Order' },
    template: { type: mongoose.Schema.ObjectId, ref: 'InvitationTemplate' },
    brief: { type: mongoose.Schema.ObjectId, ref: 'DesignBrief' },
    lead: { type: mongoose.Schema.ObjectId, ref: 'PartnerLead' },
    period: { type: String, index: true },       // YYYY-MM (tháng ghi nhận, giờ Việt Nam)
    availableAt: { type: Date },
    status: { type: String, enum: ['cho', 'da-chot', 'da-tra', 'huy'], default: 'cho', index: true },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    createdBy: { type: mongoose.Schema.ObjectId, ref: 'User' },
}, { timestamps: true });

partnerLedgerSchema.index({ partner: 1, period: 1 });
// Mỗi đơn / brief-mốc / yêu cầu báo giá chỉ sinh 1 dòng cùng loại
partnerLedgerSchema.index({ order: 1, kind: 1 }, { unique: true, partialFilterExpression: { order: { $exists: true } } });
partnerLedgerSchema.index({ lead: 1, kind: 1 }, { unique: true, partialFilterExpression: { lead: { $exists: true } } });

module.exports = mongoose.models.PartnerLedger || mongoose.model('PartnerLedger', partnerLedgerSchema);
module.exports.KINDS = KINDS;
