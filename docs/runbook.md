# Runbook vận hành

## Deploy

- Merge vào `main` → Vercel build production. Build chạy `pnpm migrate && pnpm build` (`vercel.json`).
- Bản Preview của các PR dùng chung **một** branch Neon riêng (biến `DATABASE_URL` của môi trường Preview), không bao giờ dùng DB production. Mỗi lần build Preview sẽ chạy migration lên branch này. Muốn mỗi PR một branch riêng thì cài tích hợp Neon cho Vercel.

## Deploy lỗi

1. Xem log build trên Vercel.
   - Lỗi ở bước `pnpm migrate`: production vẫn chạy code cũ trên schema cũ (mỗi migration chạy trong transaction riêng, nhưng các migration trước đó trong cùng lần có thể đã áp dụng).
   - `pnpm migrate` thành công nhưng `next build` lỗi: production chạy **code cũ trên schema mới**. Sửa nhanh và deploy lại, hoặc chạy `migrate:down` (bước 3).
   - Vì vậy migration nên tương thích ngược: thêm cột trước, xoá cột ở một PR sau.
2. Rollback code: Vercel → Deployments → bản trước → **Promote to Production**. Lưu ý thao tác này không lùi schema: nếu schema đã đổi, code cũ chạy trên schema mới.
3. Nếu migration đã chạy và cần quay lại: chạy `pnpm payload migrate:down` với `DATABASE_URL` production từ máy, **sau khi** đã tạo branch sao lưu trên Neon.

## Khôi phục dữ liệu

Neon giữ lịch sử để khôi phục theo thời điểm (thời hạn tuỳ gói). Tạo branch từ thời điểm trước sự cố, kiểm tra, rồi đổi `DATABASE_URL` hoặc khôi phục vào branch chính.

## Thêm đối tác mới

1. Admin → **Đối tác** → tạo mới, chọn loại, điền liên hệ, tài khoản nhận cọc (mã BIN VietQR, số tài khoản, tên), % hoa hồng.
2. Thêm **Loại phòng** hoặc **Tuyến xe**. Tồn chỗ 180 ngày tới được tạo tự động lúc lưu. Cửa sổ này chưa tự gia hạn: lưu lại sản phẩm để gia hạn cho tới khi có cron Ngày 5.
3. Đóng bán một ngày: sửa dòng **Tồn chỗ** tương ứng, bật `closed`.

## Trước khi ra mắt

- Xoá dữ liệu mẫu (`isDemo = true`, tên bắt đầu `[Mẫu]`).
- Thêm ngày Tết âm lịch và Giỗ Tổ vào **Ngày lễ**.
- Đổi mật khẩu admin, kiểm tra tài khoản nhân viên.
