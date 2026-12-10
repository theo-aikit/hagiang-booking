# Kiến trúc

## Tổng quan

Một ứng dụng Next.js 16 duy nhất chạy trên Vercel, gồm:

- **Web khách** (`src/app/(frontend)`): trang homestay, xe khách, cẩm nang; tiếng Việt (mặc định) và tiếng Anh.
- **Payload CMS 3** (`src/app/(payload)`): trang `/admin` cho nhân viên và REST/GraphQL API ở `/api`.
- **PostgreSQL** (Neon, Singapore): toàn bộ dữ liệu. Schema chỉ đổi qua migration.
- **Cloudflare R2**: ảnh, qua `@payloadcms/storage-s3`.

## Luồng đặt chỗ (request-to-book)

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
- Hook `afterChange` của loại phòng / tuyến xe tạo sẵn 180 ngày tới và cập nhật `total`.
- Postgres CHECK đảm bảo `held >= 0`, `sold >= 0`, `held + sold <= total`.
- Mọi thay đổi `held`/`sold` phải nằm trong một transaction có kiểm tra `total - held - sold >= qty`.

## Giá

Giá phòng mỗi đêm: `inventory.priceOverride` nếu có, nếu không thì giá lễ (ngày có trong `holidays`), giá cuối tuần (tối thứ 6, thứ 7), hoặc giá ngày thường; trừ `webDiscount`. Giá xe tính theo cabin.

## Quyền truy cập

| Dữ liệu | Khách | Nhân viên | Admin |
| --- | --- | --- | --- |
| Homestay, phòng, tuyến xe đang hoạt động | Đọc | Đọc, sửa | Đọc, sửa |
| Liên hệ, tài khoản ngân hàng, % hoa hồng của đối tác | Không | Đọc, sửa | Đọc, sửa |
| Đơn đặt, cọc, hoa hồng | Không (chỉ tra cứu đơn của mình qua route riêng) | Đọc, sửa | Đọc, sửa |
| Tài khoản người dùng | Không | Chỉ của mình | Tất cả |
