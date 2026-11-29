// src/models/order.model.js
// Đơn hàng iCards (16/11/2026): mở khoá mẫu thiệp trả phí, đặt dịch vụ của iCards. Trả bằng điểm ví và / hoặc chuyển khoản
// (nhân viên xác nhận đã nhận tiền). Khi đã thanh toán: mở khoá thiệp, ghi hoa hồng Đại sứ (trên phần tiền mặt),
// ghi phần chia của designer (trên DTT gồm cả phần điểm). Xem config/walletProgram.js.
// channel 'gmall' để dành cho tích hợp Gmall.com.vn sau này.
// Dùng chung collection với backend admin: bản ở icards-dashboard-backend-master phải giống hệt.
const mongoose = require('mongoose');
const W = require('../config/walletProgram');

const orderSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: W.ORDER_KIND_IDS, required: true },
    channel: { type: String, enum: W.CHANNEL_IDS, default: 'icards' },
    items: {
        type: [{
            _id: false,
            template: { type: mongoose.Schema.ObjectId, ref: 'InvitationTemplate' },
            invitation: { type: mongoose.Schema.ObjectId, ref: 'Invitation' },
            product: { type: mongoose.Schema.ObjectId, ref: 'Product' },
            title: String, unitPrice: Number, qty: Number, tier: String,
            senders: Number, // số người gửi tính trong đơn (mở khoá thiệp / thêm người gửi), 27/11/2026
        }],
        default: [],
    },
    subtotal: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    discountNote: { type: String, default: '' },
    payable: { type: Number, default: 0 },
    points: { type: Number, default: 0 },
    pointsValue: { type: Number, default: 0 },
    cashDue: { type: Number, default: 0 },
    cashPaid: { type: Number, default: 0 },
    attribution: {
        type: { type: String, enum: ['', 'dai-su', 'doi-tac'], default: '' },
        code: { type: String, default: '' },
        source: { type: String, enum: ['', 'dang-ky', 'nhap-tay', 'link'], default: '' },
        referral: { type: mongoose.Schema.ObjectId, ref: 'Referral' },
        partner: { type: mongoose.Schema.ObjectId, ref: 'Partner' },
    },
    status: { type: String, enum: W.ORDER_STATUS_IDS, default: 'cho-thanh-toan', index: true },
    history: { type: [{ _id: false, status: String, at: Date, by: String, note: String }], default: [] },
    spent: {
        ambassadorEntries: { type: [mongoose.Schema.ObjectId], default: [] },
        walletEntries: { type: [mongoose.Schema.ObjectId], default: [] },
    },
    commission: { ledger: { type: mongoose.Schema.ObjectId }, points: { type: Number, default: 0 } },
    designerShare: { ledger: { type: mongoose.Schema.ObjectId }, amount: { type: Number, default: 0 } },
    paidAt: { type: Date },
    paymentRef: { type: String, trim: true, maxlength: 120, default: '' }, // mã giao dịch ngân hàng
    confirmedBy: { type: mongoose.Schema.ObjectId, ref: 'User' },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    refundedAt: { type: Date },
    // Yêu cầu xuất hoá đơn điện tử (25/11/2026, P0): khách điền, kế toán xuất trên hệ thống hoá đơn rồi ghi số hoá đơn.
    invoice: {
        status: { type: String, enum: ['', 'cho-xuat', 'da-xuat'], default: '' },
        buyerType: { type: String, enum: ['ca-nhan', 'cong-ty'] },
        name: { type: String, trim: true, maxlength: 200 },
        taxCode: { type: String, trim: true, maxlength: 20 },
        address: { type: String, trim: true, maxlength: 300 },
        email: { type: String, trim: true, lowercase: true, maxlength: 120 },
        requestedAt: { type: Date },
        number: { type: String, trim: true, maxlength: 40 },
        issuedAt: { type: Date },
    },
    customerNote: { type: String, trim: true, maxlength: 1000, default: '' },
    adminNote: { type: String, trim: true, maxlength: 1000, default: '' },
}, { timestamps: true });

orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ 'items.invitation': 1 });
orderSchema.index({ 'invoice.status': 1 }, { sparse: true });

module.exports = mongoose.models.Order || mongoose.model('Order', orderSchema);
