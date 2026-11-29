// src/routes/gmall.routes.js — sản phẩm Gmall cho trang admin (20/11/2026)
// Gắn ở /api/v1/admin/gmall (cần đăng nhập admin hoặc marketing, xem admin.routes.js).
// Trình duyệt không gọi thẳng được cổng Gmall (không có CORS), nên trang admin gọi qua đây.
//   GET /products?search=&page=&limit=&sort=sales|newest   tìm sản phẩm để chèn vào bài viết
//   GET /products/:key                                      một sản phẩm theo id hoặc slug (404 = không còn bán)
//   GET /check?ids=a,b,c                                    kiểm tra nhiều sản phẩm đã chèn (tối đa 60)
const express = require('express');
const gmall = require('../services/gmall.service');

const router = express.Router();

const fail = (res, e) => {
    const status = e && e.status ? e.status : 502;
    res.status(status).json({ success: false, message: (e && e.isOperational && e.message) || gmall.UNAVAILABLE });
};

router.get('/products', async (req, res) => {
    try {
        const r = await gmall.searchProducts({ search: req.query.search ?? req.query.q, page: req.query.page, limit: req.query.limit, sort: req.query.sort });
        res.json({ success: true, data: r.items, meta: { page: r.page, total: r.total, lastPage: r.lastPage, hasMore: r.hasMore }, site: gmall.siteUrl() });
    } catch (e) { fail(res, e); }
});

router.get('/products/:key', async (req, res) => {
    try {
        const p = await gmall.getProduct(req.params.key);
        if (!p) return res.status(404).json({ success: false, message: 'Sản phẩm này không còn trên Gmall.' });
        res.json({ success: true, data: p });
    } catch (e) { fail(res, e); }
});

router.get('/check', async (req, res) => {
    try {
        const ids = String(req.query.ids || '').split(',').map(s => s.trim()).filter(Boolean);
        if (!ids.length) return res.json({ success: true, data: { found: {}, missing: [], failed: [] } });
        if (ids.length > gmall.MAX_CHECK) return res.status(400).json({ success: false, message: `Kiểm tra tối đa ${gmall.MAX_CHECK} sản phẩm một lần.` });
        res.json({ success: true, data: await gmall.checkProducts(ids) });
    } catch (e) { fail(res, e); }
});

module.exports = router;
