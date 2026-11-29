// src/routes/partnerAdmin.routes.js — Quản trị Bán hàng cùng iCards / Designer / Đơn hàng / Ví điểm (16/11/2026)
// Gắn trong admin.routes.js sau protect + requireStaff + authorize('admin', 'marketing').
// Các thao tác liên quan tiền (xác nhận chuyển khoản, hoàn tiền, sổ đối soát, cộng điểm) chỉ dành cho admin.
const express = require('express');
const { authorize } = require('../middleware/auth.middleware');
const pc = require('../controllers/partnerAdmin.controller');
const oc = require('../controllers/orderAdmin.controller');

const adminOnly = authorize('admin');

const partners = express.Router();
partners.get('/', pc.list);
partners.get('/program', pc.program);
partners.get('/search', pc.search);
partners.get('/usage-bonus', pc.usageBonus);
partners.post('/usage-bonus', adminOnly, pc.usageBonus);
partners.get('/export/:what', adminOnly, pc.exportCsv);
partners.put('/ledger/:eid', adminOnly, pc.setLedgerStatus);
partners.get('/:id', pc.detail);
partners.put('/:id', pc.update);
partners.post('/:id/templates', pc.attachTemplate);
partners.post('/:id/products', pc.attachProduct);
partners.post('/:id/ledger', adminOnly, pc.addLedger);

const leads = express.Router();
leads.get('/', pc.leads);
leads.get('/:id', pc.lead);
leads.put('/:id', pc.updateLead);

const briefs = express.Router();
briefs.get('/', pc.briefs);
briefs.post('/', pc.createBrief);
briefs.put('/:id', pc.updateBrief);

const orders = express.Router();
orders.get('/', oc.list);
orders.get('/program', oc.program);
orders.get('/:id', oc.detail);
orders.put('/:id', oc.update);

const wallets = express.Router();
wallets.get('/', oc.wallets);
wallets.get('/:userId', oc.wallet);
wallets.post('/:userId/adjust', adminOnly, oc.adjust);

// Designer giai đoạn 1 (26/11/2026): mẫu designer tự gửi + mùa mẫu
const studio = require('../services/designerStudio.service');
const sHandle = fn => async (req, res, next) => {
    try { return res.json({ status: 'success', data: await fn(req) }); } catch (e) {
        if (e instanceof studio.StudioError) return res.status(e.status).json({ status: 'fail', message: e.message });
        return next(e);
    }
};
const submissions = express.Router();
submissions.get('/', sHandle(req => studio.adminList({ status: req.query.status })));
submissions.put('/:id', sHandle(req => studio.review(req.params.id, req.body || {}, req.user._id)));
submissions.get('/seasons/:sid', sHandle(req => studio.seasonRanking(req.params.sid)));
submissions.post('/seasons/:sid/prizes', adminOnly, sHandle(req => studio.recordSeasonPrizes(req.params.sid, req.user._id)));

// Gói đối tác B2B: lô mã kích hoạt (26/11/2026). Tạo / huỷ mã: chỉ admin (liên quan tiền)
const act = require('../services/activation.service');
const aHandle = fn => async (req, res, next) => {
    try { return res.json({ status: 'success', data: await fn(req) }); } catch (e) {
        if (e instanceof act.ActivationError) return res.status(e.status).json({ status: 'fail', message: e.message });
        if (e.name === 'CastError') return res.status(404).json({ status: 'fail', message: 'Không tìm thấy.' });
        return next(e);
    }
};
const codes = express.Router();
codes.get('/', aHandle(() => act.listBatches()));
codes.get('/quote', aHandle(req => act.batchQuote(req.query.qty, req.query.price)));
codes.post('/', adminOnly, aHandle(req => act.createBatch(req.body || {}, req.user._id)));
codes.post('/revoke', adminOnly, aHandle(req => act.revoke(req.body?.code, req.user._id)));
codes.get('/:batch/csv', async (req, res, next) => {
    try {
        if (!/^LO-\d{6}-[A-Z0-9]{4}$/.test(req.params.batch)) return res.status(400).json({ message: 'Mã lô không hợp lệ.' });
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${req.params.batch}.csv"`);
        return res.send(await act.batchCsv(req.params.batch));
    } catch (e) { return next(e); }
});

module.exports = { partners, leads, briefs, orders, wallets, submissions, codes };
