# Hà Giang Booking

Sàn đặt homestay và xe khách Hà Nội–Hà Giang theo kiểu "gửi yêu cầu, nhân viên xác nhận, khách cọc thẳng cho đối tác qua VietQR".

Công nghệ: Next.js 16 + Payload CMS 3 (admin và CMS), PostgreSQL, Cloudflare R2 cho ảnh, deploy trên Vercel.

## Chạy ở máy

```bash
pnpm install
docker compose up -d                 # Postgres ở localhost:5432
cp .env.example .env                 # điền DATABASE_URL và PAYLOAD_SECRET
pnpm migrate                         # tạo bảng
SEED_ADMIN_EMAIL=ban@example.com SEED_ADMIN_PASSWORD=matkhau pnpm seed   # dữ liệu mẫu + tài khoản admin
pnpm dev                             # http://localhost:3000, admin ở /admin
```

Dữ liệu mẫu đều có tên bắt đầu bằng `[Mẫu]` và cờ `isDemo`. Xoá chúng trước khi ra mắt.

## Thay đổi schema

Schema chỉ đổi qua migration, kể cả ở máy dev:

```bash
# sửa file trong src/collections
pnpm migrate:create ten_thay_doi
pnpm migrate
pnpm generate:types
```

Trên Vercel, `vercel.json` chạy `pnpm migrate && pnpm build`, nên migration chạy một lần ở bước build chứ không chạy khi app khởi động.

**Preview deploy không được trỏ vào DB production.** Trong Vercel, đặt `DATABASE_URL` của môi trường Preview là một branch riêng của Neon, nếu không migration của một nhánh thử sẽ chạy thẳng lên production.

## Deploy lần đầu

1. **Postgres:** tạo project trên [Neon](https://neon.tech) hoặc Supabase, chọn vùng Singapore. Dùng connection string loại **pooled** (`-pooler` trên Neon, có `sslmode=require`). Tạo thêm một branch cho Preview.
2. **R2:** trong Cloudflare tạo bucket, bật R2.dev subdomain hoặc gắn domain riêng (ví dụ `media.tenmien.vn`), tạo API token R2 quyền Object Read & Write.
3. **Vercel:** Import repo này, thêm biến môi trường như trong `.env.example`:
   `DATABASE_URL`, `PAYLOAD_SECRET` (`openssl rand -hex 32`), `NEXT_PUBLIC_SITE_URL`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT` (`https://<accountId>.r2.cloudflarestorage.com`), `R2_PUBLIC_URL`.
4. Deploy. Vào `/admin` để tạo tài khoản đầu tiên; tài khoản đầu tiên luôn được gán quyền admin.
5. Gói Hobby của Vercel chỉ dành cho dự án phi thương mại; dùng gói Pro khi bắt đầu bán.

## Quy trình làm việc

Không push thẳng lên `main`. Mỗi thay đổi đi qua PR, CI (`check`) phải xanh, có review độc lập, rồi chủ dự án merge. Xem [kiến trúc](docs/architecture.md), [security](docs/security.md), [runbook](docs/runbook.md) và [các quyết định](docs/decisions/README.md).

## Cấu trúc dữ liệu

| Collection | Vai trò |
| --- | --- |
| `destinations` | Điểm đến và các khu vực trên vòng cung |
| `providers` | Đối tác: homestay, nhà xe, thuê xe máy, easy rider; tài khoản nhận cọc, % hoa hồng |
| `room-types` | Loại phòng, giá ngày thường / cuối tuần / lễ |
| `bus-routes` | Tuyến xe, loại cabin, giá, điểm đón |
| `inventory` | Tồn chỗ theo ngày cho mỗi `sku` (`room:<id>`, `bus:<routeId>:<cabin>:<outbound|return>`). Tự tạo 180 ngày tới khi lưu loại phòng hoặc tuyến xe. DB chặn `held + sold > total` |
| `holidays` | Ngày lễ (giá lễ) |
| `bookings` | Đơn đặt, nhiều dòng (phòng + vé xe), mã `HG-HT` / `HG-XC` / `HG-CB` |
| `deposits` | Cọc khách đã chuyển cho đối tác, nhân viên ghi nhận |
| `commission-statements` | Hoa hồng theo đối tác theo tháng |
| `cancellation-policies` | Chính sách hủy theo mốc ngày |
| `posts` | Cẩm nang, điểm đến, lịch trình (song ngữ, có bản nháp) |
| `media`, `users` | Ảnh và tài khoản nhân viên |

Ngôn ngữ nội dung: `vi` (mặc định) và `en`.
