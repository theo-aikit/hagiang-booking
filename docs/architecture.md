# Kiến trúc

> Trạng thái: Ngày 1 mới có dữ liệu, admin và API của Payload. Các mục đánh dấu **(kế hoạch)** chưa có code.

## Tổng quan

Một ứng dụng Next.js 16 duy nhất chạy trên Vercel, gồm:

- **Web khách** (`src/app/(frontend)`) **(kế hoạch, Ngày 2–6)**: trang homestay, xe khách, cẩm nang; tiếng Việt (mặc định) và tiếng Anh.
- **Payload CMS 3** (`src/app/(payload)`): trang `/admin` cho nhân viên và REST/GraphQL API ở `/api`.
- **PostgreSQL** (Neon, Singapore): toàn bộ dữ liệu. Schema chỉ đổi qua migration.
- **Cloudflare R2**: ảnh, qua `@payloadcms/storage-s3`.

## Luồng đặt chỗ (request-to-book) (kế hoạch, Ngày 4–5)

Đã có: collection `bookings`, `deposits`, trạng thái đơn, mã đơn. Chưa có: route đặt chỗ, giữ/nhả tồn chỗ, cron hết hạn, hiện VietQR.

1. Khách chọn phòng / vé, gửi yêu cầu kèm tên và số điện thoại.
2. Hệ thống giữ chỗ (`inventory.held += qty`) trong một transaction, tạo đơn `requested` có `holdExpiresAt`, trả mã đơn (`HG-HT`, `HG-XC`, `HG-CB`).
3. Nhân viên gọi hoặc nhắn Zalo xác nhận, chuyển đơn sang `confirmed_by_staff`, rồi `deposit_pending`.
4. Lúc này khách mới thấy mã VietQR của **từng đối tác** trong đơn và chuyển cọc thẳng cho đối tác. Sàn không giữ tiền.
5. Nhân viên kiểm tra với đối tác, ghi `deposits`, chuyển đơn sang `deposited` (`held -= qty`, `sold += qty`).
6. Sau chuyến đi: `completed`. Hoa hồng tính theo `commissionPercent` đã chốt trên từng dòng đơn.

Đơn quá `holdExpiresAt` chưa cọc: cron chuyển `expired` và nhả `held`.

```
requested → confirmed_by_staff → deposit_pending → deposited → completed
     └──────────────┴──────────────────┴─→ expired / cancelled
```

## Tồn chỗ

- Một dòng `inventory` = một đơn vị bán được trong một ngày, khoá bởi `(sku, day)`.
- `sku`: `room:<roomTypeId>` hoặc `bus:<routeId>:<cabin>:<outbound|return>`.
- Hook `afterChange` của loại phòng / tuyến xe tạo sẵn 180 ngày tới và cập nhật `total`. Cửa sổ chưa tự gia hạn theo thời gian cho tới khi có cron Ngày 5.
- Postgres CHECK đảm bảo `held >= 0`, `sold >= 0`, `held + sold <= total`.
- Mọi thay đổi `held`/`sold` phải nằm trong một transaction có kiểm tra `total - held - sold >= qty` (route đặt chỗ, Ngày 4).
- `inventory` chỉ nhân viên đọc được. Trang web lấy số chỗ trống qua route riêng (Ngày 2), không lộ `held`/`sold`.

## Giá (kế hoạch, Ngày 2)

Đã có các trường giá; chưa có code tính giá. Quy tắc dự kiến:


Giá phòng mỗi đêm: `inventory.priceOverride` nếu có, nếu không thì giá lễ (ngày có trong `holidays`), giá cuối tuần (tối thứ 6, thứ 7), hoặc giá ngày thường; trừ `webDiscount`. Giá xe tính theo cabin.

## Quyền truy cập

"Nhân viên" là mọi tài khoản đã đăng nhập (`isStaff`). Nhân viên và admin có cùng quyền với mọi dữ liệu, trừ tài khoản người dùng.

| Dữ liệu | Khách (chưa đăng nhập) | Nhân viên | Admin |
| --- | --- | --- | --- |
| Homestay, phòng, tuyến xe đang hoạt động | Đọc | Toàn quyền | Toàn quyền |
| Tồn chỗ (`inventory`, gồm `held`, `sold`) | Không (chỗ trống qua route riêng, Ngày 2) | Toàn quyền (`held`, `sold` chỉ đọc trong admin) | Toàn quyền |
| Liên hệ, tài khoản ngân hàng, % hoa hồng của đối tác | Không | Toàn quyền | Toàn quyền |
| Đơn đặt, cọc, hoa hồng | Không (tra cứu đơn của mình: kế hoạch Ngày 4) | Toàn quyền, kể cả xoá | Toàn quyền |
| Tài khoản người dùng | Không | Chỉ của mình | Toàn quyền |
