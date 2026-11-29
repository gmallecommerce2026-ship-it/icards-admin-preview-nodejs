// TrainData/AdminBE/models/font.model.js
const mongoose = require('mongoose');

const fontSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Tên font là bắt buộc.'],
        trim: true,
        unique: true
    },
    // URL của file font được lưu trên R2 Storage
    url: {
        type: String,
        required: [true, 'Đường dẫn file font là bắt buộc.']
    },
    // (Tùy chọn) Phân loại font, vd: 'Serif', 'Sans-serif', 'Script'
    category: {
        type: String,
        trim: true,
        // Nhóm font theo thư viện font iCards (13/11/2026); 'General' giữ cho font tải lên không chọn nhóm
        enum: ['cuoi-mem-mai', 'viet-tay', 'toi-gian-hien-dai', 'co-dien-sang-trong', 'cung-cap-manh-me', 'de-thuong-sinh-nhat', 'noi-dung-tieng-viet', 'General'],
        default: 'General'
    },
    // (Tùy chọn) Chỉ định font này có sẵn cho người dùng không
    isActive: {
        type: Boolean,
        default: true
    }
}, { timestamps: true });

const Font = mongoose.model('Font', fontSchema);

module.exports = Font;