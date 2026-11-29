// src/routes/ambassador.routes.js — Quản trị Chương trình Đại sứ iCards (xem controllers/ambassador.controller.js)
// Gắn trong admin.routes.js sau protect + requireStaff + authorize('admin', 'marketing').
// Thao tác liên quan điểm, đơn hàng và giá thiệp chỉ dành cho admin.
const express = require('express');
const router = express.Router();
const c = require('../controllers/ambassador.controller');
const { authorize } = require('../middleware/auth.middleware');

const adminOnly = authorize('admin');

router.get('/', c.list);
router.get('/program', c.program);
router.post('/evaluate', c.evaluateAll);
router.get('/template-tiers', c.templateTiers);
router.put('/template-tiers', adminOnly, c.setTemplateTiers);
router.put('/referrals/:rid', c.updateReferral);
router.post('/referrals/:rid/order', adminOnly, c.recordOrder);
router.put('/ledger/:eid', adminOnly, c.setEntryStatus);
router.get('/:id', c.detail);
router.put('/:id', c.update);
router.delete('/:id', c.remove);
router.post('/:id/ledger', adminOnly, c.addEntry);

module.exports = router;
