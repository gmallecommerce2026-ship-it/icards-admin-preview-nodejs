// src/models/templateSubmission.model.js — Mẫu designer tự gửi duyệt (26/11/2026, Designer iCards giai đoạn 1)
// Designer dựng thiệp trên trình thiết kế iCards -> gửi duyệt. Bản gửi được chụp lại (sửa thiệp sau đó không đổi bản gửi).
// Admin duyệt -> tạo mẫu thiệp (ẩn, chờ kiểm tra ảnh bìa và giá) gắn tên designer, loại cấp phép ký gửi.
// Dùng chung collection với backend admin: bản ở icards-dashboard-backend-master phải giống hệt.
const mongoose = require('mongoose');
const P = require('../config/partnerProgram');

const templateSubmissionSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true },              // MG-XXXXXX
    partner: { type: mongoose.Schema.ObjectId, ref: 'Partner', required: true, index: true },
    user: { type: mongoose.Schema.ObjectId, ref: 'User', required: true },
    invitation: { type: mongoose.Schema.ObjectId, ref: 'Invitation' }, // thiệp nguồn của designer
    season: { type: String, default: '' },                             // mùa mẫu (partnerProgram SEASONS), '' = gửi thường
    title: { type: String, required: true, trim: true, maxlength: 120 },
    occasion: { type: String, trim: true, maxlength: 80, default: '' }, // nhóm mẫu (vd Thiệp mời cưới)
    styleNote: { type: String, trim: true, maxlength: 500, default: '' },
    tier: { type: String, enum: P.SUBMISSION_RULES.tiers, default: 'standard' },
    licenseType: { type: String, enum: P.SUBMISSION_RULES.licenseTypes, default: 'khong-doc-quyen' },
    sourceDeclaration: { type: String, trim: true, maxlength: 2000, required: true }, // bảng kê tài nguyên
    aiDeclaration: { type: String, trim: true, maxlength: 500, default: '' },         // '' = không dùng AI
    originalConfirmed: { type: Boolean, default: false },              // cam kết tự sáng tác / có quyền dùng tài nguyên
    snapshot: {
        width: Number, height: Number,
        pages: { type: mongoose.Schema.Types.Mixed },
        design: { type: mongoose.Schema.Types.Mixed },
        settings: { type: mongoose.Schema.Types.Mixed },
        previewImage: { type: String, default: '' },
    },
    status: { type: String, enum: P.SUBMISSION_STATUS_IDS, default: 'cho-duyet', index: true },
    score: { type: Number, min: 0, max: 100 },                         // thang 100 điểm (mục 5.9)
    reviewNote: { type: String, trim: true, maxlength: 1000, default: '' },
    reviewedBy: { type: mongoose.Schema.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    template: { type: mongoose.Schema.ObjectId, ref: 'InvitationTemplate' }, // mẫu tạo ra khi duyệt
    history: { type: [{ _id: false, status: String, at: Date, by: String, note: String }], default: [] },
}, { timestamps: true });

templateSubmissionSchema.index({ partner: 1, createdAt: -1 });

module.exports = mongoose.model('TemplateSubmission', templateSubmissionSchema);
