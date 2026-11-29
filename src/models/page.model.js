// TrainData/AdminBE/models/page.model.js
const mongoose = require('mongoose');
const { slugify } = require('../utils/slugify');

// Schema cho các khối nội dung
// const contentBlockSchema = new mongoose.Schema({
//     type: {
//         type: String,
//         required: true,
//         enum: ['text', 'image'],
//     },
//     content: { 
//         type: mongoose.Schema.Types.Mixed,
//         default: '' 
//     },
//     alt: {
//         type: String
//     },
// }, { _id: true });
const injectedBlockSchema = new mongoose.Schema({
    type: { 
        type: String, 
        required: true,
        enum: ['product', 'banner', 'gmall-product']
    },
    position: { 
        type: Number, 
        required: true,
        default: 1,
        description: 'Vị trí chèn (Ví dụ: 2 = chèn sau đoạn văn thứ 2)'
    },
    // Dữ liệu nếu type là 'product'
    productId: { 
        type: mongoose.Schema.ObjectId, 
        ref: 'Product',
        default: null
    },
    // Dữ liệu nếu type là 'banner'
    bannerImg: { type: String, default: '' },
    bannerLink: { type: String, default: '' },
    gmallData: {
        type: mongoose.Schema.Types.Mixed, // Dùng Mixed để lưu nguyên cục JSON { id, name, price, image, slug }
        default: null
    }
}, { _id: true });
const pageSchema = new mongoose.Schema({
    title: {
        type: String,
        required: [true, 'Tiêu đề trang là bắt buộc.'],
        trim: true,
    },
    slug: {
        type: String,
        required: [true, 'Đường dẫn (slug) là bắt buộc.'],
        unique: true,
        trim: true,
        lowercase: true,
    },
    content: {
        type: mongoose.Schema.Types.Mixed,
        default: '',
    },
    isBlog: {
        type: Boolean,
        default: false,
        index: true,
    },
    injectedBlocks: [injectedBlockSchema],
    category: {
        type: mongoose.Schema.ObjectId,
        ref: 'PageCategory'
    },
    topics: [{
        type: mongoose.Schema.ObjectId,
        ref: 'Topic'
    }],
    relatedProducts: [{
        type: mongoose.Schema.ObjectId,
        ref: 'Product' 
    }],
    // Mẫu thiệp gắn với bài (backend công khai dùng, 19/11/2026: khai báo ở đây để 2 model giống nhau)
    relatedTemplate: {
        type: mongoose.Schema.ObjectId,
        ref: 'InvitationTemplate',
        default: null
    },
    seo: {
        metaTitle: { type: String, trim: true },
        metaDescription: { type: String, trim: true },
        keywords: { type: String, trim: true },
        canonicalUrl: { type: String, trim: true }
    },
    isPublished: {
        type: Boolean,
        default: false,
        index: true,
    },
    author: {
        type: mongoose.Schema.ObjectId,
        ref: 'User'
    },
    order: {
        type: Number,
        default: 0
    },
    thumbnail: {
        type: String,
        default: null 
    },
    summary: {
        type: String, 
        trim: true,
        maxLength: 500 
    },
}, { timestamps: true });

// Pre-save hook
pageSchema.pre('save', async function(next) {
    if (!this.slug) {
        this.slug = slugify(this.title);
    }
    if (this.isNew) {
        const highestOrderPage = await this.constructor.findOne().sort('-order');
        this.order = (highestOrderPage && typeof highestOrderPage.order === 'number') ? highestOrderPage.order + 1 : 1;
    }
    next();
});

// Populate hook
pageSchema.pre(/^find/, function(next) {
    this.populate('author', 'name')
        .populate('category', 'name slug')
        .populate('topics', 'name slug');
    next();
});

const Page = mongoose.model('Page', pageSchema);
// === SỬA TẠI ĐÂY: Export trực tiếp Model thay vì object ===
module.exports = Page;