# Kiến trúc

> Trạng thái: đã xong Ngày 1–6 (dữ liệu, trang homestay, xe khách, giỏ hàng và đặt chỗ, quy trình nhân viên, cẩm nang và SEO). Các mục đánh dấu **(kế hoạch)** chưa có code.

## Tổng quan

Một ứng dụng Next.js 16 duy nhất chạy trên Cloudflare Workers (OpenNext, `custom-worker.ts`), gồm:

- **Web khách**: tiếng Việt ở `/` (`src/app/(vi)`), tiếng Anh ở `/en` (`src/app/(en)/en`). Hai nhóm là hai root layout riêng để `<html lang>` đúng; file route chỉ gọi view dùng chung trong `src/site/` (`views/`, `i18n.ts`, `data.ts`). Giao diện dùng Tailwind CSS 4 và shadcn/ui (`src/site/components/ui/`), xem `docs/decisions/0004-tailwind-va-shadcn.md`. Đã có: danh sách homestay lọc theo chặng, trang chi tiết với lịch giá theo ngày và form tính giá. Xe khách (Ngày 3): danh sách chuyến theo ngày ở `/xe-khach` và `/en/bus` (một chiều hoặc khứ hồi, số người, loại cabin, sắp xếp theo giờ hoặc giá) và trang tuyến `/xe-khach/<id>` (loại cabin, điểm đón, lịch giá theo chiều). Giỏ hàng và tra cứu đơn (Ngày 4). Cẩm nang và trang chặng (Ngày 6, xem dưới).
- `src/site/data.ts` luôn đọc với quyền khách (`overrideAccess: false`, không có user), nên nhân viên đang đăng nhập vẫn thấy đúng trang khách thấy.
- **Route công khai** (`src/app/(public-api)`): `GET /api/availability/rooms?ids=1,2&from=&to=` trả giá và số chỗ còn lại theo đêm; `GET /api/availability/bus?ids=1,2&direction=outbound|return&from=&to=` trả giá một chiều mỗi cabin và số cabin còn lại theo ngày khởi hành.
- **Payload CMS 3** (`src/app/(payload)`): trang `/admin` cho nhân viên và REST/GraphQL API ở `/api`.
- **Cloudflare D1** (SQLite): toàn bộ dữ liệu, qua binding `D1` (`@payloadcms/db-d1-sqlite`). Schema chỉ đổi qua migration. D1 không có transaction tương tác: xem "Tồn chỗ" bên dưới.
- **Cloudflare R2**: ảnh, qua binding `R2` (`@payloadcms/storage-r2`), app tự phục vụ ở `/api/media/file/...`.
- Ở máy (CLI, test, `next dev`, build) các binding là bản giả lập của wrangler (`getPlatformProxy`, `src/payload.config.ts`).

## Cẩm nang, trang chặng và SEO (Ngày 6)

- Cẩm nang: `/cam-nang` và `/en/guides` (lọc theo loại bài), bài ở `/cam-nang/<slug>` và `/en/guides/<slug>`. Slug dùng chung cho hai ngôn ngữ; bài chưa dịch thì hiện bản tiếng Việt (fallback của Payload). Chỉ bài `published` (`src/site/guides.ts`, đọc với quyền khách). Mục lục lấy từ các heading h2/h3 của bài; bài có `area` thì cuối bài gợi ý homestay ở chặng đó và các bài cùng chặng.
- Trang chặng: `/chang/<mã>` và `/en/stops/<mã>`, mã lấy từ `destinations.areas` của Hà Giang (thêm trường `summary` để giới thiệu). Trang có giới thiệu, homestay ở chặng, bài cẩm nang của chặng và đường tới các chặng khác.
- Metadata (`src/site/meta.ts`): mọi trang có tiêu đề, mô tả, canonical, hreflang vi/en/x-default và Open Graph. Ảnh OG mặc định `public/og.png`; homestay và bài viết dùng ảnh của chính nó nếu có. Trang từ dữ liệu mẫu (`isDemo`) có `noindex`. Giỏ hàng và tra cứu luôn `noindex`.
- Dữ liệu có cấu trúc (`src/site/components/JsonLd.tsx`): `LodgingBusiness` cho homestay (chỉ trường công khai: tên, mô tả, ảnh, địa chỉ, toạ độ, khoảng giá, tiện nghi), `Article` cho bài viết, `BreadcrumbList` cho homestay, bài viết và trang chặng.
- `sitemap.xml` (`src/app/sitemap.ts`): trang chủ, xe khách, cẩm nang, các chặng, homestay và tuyến xe đang hoạt động, bài đã xuất bản, cả hai ngôn ngữ kèm hreflang; bỏ dữ liệu mẫu. `robots.txt` chặn `/admin`, `/api/`, giỏ hàng, tra cứu. Bản staging (`APP_ENV=staging` trong `wrangler.jsonc`) hoặc `SITE_NOINDEX=true`: robots chặn tất cả, sitemap rỗng, mọi trang `noindex`.
- `NEXT_PUBLIC_SITE_URL` là gốc của canonical, hreflang, sitemap và OG: phải đúng domain thật ở Production.

## Luồng đặt chỗ (request-to-book)

Đã có (Ngày 4): giỏ hàng ở trình duyệt (`src/site/cart`, localStorage, giá chỉ để tham khảo), `POST /api/book` (`src/lib/booking.ts`), tra cứu `POST /api/booking/lookup` (`src/lib/lookup.ts`), VietQR tạo tại server (`src/lib/vietqr.ts`), hook đơn tự nhả hoặc chuyển chỗ theo trạng thái (`src/lib/holds.ts`). Trang: giỏ `/gio-hang` và `/en/cart`, tra cứu `/tra-cuu` và `/en/lookup`. Ngày 5 thêm: luồng trạng thái và nhật ký nhân viên, thông báo Telegram, email cho khách, cron, bảng kê hoa hồng (xem dưới).

- Giữ chỗ 24 giờ (`HOLD_HOURS`). Cọc mỗi dòng = tạm tính × `depositPercent` của đối tác, làm tròn tới 1.000đ.
- Vé xe: khách nhập số người, server tính số cabin. Điểm đón phải là một điểm của tuyến; phụ thu điểm đón trả nhà xe, chưa cộng vào đơn.
- `inventoryState` trên đơn (`none`, `held`, `sold`, `released`) do hook quản lý: huỷ/hết hạn nhả chỗ (`held` hoặc `sold`), đã cọc/hoàn thành chuyển `held` thành `sold`, đơn đã nhả không mở lại được, đơn đang giữ chỗ không sửa được ngày hay số lượng. Đơn nhân viên tạo tay trong admin không giữ chỗ (`none`).
- Nội dung chuyển khoản VietQR = mã đơn bỏ dấu gạch (ví dụ `HGCBUB57F9`), vì app ngân hàng hay bỏ ký tự đặc biệt.

1. Khách chọn phòng / vé, gửi yêu cầu kèm tên và số điện thoại.
2. Hệ thống giữ chỗ (`inventory.held += qty`) bằng một batch D1 nguyên tử, rồi tạo đơn `requested` có `holdRef` và `holdExpiresAt`, trả mã đơn (`HG-HT`, `HG-XC`, `HG-CB`).
3. Nhân viên gọi hoặc nhắn Zalo xác nhận, chuyển đơn sang `confirmed_by_staff`, rồi `deposit_pending`.
4. Lúc này khách mới thấy mã VietQR của **từng đối tác** trong đơn và chuyển cọc thẳng cho đối tác. Sàn không giữ tiền.
5. Nhân viên kiểm tra với đối tác, ghi `deposits`, chuyển đơn sang `deposited` (`held -= qty`, `sold += qty`).
6. Sau chuyến đi: `completed`. Hoa hồng tính theo `commissionPercent` đã chốt trên từng dòng đơn.

Đơn quá `holdExpiresAt` chưa cọc: cron (mỗi giờ) chuyển `expired` và nhả `held`.

### Nhân viên xử lý đơn (Ngày 5)

- Trạng thái chỉ đi theo `STATUS_FLOW` trong `src/collections/Bookings.ts`: bước kế tiếp, huỷ, hoặc hết hạn (đơn `deposited` chỉ huỷ hoặc hoàn thành, không hết hạn). Sai bước thì admin báo lỗi "Không chuyển được từ ... sang ...".
- Mỗi lần đổi trạng thái tự thêm một dòng `staffLog`: "A → B (email nhân viên | Cron | Hệ thống)". Nhân viên thêm ghi chú qua ô "Thêm ghi chú vào nhật ký"; nhật ký không sửa hay xoá được.
- Khi nhân viên chuyển đơn sang `confirmed_by_staff` hoặc `deposit_pending`, hạn giữ chỗ được đặt lại thành ít nhất 24 giờ kể từ lúc đó (`PAY_WINDOW_HOURS`), để khách có thời gian chuyển cọc.
- Giá, cọc, % hoa hồng và tổng tiền trên đơn chỉ admin sửa được.
- Trang danh sách đơn trong admin có ô đếm đơn đang mở theo trạng thái (bấm để lọc, sắp theo hạn giữ chỗ) và cảnh báo đơn hết hạn giữ chỗ trong 3 giờ tới (`src/admin/BookingQueue.tsx`).
- Đơn mới: gửi Telegram vào nhóm nhân viên và email "đã nhận yêu cầu" cho khách (nếu có email). Đơn sang `deposit_pending`: email nhắc khách mở trang tra cứu để xem VietQR. Gửi sau khi trả phản hồi (`after()`), lỗi gửi chỉ ghi log, không làm hỏng đơn (`src/lib/notify.ts`).
- Cron mỗi giờ: Cron Trigger của Worker (`wrangler.jsonc`, `0 * * * *`) gọi `scheduled()` trong `custom-worker.ts`, hàm này gọi `GET /api/cron` với `CRON_SECRET` (`src/lib/cron.ts`): hết hạn đơn chưa cọc quá `holdExpiresAt` (qua hook nên tự nhả chỗ), trả các chỗ giữ không có đơn (quá 15 phút), gia hạn cửa sổ tồn chỗ 180 ngày (chỉ thêm ngày còn thiếu), xoá `rate_limits` cũ hơn 2 ngày, ẩn danh dữ liệu khách quá hạn lưu. Chạy lại nhiều lần không sao.
- Bảng kê hoa hồng (`src/lib/commission.ts`): nút "Tạo bảng kê" theo tháng trên danh sách `commission-statements`. Chỉ tính đơn `completed`; dòng thuộc tháng của ngày bắt đầu (`startDay`); dùng `commissionPercent` đã chốt trên dòng đơn. Bảng kê `draft` được tính lại, `sent`/`paid` giữ nguyên; nếu bảng kê đã gửi không còn khớp (đơn hoàn thành muộn) thì nút báo để lập bảng kê bổ sung. Tải CSV từng bảng kê để gửi đối tác.

```
requested → confirmed_by_staff → deposit_pending → deposited → completed
     └──────────────┴──────────────────┴─→ expired / cancelled
```

## Tồn chỗ

- Một dòng `inventory` = một đơn vị bán được trong một ngày, khoá bởi `(sku, day)`.
- `sku`: `room:<roomTypeId>` hoặc `bus:<routeId>:<cabin>:<outbound|return>`.
- Hook `afterChange` của loại phòng / tuyến xe tạo sẵn 180 ngày tới và cập nhật `total`. Cron mỗi ngày thêm các ngày còn thiếu để cửa sổ luôn đủ 180 ngày.
- Trigger trong D1 (migration `inventory_guards`) đảm bảo `held >= 0`, `sold >= 0`, `held + sold <= total`, và không giữ thêm chỗ vào ngày `closed`. Trigger thay cho CHECK vì SQLite không thêm được CHECK vào bảng có sẵn.
- D1 không có transaction tương tác. Mọi thay đổi `held`/`sold` đi qua `src/lib/holds.ts`, mỗi lần là **một batch D1** (lỗi một câu thì cả batch huỷ) gồm một dòng trong sổ `inventory_moves` và các câu cập nhật bộ đếm:
  - `hold`: giữ chỗ cho đơn mới, khoá là `holdRef` của đơn (tạo trước khi tạo đơn).
  - `leave_held`: chỗ đang giữ thành đã bán (cọc) hoặc được nhả (huỷ, hết hạn).
  - `leave_sold`: chỗ đã bán được nhả (huỷ sau khi cọc).
  - Khoá chính `(ref, move)` làm mỗi việc chỉ xảy ra một lần: hai lần huỷ cùng lúc, hay huỷ đúng lúc ghi cọc, thì batch thứ hai hỏng ở khoá và không ghi gì. Sổ là nguồn sự thật cho trạng thái tồn chỗ của đơn; `bookings.inventoryState` chỉ để admin xem.
  - Mỗi lần đổi trạng thái đơn ghi một dòng `booking_transitions` (khoá `booking_id, from_status`) trong cùng batch với việc chuyển tồn chỗ. Luồng trạng thái không có vòng nên mỗi trạng thái chỉ rời đi một lần: nhân viên ghi cọc đúng lúc cron cho hết hạn thì chỉ một bên thắng, bên kia báo "Đơn vừa được cập nhật ở nơi khác" và không ghi gì. Lưu đơn hỏng sau batch thì lần lưu lại cùng trạng thái sẽ hoàn tất mà không chuyển chỗ lần nữa.
  - Tạo đơn hỏng sau khi đã giữ chỗ: route trả chỗ ngay; Worker chết giữa chừng: cron trả sau 15 phút (`releaseOrphanHolds`).
- `inventory` chỉ nhân viên đọc được. Trang web và `GET /api/availability/rooms` chỉ trả số chỗ còn đặt được (`total - held - sold`, 0 nếu `closed` hoặc chưa có dòng), không lộ `held`/`sold`/`total`. Số chỗ hiển thị bị chặn ở 5 ("còn 5+"), và `room-types.quantity` chỉ nhân viên đọc được, để khách không suy ra được số đã giữ và đã bán. Mỗi lần hỏi tối đa 20 loại phòng và 62 đêm, từ hôm nay tới hết cửa sổ 180 ngày (`src/lib/availability.ts`).

## Giá

Code: `src/lib/pricing.ts` (hàm thuần, có test).

Giá phòng mỗi đêm: `inventory.priceOverride` nếu có, nếu không thì giá lễ (ngày có trong `holidays`), giá cuối tuần (tối thứ 6, thứ 7), hoặc giá ngày thường. Giá lễ thiếu thì dùng giá cuối tuần, rồi giá ngày thường; giá cuối tuần thiếu thì dùng giá ngày thường. Sau đó trừ `webDiscount` (kể cả khi ghi đè giá), không dưới 0. Giá xe (`src/lib/bus.ts`) tính theo cabin: số cabin = số người chia `personsPerCabin`, làm tròn lên. Khứ hồi dùng `roundTripPrice`, thiếu thì bằng hai lần giá một chiều, và cần đủ cabin ở cả chiều đi (ngày đi) lẫn chiều về (ngày về). Khứ hồi luôn bắt đầu bằng chiều Hà Nội → Hà Giang và về sau ít nhất một ngày. Tuyến không có giờ chạy một chiều thì không bán chiều đó (tồn chỗ chiều đó bằng 0). `priceOverride` trong tồn chỗ chưa áp dụng cho xe khách, chỉ cho phòng.

## Quyền truy cập

"Nhân viên" là mọi tài khoản đã đăng nhập (`isStaff`). Nhân viên và admin có cùng quyền với mọi dữ liệu, trừ tài khoản người dùng.

| Dữ liệu | Khách (chưa đăng nhập) | Nhân viên | Admin |
| --- | --- | --- | --- |
| Homestay, phòng, tuyến xe đang hoạt động | Đọc | Toàn quyền | Toàn quyền |
| Tồn chỗ (`inventory`, gồm `held`, `sold`) | Không (chỉ số chỗ còn lại qua `/api/availability/rooms`) | Toàn quyền (`held`, `sold` chỉ đọc trong admin) | Toàn quyền |
| Liên hệ, tài khoản ngân hàng, % hoa hồng của đối tác; số phòng mỗi loại (`quantity`), số cabin mỗi chuyến (`seatsPerTrip`) | Không | Toàn quyền | Toàn quyền |
| Đơn đặt, cọc, hoa hồng | Không (tra cứu đơn của mình: kế hoạch Ngày 4) | Toàn quyền, kể cả xoá | Toàn quyền |
| Tài khoản người dùng | Không | Chỉ của mình | Toàn quyền |
