// AdminTrainData/AdminBE/routes/admin.routes.js
const express = require('express');
const router = express.Router();
const { protect, authorize, requireStaff } = require('../middleware/auth.middleware');
const { handleBatchUpload } = require('../controllers/asset.controller');

// Import controllers
const adminController = require('../controllers/admin.controller');
const reviewController = require('../controllers/review.controller');
const productController = require('../controllers/product.controller');
const templateController = require('../controllers/invitationTemplate.controller');
const userController = require('../controllers/user.controller');
const { templateBulkAction, productBulkAction } = require('../controllers/bulkAction.controller');
// Import page routes
const pageRoutes = require('./page.routes'); 
const fontRoutes = require('./font.routes');
const designAssetRoutes = require('./designAsset.routes');

const pageCategoryRoutes = require('./pageCategory.routes');
const topicRoutes = require('./topic.routes');
const templateBlockRoutes = require('./templateBlock.routes');
const ambassadorRoutes = require('./ambassador.routes');

const { upload, resizeImage, uploadImageToCloudflare } = require('../middleware/upload.middleware');
const { validateProduct } = require('../utils/validators');


router.use(protect);
// ===== BẢO VỆ TẤT CẢ CÁC ROUTE BÊN DƯỚI =====
// Bảng users dùng chung với icards.com.vn: tài khoản khách hàng (role 'user') đăng nhập được
// nhưng không được dùng bất kỳ API quản trị nào. Từng nhóm route bên dưới còn giới hạn vai trò riêng.
router.use(requireStaff);

router.get('/users/me', userController.getMe);
// === Dashboard ===
router.get('/dashboard', adminController.getDashboardData);
// === Quản lý người dùng: chỉ admin (trước đây mọi tài khoản đăng nhập đều xem/sửa/xóa được, kể cả tự nâng quyền) ===
router.route('/users')
    .get(authorize('admin'), userController.getUsers)
    .post(authorize('admin'), userController.createUser);
router.route('/users/:id')
    .get(authorize('admin'), userController.getUser)
    .put(authorize('admin'), userController.updateUser)
    .delete(authorize('admin'), userController.deleteUser);


const productUpload = upload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'images', maxCount: 10 }
]);


// === Product Management ===
router.route('/products')
    .get(authorize('admin', 'designer'), productController.getProducts)
    .post(
        authorize('admin', 'designer'),
        productUpload,
        resizeImage,
        uploadImageToCloudflare,
        validateProduct,
        productController.createProduct
    );

// Chọn nhiều sản phẩm: di chuyển danh mục / xoá (đặt trước route /products/:id)
router.post('/products/bulk-action', authorize('admin', 'designer'), productBulkAction);

router.route('/products/:id')
    .put(
        authorize('admin', 'designer'),
        productUpload,
        resizeImage,
        uploadImageToCloudflare,
        validateProduct,
        productController.updateProduct
    )
    .delete(authorize('admin', 'designer'), productController.deleteProduct);


// === Template Management ===
router.get('/templates', authorize('admin', 'marketing', 'designer'), templateController.getInvitationTemplates);
router.get('/templates/categories', authorize('admin', 'marketing', 'designer'), templateController.getTemplateCategories);
router.get('/templates/types', authorize('admin', 'marketing', 'designer'), templateController.getTemplateTypesForCategory);
router.get('/templates/groups', authorize('admin', 'marketing', 'designer'), templateController.getTemplateGroups); // Route này phải nằm ở đây
router.post('/templates/bulk-import', 
    authorize('admin', 'marketing', 'designer'), 
    upload.single('file'), // Thêm middleware xử lý file tại đây
    templateController.bulkCreateTemplates
);
router.post('/templates', authorize('admin', 'marketing', 'designer'), upload.any(), templateController.createTemplate);
router.post('/templates/reorder', authorize('admin', 'marketing', 'designer'), templateController.reorderTemplates);
router.delete('/templates/bulk-delete-by-filter', authorize('admin', 'designer'), templateController.bulkDeleteTemplatesByFilter);
// Chọn nhiều mẫu thiệp: di chuyển danh mục / xoá / bật tắt hiển thị
router.post('/templates/bulk-action', authorize('admin', 'designer'), templateBulkAction);
router.post('/assets/upload-batch', authorize('admin', 'designer'), upload.any(), handleBatchUpload);

// ROUTE ĐỘNG (KHÁI QUÁT) ĐƯỢC ĐẶT Ở SAU CÙNG
router.get('/templates/:id', authorize('admin', 'designer'), templateController.getTemplateById); // Route này phải nằm sau các route tĩnh ở trên
router.put('/templates/:id', authorize('admin', 'designer'), upload.any(), resizeImage, uploadImageToCloudflare, templateController.updateTemplate);
router.delete('/templates/:id', authorize('admin', 'designer'), templateController.deleteTemplate);

// --- Gắn các route quản lý trang vào đây ---
router.use('/pages', authorize('admin', 'marketing'), pageRoutes);
router.use('/topics', authorize('admin', 'marketing'), topicRoutes);
router.use('/fonts', authorize('admin', 'designer'), fontRoutes);

// === BẮT ĐẦU SỬA LỖI: GẮN ROUTE CHO PAGE CATEGORY ===
// Route này sẽ xử lý các request tới /api/v1/admin/page-categories
router.use('/page-categories', authorize('admin', 'marketing'), pageCategoryRoutes);
// === KẾT THÚC SỬA LỖI ===

// === Khối mẫu thiệp trang chủ (/collection/...) ===
router.use('/template-blocks', templateBlockRoutes);

// === Settings & SEO ===
// === Đánh giá của khách (trang chủ) ===
router.get('/reviews', authorize('admin', 'marketing'), reviewController.getReviews);
router.put('/reviews/:id', authorize('admin', 'marketing'), reviewController.updateReviewStatus);
router.delete('/reviews/:id', authorize('admin', 'marketing'), reviewController.deleteReview);

// === Chương trình Đại sứ thương hiệu (14/11/2026) ===
router.use('/ambassadors', authorize('admin', 'marketing'), ambassadorRoutes);

// === Bán hàng cùng iCards, Designer iCards, Đơn hàng, Ví điểm (16/11/2026) ===
const partnerAdmin = require('./partnerAdmin.routes');
router.use('/partners', authorize('admin', 'marketing'), partnerAdmin.partners);
router.use('/leads', authorize('admin', 'marketing'), partnerAdmin.leads);
router.use('/briefs', authorize('admin', 'marketing'), partnerAdmin.briefs);
router.use('/orders', authorize('admin', 'marketing'), partnerAdmin.orders);
router.use('/wallets', authorize('admin', 'marketing'), partnerAdmin.wallets);
router.use('/template-submissions', authorize('admin', 'marketing'), partnerAdmin.submissions); // mẫu designer gửi (26/11/2026)
router.use('/activation-codes', authorize('admin', 'marketing'), partnerAdmin.codes); // mã kích hoạt gói đối tác B2B (26/11/2026)

// === Yêu cầu dịch vụ làm hộ của iCards (/dich-vu, 25/11/2026) ===
const serviceRequestAdmin = require('../controllers/serviceRequestAdmin.controller');
router.get('/service-requests/catalog', authorize('admin', 'marketing'), serviceRequestAdmin.catalog);
router.get('/service-requests', authorize('admin', 'marketing'), serviceRequestAdmin.list);
router.put('/service-requests/:id', authorize('admin', 'marketing'), serviceRequestAdmin.update);
// Tên miền riêng của trang web cưới (27/11/2026): chỉ admin gắn / gỡ
router.put('/invitations/:id/custom-domain', authorize('admin'), require('../controllers/customDomainAdmin.controller').setCustomDomain);

// === Phễu khách hàng + lỗi giao diện (25/11/2026) ===
const insight = require('../controllers/insight.controller');
router.get('/insights/funnel', authorize('admin', 'marketing'), insight.funnel);
router.get('/insights/client-errors', authorize('admin', 'marketing'), insight.clientErrors);
router.delete('/insights/client-errors/:id', authorize('admin'), insight.clearClientError);

// === Sản phẩm Gmall (gmall.com.vn) để chèn vào bài viết (20/11/2026) ===
router.use('/gmall', authorize('admin', 'marketing'), require('./gmall.routes'));

router.get('/settings', authorize('admin', 'marketing'), adminController.getSettings);
router.put('/settings', authorize('admin', 'marketing'), upload.any(), adminController.updateSettings);


module.exports = router;