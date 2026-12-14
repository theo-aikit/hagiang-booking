# Hà Giang Booking

Sàn đặt homestay và xe khách Hà Nội–Hà Giang theo kiểu "gửi yêu cầu, nhân viên xác nhận, khách cọc thẳng cho đối tác qua VietQR".

Công nghệ: Next.js 16 + Payload CMS 3 (admin và CMS), chạy trên Cloudflare Workers (OpenNext), database Cloudflare D1 (SQLite), ảnh trên R2. Xem `docs/decisions/0006-cloudflare-workers-va-d1.md`.

## Chạy ở máy

```bash
pnpm install
cp .env.example .env                 # điền PAYLOAD_SECRET
pnpm migrate                         # tạo bảng trong D1 giả lập ở .wrangler/state (không cần Docker)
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

Ở máy, D1 và R2 là bản giả lập của wrangler trong `.wrangler/state` (`CLOUDFLARE_ENV=staging` dùng database của môi trường staging). Khi deploy, workflow `Deploy Cloudflare` chạy migration lên D1 thật (`CLOUDFLARE_REMOTE=true pnpm migrate`) rồi mới deploy Worker; app không bao giờ tự chạy migration khi khởi động.

Chạy thử đúng như trên Cloudflare: `pnpm exec opennextjs-cloudflare build && pnpm exec wrangler dev --env staging` (cần `CLOUDFLARE_ENV=staging pnpm migrate` và `pnpm seed` trước).

## Deploy lần đầu

1. **Cloudflare:** tạo API token quyền Workers Scripts Edit, D1 Edit, Workers R2 Storage Edit, Account Settings Read. Mở **Workers & Pages** một lần để có subdomain `*.workers.dev`.
2. **GitHub Secrets:** `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `STAGING_PAYLOAD_SECRET` và `STAGING_CRON_SECRET` (mỗi cái `openssl rand -hex 32`).
3. Chạy workflow **Deploy Cloudflare** (tab Actions, hoặc gắn nhãn `deploy-staging` cho PR). Workflow tự tạo database D1 `hagiang-staging` và bucket R2 `hagiang-media-staging`, chạy migration, build, deploy, đặt secret và kiểm tra nhanh.
4. Vào `/admin` để tạo tài khoản đầu tiên; tài khoản đầu tiên luôn được gán quyền admin.
5. Production (domain thật) được thêm khi chuyển hẳn (#58). Gói Workers Free cho 10 ms CPU mỗi request; khi có khách thật nên lên Workers Paid (5 USD/tháng).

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
