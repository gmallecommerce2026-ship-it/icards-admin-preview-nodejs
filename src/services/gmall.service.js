// src/services/gmall.service.js
// Liên kết sản phẩm Gmall (20/11/2026). Chủ web chọn Gmall = gmall.com.vn. File này GIỐNG HỆT ở 2 backend.
// Cổng sản phẩm của Gmall không cho trình duyệt của trang khác gọi thẳng (không có CORS), nên máy chủ iCards gọi thay:
// - backend admin: tìm sản phẩm để chèn vào bài viết, kiểm tra sản phẩm đã chèn còn bán không (/api/v1/admin/gmall)
// - backend web: mỗi đêm cập nhật tên, giá, ảnh của sản phẩm đã chèn và đánh dấu sản phẩm đã ngừng bán (cron/gmall.cron.js)
// Đổi địa chỉ qua .env: GMALL_SITE_URL (trang sản phẩm, mặc định https://gmall.com.vn), GMALL_API_URL (mặc định <GMALL_SITE_URL>/api).
// Cổng Gmall: GET /store/products?limit&page&sort=sales|newest&search=  ->  { data: [...], meta: { total, page, limit, last_page } }
//             GET /store/products/<id hoặc slug>                        ->  sản phẩm, hoặc 404 khi không còn
// Trang sản phẩm: <GMALL_SITE_URL>/product-details/<slug hoặc id>

const DEFAULT_SITE = 'https://gmall.com.vn';
const TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 60 * 1000;
const CACHE_MAX = 300;
const MAX_LIMIT = 40;
const MAX_CHECK = 60;
const SORTS = ['sales', 'newest'];
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,199}$/;
const UNAVAILABLE = 'Chưa kết nối được Gmall. Bạn thử lại sau ít phút.';

const trimSlash = (s) => String(s || '').trim().replace(/\/+$/, '');
const siteUrl = () => trimSlash(process.env.GMALL_SITE_URL) || DEFAULT_SITE;
const apiUrl = () => trimSlash(process.env.GMALL_API_URL) || `${siteUrl()}/api`;

class GmallError extends Error {
    constructor(message = UNAVAILABLE, status = 502) {
        super(message);
        this.name = 'GmallError';
        this.status = status;
        this.statusCode = status;
        this.isOperational = true;
    }
}

/** Trang sản phẩm trên Gmall (ưu tiên slug, không có thì id) */
const productUrl = (p) => {
    const key = p && (p.slug || p.id);
    return key ? `${siteUrl()}/product-details/${encodeURIComponent(key)}` : siteUrl();
};

const isProductKey = (k) => KEY_RE.test(String(k || ''));
const toPrice = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };
const firstImage = (images) => {
    if (!Array.isArray(images)) return '';
    for (const im of images) {
        const u = typeof im === 'string' ? im : im && im.url;
        if (u && /^https?:\/\//i.test(u)) return String(u);
    }
    return '';
};

/**
 * Sản phẩm Gmall -> dạng iCards lưu trong bài viết:
 * { id, name, price, originalPrice, image, slug, url, available, inStock }
 * available = Gmall còn bán (status ACTIVE; danh sách tìm kiếm chỉ có sản phẩm đang bán nên không ghi status).
 */
const normalizeProduct = (raw) => {
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    const status = raw.status ? String(raw.status).toUpperCase() : 'ACTIVE';
    const stock = raw.stock === undefined || raw.stock === null || raw.stock === '' ? null : Number(raw.stock);
    const p = {
        id: String(raw.id),
        name: String(raw.name || raw.title || '').replace(/\s+/g, ' ').trim().slice(0, 300),
        price: toPrice(raw.price),
        originalPrice: toPrice(raw.originalPrice),
        image: firstImage(raw.images) || (/^https?:\/\//i.test(String(raw.thumbnail || '')) ? String(raw.thumbnail) : ''),
        slug: isProductKey(raw.slug) ? String(raw.slug) : '',
    };
    if (p.originalPrice <= p.price) p.originalPrice = 0;
    p.url = productUrl(p);
    p.available = status === 'ACTIVE';
    p.inStock = stock === null || !Number.isFinite(stock) || stock > 0;
    return p;
};

/**
 * Dữ liệu sản phẩm Gmall gửi lên khi lưu bài (khối chèn "Sản phẩm Gmall") -> chỉ giữ trường cần, link luôn dựng từ GMALL_SITE_URL.
 * Không có id hợp lệ -> null (khối bị bỏ khi lưu).
 */
const cleanGmallData = (d) => {
    if (!d || typeof d !== 'object' || !isProductKey(d.id)) return null;
    const p = {
        id: String(d.id),
        name: String(d.name || '').replace(/\s+/g, ' ').trim().slice(0, 300),
        price: toPrice(d.price),
        originalPrice: toPrice(d.originalPrice),
        image: /^https?:\/\//i.test(String(d.image || '')) ? String(d.image).slice(0, 1000) : '',
        slug: isProductKey(d.slug) ? String(d.slug) : '',
        available: d.available !== false,
    };
    if (p.originalPrice <= p.price) p.originalPrice = 0;
    p.url = productUrl(p);
    if (d.checkedAt && !Number.isNaN(new Date(d.checkedAt).getTime())) p.checkedAt = new Date(d.checkedAt).toISOString();
    return p;
};

// Bộ nhớ đệm ngắn: admin gõ tìm nhiều lần, cron kiểm tra nhiều bài cùng một sản phẩm
const cache = new Map();
const cached = async (key, load) => {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
    const value = await load();
    cache.delete(key);
    cache.set(key, { at: Date.now(), value });
    while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return value;
};
const clearCache = () => cache.clear();

/** GET cổng Gmall. Trả { notFound: true } khi Gmall báo không có (400/404/410); lỗi mạng / 5xx -> GmallError */
const getJson = async (path) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
        const res = await fetch(`${apiUrl()}${path}`, {
            headers: { Accept: 'application/json', 'User-Agent': 'iCards-Gmall-Link/1.0' },
            signal: ctrl.signal,
        });
        if ([400, 404, 410].includes(res.status)) return { notFound: true };
        if (!res.ok) throw new GmallError();
        return { body: await res.json() };
    } catch (e) {
        if (e instanceof GmallError) throw e;
        throw new GmallError();
    } finally {
        clearTimeout(timer);
    }
};

/** Tìm sản phẩm: { items, page, total, lastPage, hasMore } */
const searchProducts = async ({ search, page, limit, sort } = {}) => {
    const pg = Math.max(1, Math.min(500, parseInt(page, 10) || 1));
    const lim = Math.max(1, Math.min(MAX_LIMIT, parseInt(limit, 10) || 20));
    const q = new URLSearchParams({ limit: String(lim), page: String(pg), sort: SORTS.includes(sort) ? sort : 'sales' });
    const s = String(search || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (s) q.set('search', s);
    const r = await cached(`list:${q}`, () => getJson(`/store/products?${q}`));
    const body = (r && r.body) || {};
    const items = (Array.isArray(body.data) ? body.data : []).map(normalizeProduct).filter(Boolean);
    const meta = body.meta || {};
    const lastPage = Math.max(1, parseInt(meta.last_page, 10) || 1);
    return { items, page: pg, total: parseInt(meta.total, 10) || items.length, lastPage, hasMore: pg < lastPage };
};

/** Một sản phẩm theo id hoặc slug; null khi Gmall không còn sản phẩm này */
const getProduct = async (key) => {
    if (!isProductKey(key)) return null;
    const r = await cached(`one:${key}`, () => getJson(`/store/products/${encodeURIComponent(key)}`));
    if (!r || r.notFound) return null;
    const raw = r.body && r.body.data && r.body.data.id ? r.body.data : r.body;
    return normalizeProduct(raw);
};

/**
 * Kiểm tra nhiều sản phẩm (tối đa 60, 4 yêu cầu cùng lúc):
 * { found: { key: sản phẩm }, missing: [key...], failed: [key...] }  (failed = chưa kết nối được, không kết luận)
 */
const checkProducts = async (keys) => {
    const list = [...new Set((keys || []).map(String).filter(isProductKey))].slice(0, MAX_CHECK);
    const out = { found: {}, missing: [], failed: [] };
    let i = 0;
    const worker = async () => {
        while (i < list.length) {
            const key = list[i];
            i += 1;
            try {
                const p = await getProduct(key);
                if (p) out.found[key] = p; else out.missing.push(key);
            } catch (e) {
                out.failed.push(key);
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(4, list.length) }, worker));
    return out;
};

module.exports = {
    siteUrl, apiUrl, productUrl, normalizeProduct, cleanGmallData, searchProducts, getProduct, checkProducts, isProductKey, clearCache,
    GmallError, UNAVAILABLE, MAX_CHECK,
};
