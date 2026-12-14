# Runbook vận hành

## Deploy

- Workflow **Deploy Cloudflare** (`.github/workflows/deploy-cloudflare.yml`): push vào `main`, PR có nhãn `deploy-staging`, hoặc chạy tay. Các bước: tạo D1 và R2 nếu chưa có, `CLOUDFLARE_REMOTE=true pnpm migrate`, build OpenNext, kiểm tra kích thước (giới hạn 64 MiB), `wrangler deploy --env staging`, đặt secret, kiểm tra nhanh vài trang.
- Staging có D1 (`hagiang-staging`) và R2 (`hagiang-media-staging`) riêng, không bao giờ dùng dữ liệu production. Production được thêm khi chuyển hẳn (#58).
- Vercel đã tắt deploy (`vercel.json`).

## Deploy lỗi

1. Xem log của workflow trong tab Actions, và log Worker trong Cloudflare (Workers & Pages → Worker → Logs).
   - Lỗi ở bước migrate: Worker vẫn chạy code cũ. D1 không có transaction cho cả migration: các câu lệnh trước câu lỗi đã áp dụng. Ghi lại bookmark Time Travel trước khi sửa (bước 3).
   - Migrate thành công nhưng build hoặc deploy lỗi: Worker chạy **code cũ trên schema mới**. Sửa nhanh và deploy lại, hoặc quay lại schema (bước 3).
   - Vì vậy migration nên tương thích ngược: thêm cột trước, xoá cột ở một PR sau.
2. Rollback code: `wrangler rollback --env staging` (hoặc Cloudflare → Worker → Deployments → bản trước). Thao tác này không lùi schema.
3. Lùi schema hoặc dữ liệu: `wrangler d1 time-travel info <tên-db>` để lấy bookmark hiện tại, rồi `wrangler d1 time-travel restore <tên-db> --timestamp=<unix>` về thời điểm trước khi migrate. Restore ghi đè toàn bộ database (mất các đơn sau thời điểm đó): báo nhân viên trước.

## Khôi phục dữ liệu

D1 Time Travel khôi phục về bất kỳ phút nào trong 7 ngày (gói Free) hoặc 30 ngày (gói Paid): `wrangler d1 time-travel restore <tên-db> --timestamp=<unix>`. Cần giữ lâu hơn thì định kỳ `wrangler d1 export <tên-db> --remote --output backup.sql` và cất vào nơi an toàn (có dữ liệu khách).

Tồn chỗ lệch (ví dụ `held` không khớp đơn): sổ `inventory_moves` ghi mọi lần giữ, bán, nhả theo `holdRef` của đơn; so với `inventory` để tìm chỗ lệch trước khi sửa tay.

## Thêm đối tác mới

1. Admin → **Đối tác** → tạo mới, chọn loại, điền liên hệ, tài khoản nhận cọc (mã BIN VietQR, số tài khoản, tên), % hoa hồng.
2. Thêm **Loại phòng** hoặc **Tuyến xe**. Tồn chỗ 180 ngày tới được tạo tự động lúc lưu; cron mỗi giờ tự gia hạn.
3. Đóng bán một ngày: sửa dòng **Tồn chỗ** tương ứng, bật `closed`.

## Trước khi ra mắt

- Xoá dữ liệu mẫu (`isDemo = true`, tên bắt đầu `[Mẫu]`).
- Thêm ngày Tết âm lịch và Giỗ Tổ vào **Ngày lễ**.
- Đổi mật khẩu admin, kiểm tra tài khoản nhân viên.
