const mongoose = require('mongoose');
const { slugify } = require('../utils/slugify');

const invitationTemplateSchema = new mongoose.Schema({
    category: { type: String, required: true },
    group: { type: String, required: true },
    type: { type: String, required: true },
    title: { type: String, required: true, unique: true },
    imgSrc: { type: String, required: true },
    thumbnailBackgroundSrc: { type: String, default: '' },
    slug: { type: String, unique: true },
    description: { type: String, default: '' },
    templateData: { type: mongoose.Schema.Types.Mixed },
    previewDetails: { type: Object, default: null },
    // Giá mẫu thiệp: price = giá bán sau giảm (0 = Miễn phí), originalPrice = giá niêm yết (hiện gạch ngang nếu lớn hơn price)
    price: { type: Number, min: 0, default: 0 },
    originalPrice: { type: Number, min: 0, default: 0 },
    // Cấp độ thiệp (14/11/2026): free | standard | premium | luxury | royal | bespoke; '' = chưa xếp (suy từ giá).
    // Bảng cấp + giá đề xuất: src/config/ambassadorProgram.js. Admin xếp ở trang "Đại sứ thương hiệu" > "Cấp độ & giá thiệp".
    tier: { type: String, enum: ['', 'free', 'standard', 'premium', 'luxury', 'royal', 'bespoke'], default: '' },
    // Chuẩn hoá danh mục theo Menu đầu trang (18/11/2026, scripts/chuan-hoa-danh-muc-mau.js): nhãn phong cách cũ
    // ("Sang Trọng", "Hiện Đại", "Cổ Điển"...) từng nằm ở ô Loại chuyển sang styleTags; nhãn cũ giữ ở legacyTaxonomy để đối chiếu.
    styleTags: { type: [String], default: undefined },
    legacyTaxonomy: { category: { type: String }, group: { type: String }, type: { type: String } },
    // Designer bên ngoài (16/11/2026, Chương trình Designer iCards): mẫu ký gửi / đặt hàng ghi tên tác giả và chia doanh thu.
    // designer trỏ tới Partner (kind 'designer'), KHÔNG phải tài khoản nhân viên. licenseType '' = mẫu iCards tự làm.
    // sharePct: tỷ lệ chia riêng của mẫu (vd % DTT của mẫu đặt hàng kiểu lai); null = theo cấp designer.
    designer: { type: mongoose.Schema.ObjectId, ref: 'Partner', index: true },
    licenseType: { type: String, enum: ['', 'khong-doc-quyen', 'doc-quyen', 'dat-hang-lai', 'mua-dut'], default: '' },
    sharePct: { type: Number, min: 0, max: 0.8, default: null },
    licenseFrom: { type: Date },
    sourceDeclaration: { type: String, trim: true, maxlength: 2000, default: '' }, // Bảng kê tài nguyên
    aiDeclaration: { type: String, trim: true, maxlength: 500, default: '' },
    // Designer giai đoạn 1 (26/11/2026): mùa mẫu (partnerProgram SEASONS) + bản gửi duyệt tạo ra mẫu này
    season: { type: String, default: '' },
    submission: { type: mongoose.Schema.ObjectId, ref: 'TemplateSubmission' },
    views: { type: Number, default: 0 },
    // Lượt thả tim (backend công khai ghi, 09/11/2026); khai báo ở đây để 2 model giống nhau (19/11/2026)
    likes: { type: Number, default: 0, min: 0 },
    displayOrder: { 
        type: Number, 
        default: 0 
    },
    isActive: { 
        type: Boolean, 
        default: false 
    },
    loveGiftsButton: {
        type: {
            text: String,
            link: String,
            isEnabled: Boolean
        },
        default: null
    },
    occasionSectionId: {
        type: String,
        default: null, // null nghĩa là thiệp vãng lai, không nằm trong khối đặc biệt nào ngoài trang chủ
        index: true    // Đánh index để tối ưu tốc độ truy vấn tốc độ cao ngoài trang chủ khi hệ thống phình to
    }
}, { timestamps: true }); // 19/11/2026: giống backend công khai, sửa mẫu ở admin cập nhật updatedAt (sitemap dùng ngày này)

invitationTemplateSchema.index({ category: 1, group: 1, type: 1 }); // giống backend công khai

invitationTemplateSchema.pre('save', async function() {
    if (this.isModified('title') || !this.slug) {
        // Slug chuẩn tiếng Việt, không trùng (thêm -2, -3...). Trước đây "Thiệp chúc mừng" -> "thip-chc-mng"
        const base = slugify(this.title) || 'mau-thiep';
        let candidate = base;
        let suffix = 2;
        while (await this.constructor.exists({ slug: candidate, _id: { $ne: this._id } })) {
            candidate = `${base}-${suffix}`;
            suffix += 1;
        }
        this.slug = candidate;
    }
});

const InvitationTemplate = mongoose.model('InvitationTemplate', invitationTemplateSchema);
module.exports = InvitationTemplate;
