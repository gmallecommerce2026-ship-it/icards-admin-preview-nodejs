const mongoose = require('mongoose');

const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    password: { type: String, required: true, select: false }, // Ẩn password khi query
    role: { type: String, enum: ['user', 'admin', 'designer', 'marketing'], default: 'user' },
    firstName: { type: String, default: '' },
    lastName: { type: String, default: '' },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    // Ảnh đại diện trung tính (giống backend công khai); trước đây mọi tài khoản dùng chung ảnh một người thật từ pravatar.cc
    avatar: { type: String, default: 'https://icards.com.vn/default-avatar.svg' },
    googleId: { type: String },
    facebookId: { type: String },
    zaloId: { type: String }, // đăng nhập bằng Zalo (26/11/2026)
    passwordResetToken: { type: String },
    passwordResetExpires: { type: Date },
    emailVerified: { type: Boolean }, // 18/11/2026: false = chưa xác minh email (đăng ký sau ngày này); không có = tài khoản cũ
    // Giống backend công khai (19/11/2026): ảnh và font khách tải lên, mã xác minh email. Admin không sửa các trường này.
    personalImages: [{
        url: { type: String, required: true },
        cfKey: { type: String, required: true },
        uploadedAt: { type: Date, default: Date.now }
    }],
    personalFonts: [{
        name: { type: String, required: true },
        url: { type: String, required: true },
        cfKey: { type: String, required: true },
        format: { type: String },
        uploadedAt: { type: Date, default: Date.now }
    }],
    emailVerifyToken: { type: String, select: false },
    emailVerifyExpires: { type: Date, select: false },
    // Đăng ký từ chân trang thiệp "Tạo thiệp như thế này" (25/11/2026, P0): thiệp nào đã đưa người này tới iCards.
    // GIỮ GIỐNG HỆT ở model user của 2 backend.
    signupFrom: {
        kind: { type: String, enum: ['', 'thiep'] },
        invitation: { type: mongoose.Schema.ObjectId, ref: 'Invitation' },
        template: { type: mongoose.Schema.ObjectId, ref: 'InvitationTemplate' },
        at: { type: Date },
    },
}, { timestamps: true });

// Chỉ mục (kiểm tra database 19/11/2026): đăng nhập Google / Facebook, link xác minh email, link đặt lại mật khẩu, thống kê theo ngày.
// GIỮ GIỐNG HỆT ở model user của 2 backend.
userSchema.index({ googleId: 1 }, { sparse: true });
userSchema.index({ facebookId: 1 }, { sparse: true });
userSchema.index({ zaloId: 1 }, { sparse: true });
userSchema.index({ emailVerifyToken: 1 }, { sparse: true });
userSchema.index({ passwordResetToken: 1 }, { sparse: true });
userSchema.index({ createdAt: -1 });
userSchema.index({ 'signupFrom.invitation': 1 }, { sparse: true });

// Hash password trước khi lưu
userSchema.pre('save', async function(next) {
    if (!this.isModified('password')) return next();
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

userSchema.methods.createPasswordResetToken = function() {
    const resetToken = crypto.randomBytes(32).toString('hex');

    this.passwordResetToken = crypto
        .createHash('sha256')
        .update(resetToken)
        .digest('hex');

    // Token có hiệu lực trong 10 phút
    this.passwordResetExpires = Date.now() + 10 * 60 * 1000; 

    return resetToken; // Trả về token chưa hash để gửi cho user
};

const User = mongoose.model('User', userSchema);
module.exports = User;