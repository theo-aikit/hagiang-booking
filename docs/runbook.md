# Runbook vận hành

## Deploy

- Merge vào `main` → Vercel build production. Build chạy `pnpm migrate && pnpm build` (`vercel.json`).
- Mỗi PR có bản Preview dùng branch Neon riêng (biến `DATABASE_URL` của môi trường Preview).

## Deploy lỗi

1. Xem log build trên Vercel. Nếu lỗi ở bước `pnpm migrate`, production vẫn chạy bản cũ.
2. Rollback code: Vercel → Deployments → bản trước → **Promote to Production**.
3. Nếu migration đã chạy và cần quay lại: chạy `pnpm payload migrate:down` với `DATABASE_URL` production từ máy, **sau khi** đã tạo branch sao lưu trên Neon.

## Khôi phục dữ liệu

Neon giữ lịch sử để khôi phục theo thời điểm (thời hạn tuỳ gói). Tạo branch từ thời điểm trước sự cố, kiểm tra, rồi đổi `DATABASE_URL` hoặc khôi phục vào branch chính.

## Thêm đối tác mới

1. Admin → **Đối tác** → tạo mới, chọn loại, điền liên hệ, tài khoản nhận cọc (mã BIN VietQR, số tài khoản, tên), % hoa hồng.
2. Thêm **Loại phòng** hoặc **Tuyến xe**. Tồn chỗ 180 ngày tới được tạo tự động.
3. Đóng bán một ngày: sửa dòng **Tồn chỗ** tương ứng, bật `closed`.

## Trước khi ra mắt

- Xoá dữ liệu mẫu (`isDemo = true`, tên bắt đầu `[Mẫu]`).
- Thêm ngày Tết âm lịch và Giỗ Tổ vào **Ngày lễ**.
- Đổi mật khẩu admin, kiểm tra tài khoản nhân viên.
