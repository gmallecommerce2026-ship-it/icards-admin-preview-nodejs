# Cập nhật 27/11/2026 (15): bảng giá mới, gắn tên miền riêng

## Deploy
Không thêm gói. Khởi động lại. File dùng chung phải giống hệt bản backend công khai: `config/walletProgram.js`, `services/walletCore.js`, `models/order.model.js`, `services/activationCore.js`, `config/serviceCatalog.js`, `services/designerStudio.js`.

## Thay đổi
- Giá 199.000đ mọi thiệp + 50.000đ / người gửi (file dùng chung, xem CAP_NHAT backend công khai). Đơn loại mới "Thêm người gửi": xác nhận thì cộng `unlock.senders`, hoàn tiền thì trừ lại.
- `PUT /api/v1/admin/invitations/:id/custom-domain { domain, active }` (chỉ admin, `controllers/customDomainAdmin.controller.js`): chuẩn hoá tên miền (bỏ https, www, đường dẫn), không nhận tên miền của web, trùng thiệp khác → 409, `domain` rỗng = gỡ. Ghi thẳng `website.customDomain*` vào collection thiệp.
- Danh mục dịch vụ có 2 dịch vụ báo giá: in thiệp giấy, tên miền riêng.

# Cập nhật 26/11/2026 (13): mẫu designer gửi, mùa mẫu, mã kích hoạt gói đối tác

## Deploy
Không thêm gói. Khởi động lại. File dùng chung phải giống hệt bản backend công khai: `config/partnerProgram.js`, `config/walletProgram.js`, `models/partnerLedger.model.js`, `models/templateSubmission.model.js`, `models/activationCode.model.js`, `services/partnerCore.js`, `services/designerStudio.js` + `.service.js`, `services/activationCore.js` + `activation.service.js`, `services/walletCore.js` (`5_kiem-thu/p1-moi.js`, `p2-moi.js` kiểm tra).

## Thay đổi
- `/api/v1/admin/template-submissions`: danh sách, duyệt (≥ 70 điểm → tạo mẫu ẨN gắn designer, cấp phép ký gửi, mùa, giá), yêu cầu sửa / từ chối (bắt buộc ghi lý do); `/seasons/:sid` bảng xếp hạng mùa, `/seasons/:sid/prizes` ghi thưởng mùa (chỉ admin, không ghi trùng).
- `/api/v1/admin/activation-codes`: danh sách lô, giá tham khảo theo chiết khấu doanh nghiệp, tạo lô 1–500 mã và huỷ mã (chỉ admin), tải CSV lô.
- Model mẫu thiệp thêm `season`, `submission`; `user.model` thêm `zaloId` (khớp backend công khai).

# Cập nhật 13/10/2026: backend admin (adminapi.icards.com.vn)

Đã chạy thử trên MongoDB tạm với 60 kịch bản kiểm thử, tất cả đạt. Không thêm thư viện mới.

## Deploy

1. Sao lưu thư mục cũ trên máy chủ.
2. Chép code mới đè lên (giữ nguyên file `.env`), khởi động lại tiến trình Node (pm2 restart ...).
3. Deploy cùng lúc với backend công khai (icards-backend), vì ảnh đại diện mặc định `https://icards.com.vn/default-avatar.svg` nằm ở đó.
4. Kiểm tra: đăng nhập admin bình thường; mở `https://adminapi.icards.com.vn/api/v1/pages?status=false` phải KHÔNG còn bài nháp.

Sau khi deploy: tài khoản khách hàng của icards.com.vn không đăng nhập được trang quản trị nữa (đúng ý đồ). Nhân viên đăng nhập như cũ.

## Bảo mật (nghiêm trọng)

| Lỗi | Đã sửa |
|---|---|
| `/api/v1/pages`: thêm/sửa/xóa bài viết, danh mục, tải ảnh lên **không cần đăng nhập**; xem được cả bài nháp | Chỉ còn đọc bài đã xuất bản. Admin dùng `/api/v1/admin/pages` (cần đăng nhập) |
| Tài khoản khách hàng của icards.com.vn (bảng users dùng chung) đăng nhập được API admin | Chỉ admin, designer, marketing đăng nhập được |
| `/auth/register` mở: ai cũng tự tạo tài khoản | Tắt; tài khoản nhân viên do admin tạo |
| Mọi tài khoản đăng nhập được đều xem, sửa, xóa người dùng, **tự nâng quyền admin**; phản hồi tạo user chứa hash mật khẩu | Chỉ admin; không trả mật khẩu, mã reset; admin không tự hạ quyền hoặc tự xóa mình |
| Khối trang chủ (`/admin/template-blocks`) không kiểm tra vai trò | Chỉ nhân viên |
| `/invitation-templates/reorder`, `/bulk-import` không cần đăng nhập; `/seed` là hàm rỗng làm request treo | Đã gỡ (bản có kiểm tra quyền vẫn ở `/admin/templates/...`) |
| `/design-assets/seed` không cần đăng nhập và **xóa toàn bộ tài sản thiết kế** | Chỉ admin, và không bao giờ xóa dữ liệu đang có |
| Không chống dò mật khẩu | Tối đa 10 lần thử / 15 phút mỗi tài khoản, 50 lần / IP |
| Cookie `SameSite=None`: trang lạ có thể gửi form giả mạo kèm cookie admin (CSRF) | `SameSite=Lax` + chặn yêu cầu ghi từ Origin lạ |
| Nhận JSON tới 500 MB trước khi kiểm tra đăng nhập (làm tràn RAM) | 20 MB |
| "Quên mật khẩu" tiết lộ email nào có tài khoản; đặt lại mật khẩu không kiểm tra độ dài | Trả cùng một câu; mật khẩu tối thiểu 8 ký tự |
| Header lộ `X-Powered-By: Express` | Đã ẩn |

## Lỗi chức năng

- **Nút "Published/Draft" trong danh sách bài viết** đổi bài thành Page, xóa danh mục, chủ đề, SEO. Nay chỉ đổi trạng thái xuất bản.
- Lưu form sửa bài viết luôn xóa chủ đề (form không gửi trường này). Nay giữ nguyên.
- Slug xóa chữ có dấu ("Thiệp chúc mừng" → `thip-chc-mng`) ở bài viết, danh mục, chủ đề, mẫu thiệp, nhập Excel. Nay ra `thiep-chuc-mung`; trùng thì thêm `-2`.
- Slug danh mục bị gắn UUID dài (`thiep-moi-cuoi-1908fd58-d356-...`). Danh mục tạo/sửa từ nay bỏ đuôi này.
- Nhập mẫu thiệp từ Excel: dòng thiếu tiêu đề làm lỗi 500; mẫu nhập vào hiện ngay lên web. Nay bỏ dòng trống, mặc định ẩn nếu cột `isActive` để trống.
- "Đồng bộ chủ đề từ danh mục" mất quan hệ cha-con và chép slug lỗi. Đã sửa.
- Tìm kiếm với ký tự như `(` gây lỗi 500 (bài viết, mẫu thiệp). Đã sửa.
- Đăng nhập bằng email chữ hoa thất bại. Đã sửa.
- Đăng xuất lỗi khi phiên đã hết hạn. Đã sửa.
- Lỗi `user is not defined` ở đăng nhập mạng xã hội.
- Lỗi xác thực dữ liệu trả về "Hệ thống đang gặp sự cố" (500) thay vì thông báo cụ thể (400).
- Database mới tinh không tạo được cài đặt mặc định; link xem trước mặc định trỏ nhầm `baotrithangmay.vn`.
- Ảnh đại diện mặc định là ảnh người thật từ pravatar.cc.

## Chưa xử lý

- Trang Media trả toàn bộ ảnh một lần (cần sửa cùng trang admin).
- `config/passport.js` có callback Google trỏ tới địa chỉ trycloudflare tạm (chưa dùng vì chưa gắn route).
- Designer thấy menu "Tài sản Thiết kế" nhưng backend chỉ cho admin thêm/xóa: cần chủ web quyết định.
- `readme.md` chứa SQL của dự án khác; thư mục `src/features/blog` là code React để nhầm chỗ.

## Cập nhật 14/10/2026

- **Banner:** thêm `placement` (hero = slide banner chính, secondary = 2 banner phụ), `overlayOpacity` (độ tối lớp phủ, mặc định 0), `textBox` (vị trí x/y, bề rộng %, căn lề, màu, cỡ chữ), `captionTitle/captionText/captionLinkText` (chữ dưới banner phụ). Giá trị ngoài khoảng bị từ chối (400).
- File banner gửi theo mã banner (`bannerid__<id>__imageUrl`), thêm/xoá/sắp xếp slide không làm lệch ảnh. Vẫn nhận kiểu cũ theo thứ tự.
- **Giá:** mẫu thiệp có `price`, `originalPrice` (sửa được trong admin, cột giá trong file nhập hàng loạt); sản phẩm cho phép giá 0 (Miễn phí) và có `originalPrice` (phải ≥ giá bán).
- `CORS_EXTRA_ORIGINS` trong `.env`: thêm tên miền được gọi API (máy chủ thử nghiệm...), cách nhau bằng dấu phẩy.
- Kiểm thử: 71/71 (thêm 11 kịch bản).

## Cập nhật 18/10/2026 (2)
- Model thiệp (`invitation.model.js`) nhận phần tử khối hình (`type: 'shape'`), giống backend công khai.

## Cập nhật 19/10/2026
- Model thiệp nhận phần tử bảng (`type: 'table'`), giống backend công khai.

## Cập nhật 19/10/2026 (2)
- Duyệt đánh giá của khách (admin, marketing): `GET /api/v1/admin/reviews?status=&q=&page=`, `PUT /api/v1/admin/reviews/:id` `{ status: pending|approved|hidden }`, `DELETE /api/v1/admin/reviews/:id`. Model `Review` dùng chung collection với backend công khai.

## Cập nhật 21/10/2026
- `GET /api/v1/admin/dashboard?days=7|30|90` (mặc định 30) trả số liệu thật, tính theo giờ Việt Nam: `kpis` (thiệp, khách hàng không tính nhân viên, mẫu hiện/ẩn/miễn phí/lượt xem, sản phẩm, khách mời theo trạng thái và lời chúc, bài viết đã đăng/nháp/thiếu mô tả SEO, đánh giá chờ duyệt/điểm trung bình, số font/tài sản/ảnh), `series` (thiệp mới và khách hàng mới mỗi ngày, đủ cả ngày bằng 0), `templatesByCategory`, `topUsedTemplates` (theo số thiệp đã tạo), `topViewedTemplates`, `recentInvitations`, `recentCustomers`. Vẫn giữ các trường cũ (`stats`, `hotTemplates`, `hotProducts`, `lowStockProducts`). Bỏ tham số không dùng (`startDate`, `endDate`, `role`, `category`).
- Tên, email khách hàng trong phản hồi chỉ trả cho admin; designer/marketing nhận danh sách rỗng.
- Đã chạy thử trên MongoDB tạm (dữ liệu mẫu thiệp, font chép từ web công khai; khách hàng, thiệp là dữ liệu thử).

## Cập nhật 27/10/2026
- Bảng điều khiển: ô "lời chúc khách đã gửi" luôn bằng 0 vì chỉ đếm mảng cũ `invitation.wishes`, trong khi web khách lưu lời chúc ở collection riêng `wishes`. Nay đếm cả hai (`kpis.guests.wishes`). Lời chúc mồ côi từ thiệp đã xoá trước đây vẫn có thể bị đếm; backend công khai bản 27/10 đã xoá lời chúc theo thiệp.

## Cập nhật 09/11/2026
- Thao tác hàng loạt (`src/controllers/bulkAction.controller.js`), quyền admin và designer, tối đa 1000 mã mỗi lần:
  - `POST /api/v1/admin/templates/bulk-action` `{ ids, action: 'move' | 'delete' | 'activate' | 'deactivate', category, group, type }`. Di chuyển cần đủ danh mục, nhóm, loại.
  - `POST /api/v1/admin/products/bulk-action` `{ ids, action: 'move' | 'delete', category }`.
- Cần deploy cùng trang admin bản 09/11.

## Cập nhật 11/11/2026
- Banner: thêm trường `posterUrl` (ảnh chờ của banner video). Khi lưu cài đặt, file `bannerid__<id>__posterUrl` (hoặc `banners__<index>__posterUrl`) được tải lên như ảnh banner và gán vào `banner.posterUrl`. Cần deploy cùng trang admin và web khách bản 11/11.


## Cập nhật 13/11/2026: thư viện font mới
- `src/models/font.model.js`: nhóm font (`category`) đổi thành 7 nhóm của thư viện font iCards: `cuoi-mem-mai`, `viet-tay`, `toi-gian-hien-dai`, `co-dien-sang-trong`, `cung-cap-manh-me`, `de-thuong-sinh-nhat`, `noi-dung-tieng-viet` (giữ `General`).
- `scripts/thu-vien-font/`: 43 file TTF chính thức của Google Fonts chia theo 7 thư mục nhóm, `giay-phep/` (OFL / Apache), `danh-muc-font.json` (nhóm chính, các nhóm, có đủ dấu tiếng Việt hay không).
- `scripts/thay-thu-vien-font.js`: mặc định chỉ xem trước (số font cũ, font mới, mẫu thiệp đang dùng font sẽ mất). `--apply`: sao lưu font cũ ra `scripts/backups/fonts-<thời gian>.json`, tải 43 file lên R2, xoá toàn bộ font cũ, nạp font mới. `--restore=<file sao lưu>`: trả lại. File font cũ trên R2 không bị xoá. Font khách tự tải lên không bị đụng tới.
- Cần deploy cùng trang admin và web khách bản 13/11.


## Cập nhật 14/11/2026: Chương trình Đại sứ thương hiệu

- Bản sao y hệt từ backend công khai: `src/config/ambassadorProgram.js`, `src/services/ambassadorCore.js`, model `ambassador`, `referral`, `ambassadorLedger` (kiểm thử báo lỗi nếu khác nhau).
- API `/api/v1/admin/ambassadors`: danh sách + số liệu, chi tiết, duyệt / từ chối / tạm dừng / mở lại / đổi mã, cấp theo hợp đồng, hoa hồng riêng, ghi đơn trả phí, dùng điểm / điều chỉnh, trao quà, huỷ / xác nhận lượt giới thiệu, xét lại ngay, xếp cấp mẫu thiệp + áp giá đề xuất. Email báo kết quả duyệt (cần EMAIL_USER / EMAIL_PASS). Ghi đơn, điểm và giá: chỉ admin.
- Mẫu thiệp có thêm trường `tier`.

## Cập nhật 16/11/2026: Đại sứ – ngưỡng thuế mới, đơn hàng đối tác

- Chép lại `config/ambassadorProgram.js`, `services/ambassadorCore.js`, `models/ambassadorLedger.model.js` từ backend công khai (giống hệt): ngưỡng khấu trừ thuế TNCN 5.000.000đ/lần, loại đơn `doi-tac` tính hoa hồng trên phí iCards thu.
- `POST /api/v1/admin/ambassadors/referrals/:rid/order` nhận thêm `kind` (`icards` mặc định | `doi-tac`) và `fee` (bắt buộc với `doi-tac`, 0 < fee ≤ amount).

## Cập nhật 16/11/2026 (tối): Bán hàng cùng iCards, Designer iCards, Ví điểm (giai đoạn 0)

- Chép y hệt từ backend công khai: `config/partnerProgram.js`, `config/walletProgram.js`, model `Partner`, `PartnerLead`, `DesignBrief`, `PartnerLedger`, `Order`, `WalletEntry`, `AmbassadorLedger` (thêm `order`), lõi `services/partnerCore.js`, `services/walletCore.js`, `services/ambassadorCore.js`, `services/partner.service.js`, `services/wallet.service.js`.
- API quản trị (sau `protect` + `requireStaff`, quyền admin / marketing; thao tác tiền chỉ admin): `/api/v1/admin/partners` (danh sách, chấm hồ sơ, xác minh, bài thử, duyệt / bổ sung / từ chối / danh sách chờ / tạm dừng / chấm dứt, cấp, sáng lập, mã link riêng, điểm lỗi, gắn mẫu / sản phẩm, sổ đối soát, thưởng lượt dùng mẫu Free, xuất CSV), `/leads` (tin Zalo + link báo kết quả, kết quả, phí), `/briefs` (tạo, giao, phác thảo 30%, nộp, chấm, nghiệm thu 70%, huỷ), `/orders` (xác nhận chuyển khoản, huỷ, hoàn tiền, hoàn thành), `/wallets` (tra ví, cộng / trừ điểm).
- Mẫu thiệp, sản phẩm thêm các trường như backend công khai.

## Cập nhật 16/11/2026: Blog – chủ đề 2 cấp

- Model `Topic` thêm `description` (≤ 300 ký tự; hiện ở đầu trang chủ đề và làm meta description).
- `topic.service.js` `updateTopicOrder`: đọc `topic.id || topic._id` (trang admin gửi `_id`, trước đây kéo thả đổi thứ tự không lưu).
- Lưu bài viết đã nhận `topics` (JSON) từ trước; trang admin nay gửi trường này.

## Cập nhật 18/11/2026: khớp model khách mời với backend công khai

- `models/invitation.model.js`: trạng thái khách thêm `maybe` (Có thể tham dự); khai báo các trường link riêng, đã gửi, đã mở, RSVP (`code`, `legacyLink`, `invitedAt`, `firstOpenedAt`, `openCount`, `eventResponses`, `answers`, `rsvpMessage`...) và `strict: false` cho khách, để admin lưu thiệp không làm mất các trường này.

## Cập nhật 18/11/2026 (2): danh mục mẫu theo menu, thông tin chuyển khoản

- `utils/templateTaxonomy.js` (bản sao y hệt backend công khai) + `services/templateTaxonomy.service.js`: tạo mẫu, sửa mẫu (khi đổi danh mục), chuyển hàng loạt, nhập Excel phải chọn danh mục / nhóm / loại có trên Menu đầu trang; máy chủ sửa đúng chữ trên menu, ngoài menu trả 400 kèm lý do. Sửa mẫu cũ mà không đổi danh mục vẫn được. Menu trống thì không chặn.
- Model mẫu thêm `styleTags`, `legacyTaxonomy`; model user thêm `emailVerified`.
- `config/walletProgram.js` (bản sao y hệt): thông tin chuyển khoản đọc từ .env (`BANK_NAME`, `BANK_BIN`, `BANK_ACCOUNT_NO`, `BANK_ACCOUNT_NAME`, `BANK_BRANCH`) — điền giống backend công khai.

## Cập nhật 19/11/2026: thùng rác thiệp của khách

- Model thiệp khai báo `deletedAt` (khách xoá thiệp ở web = chuyển vào thùng rác 30 ngày). Bảng điều khiển: tổng số thiệp, số khách / xác nhận / lời chúc và "thiệp mới nhất" không tính thiệp trong thùng rác; số thiệp tạo mới theo ngày vẫn tính.

## Cập nhật 19/11/2026 (2): database — model khớp backend công khai, chỉ mục, xoá code không dùng

- Khởi động lại sau khi deploy: Mongoose tự tạo các chỉ mục mới. Không thêm gói.
- `models/invitation.model.js`: loại thiệp thêm "Thiệp chúc mừng" (giống backend công khai); chỉ mục `{ user, deletedAt }` và `{ createdAt: -1 }` (thống kê trang tổng quan), giống hệt bên backend công khai.
- `models/user.model.js`: khai báo `personalImages`, `personalFonts`, `emailVerifyToken`, `emailVerifyExpires` như backend công khai (admin không sửa các trường này); chỉ mục `googleId`, `facebookId`, `emailVerifyToken`, `passwordResetToken` (sparse), `{ createdAt: -1 }`.
- `models/invitationTemplate.model.js`: thêm `timestamps` (sửa mẫu ở admin nay cập nhật `updatedAt`), `likes`, chỉ mục `{ category, group, type }`.
- `models/page.model.js`: thêm `relatedTemplate`, `seo.keywords`, `seo.canonicalUrl`.
- `models/settings.model.js`: khai báo `preFooterRules` và `footer.defaultPreFooterContent` (`public.controller` đọc 2 trường này) để admin lưu chân trang vẫn giữ chúng. Backend công khai nay dùng đúng schema này.
- Xoá `src/routes/invitation.routes.js`, `src/controllers/invitation.controller.js`, `src/services/invitation.service.js`: bản sao cũ của phần thiệp, không gắn vào ứng dụng, có RSVP công khai theo `guestId` (bỏ qua mã khách ngẫu nhiên). Để lại thì dễ bị gắn lại nhầm.
- Kiểm thử `5_kiem-thu/database.js` 61/61.

## Cập nhật 20/11/2026 (3): sản phẩm Gmall (gmall.com.vn) cho trang admin

- `.env` (không bắt buộc): `GMALL_SITE_URL` (mặc định `https://gmall.com.vn`), `GMALL_API_URL` (mặc định `<GMALL_SITE_URL>/api`). Máy chủ cần ra được Internet tới gmall.com.vn. Khởi động lại, không thêm gói.
- Mới `routes/gmall.routes.js`, gắn ở `/api/v1/admin/gmall` (chỉ admin, marketing). Cổng sản phẩm của Gmall không cho trình duyệt trang khác gọi thẳng, nên trang admin gọi qua đây:
  - `GET /products?search=&page=&limit=&sort=`: tìm sản phẩm (tối đa 40 một lần);
  - `GET /products/:key`: một sản phẩm theo id hoặc slug, 404 khi Gmall không còn;
  - `GET /check?ids=a,b`: kiểm tra tối đa 60 sản phẩm đã chèn (còn / không còn / chưa kiểm tra được).
  - Gmall lỗi hoặc mất kết nối: 502 "Chưa kết nối được Gmall. Bạn thử lại sau ít phút."
- `services/gmall.service.js` giống hệt backend công khai. `page.controller.js`: khi lưu bài, dữ liệu khối "Sản phẩm Gmall" được làm sạch (chỉ giữ id, tên, giá, ảnh http(s), slug, trạng thái; link dựng lại từ `GMALL_SITE_URL`).
- `config/walletProgram.js`, chú thích model `order`, `walletEntry`: Gmall.vn -> Gmall.com.vn.
- Kiểm thử `5_kiem-thu/gmall.js` 45/45.

## Cập nhật 25/11/2026 (4): phễu khách hàng, lỗi giao diện, hoá đơn điện tử, VNPAY

- `controllers/insight.controller.js`: `GET /api/v1/admin/insights/funnel?days=7|30|90|365` (người đăng ký trong N ngày -> tạo thiệp -> gửi khách đầu tiên -> có khách trả lời -> sự kiện hoạt động -> trả tiền; số người đến từ chân trang thiệp; thiệp tạo mới, đơn, tiền), `GET /insights/client-errors`, `DELETE /insights/client-errors/:id` (chỉ admin). Quyền admin, marketing.
- Đơn hàng: lọc `?invoice=cho-xuat`, đếm `invoicePending`; thao tác `{ action: 'invoice', invoiceNumber }` ghi số hoá đơn đã xuất.
- Model giống hệt backend công khai: `order.model.js` (thêm `invoice`), `user.model.js` (thêm `signupFrom`), `clientError.model.js` (mới), `config/walletProgram.js` (thêm `PAYMENT.cards`, `PAYMENT.invoice`).

## Cập nhật 25/11/2026 (5): chạy độc lập trên tên miền mới

- CORS / chặn ghi chéo trang thêm tên miền trong `ADMIN_FRONTEND_URL`, `FRONTEND_URL` (cùng `CORS_EXTRA_ORIGINS` có sẵn).
- `services/r2.service.js` đọc `R2_PUBLIC_URL` (trước đây ghi cứng r2.icards.com.vn).
- Đăng nhập Google / Facebook chỉ đăng ký khi `.env` có mã. Trước đây thiếu mã thì máy chủ dừng ngay lúc khởi động.

## Cập nhật 25/11/2026 (6): yêu cầu dịch vụ làm hộ (/dich-vu của web)
- `config/serviceCatalog.js`, `models/serviceRequest.model.js` giống hệt backend công khai (`5_kiem-thu/dich-vu.js` báo lỗi nếu khác).
- `controllers/serviceRequestAdmin.controller.js`: `GET /api/v1/admin/service-requests` (lọc trạng thái / dịch vụ, tìm mã, tên, SĐT; đếm theo trạng thái), `/catalog`, `PUT /:id` (trạng thái + lịch sử người đổi, ghi chú nội bộ, tính lại ngày tự xoá). Quyền admin, marketing.
