# 0006. Toàn bộ hạ tầng trên Cloudflare: Workers, D1, R2

**Ngày:** 2026-12-14 · **Thay thế:** [0001](0001-vercel-thay-vi-workers.md), phần "migration lúc build trên Vercel" của [0003](0003-migration-luc-build.md)

## Bối cảnh
Chủ dự án muốn chạy mọi thứ trên Cloudflare, bắt đầu bằng gói Workers miễn phí. Bản thử (PR #59) cho thấy Next.js 16 + Payload 3 chạy được trên Workers qua OpenNext (bundle ~49 MiB, giới hạn 64 MiB). Chủ dự án chọn bỏ cả Postgres (Neon) để dùng D1, dù đã được khuyên giữ Neon qua Hyperdrive.

## Quyết định
- App: một Worker (`@opennextjs/cloudflare`), cron theo giờ bằng Cron Trigger (`custom-worker.ts`).
- Database: Cloudflare D1 (`@payloadcms/db-d1-sqlite`), `autoIncrement` bật để SQLite không dùng lại id của dòng đã xoá.
- Ảnh: R2 qua binding (`@payloadcms/storage-r2`).
- Môi trường: `staging` (workers.dev, D1 và R2 riêng) và production. Migration chạy trong workflow deploy (`CLOUDFLARE_REMOTE=true pnpm migrate`), trước khi deploy Worker.
- D1 không có transaction tương tác, nên giữ chỗ không còn dựa vào transaction:
  - Mỗi lần đổi tồn chỗ là **một batch D1** (nguyên tử: lỗi một câu thì cả batch huỷ).
  - Trigger trong database thay cho CHECK của Postgres: `held >= 0`, `sold >= 0`, `held + sold <= total`, và không giữ thêm chỗ vào ngày đã đóng bán.
  - Sổ `inventory_moves` (khoá chính `ref, move`) ghi mỗi lần giữ, bán, nhả của một đơn; mỗi việc chỉ xảy ra một lần. Sổ là nguồn sự thật cho trạng thái tồn chỗ của đơn.
  - Bảng `booking_transitions` (khoá `booking_id, from_status`) ghi mỗi lần đổi trạng thái trong cùng batch, nên hai thay đổi trạng thái cùng lúc (nhân viên và cron) chỉ một bên thắng.
  - Đơn được tạo sau khi giữ chỗ. Tạo đơn lỗi thì trả chỗ ngay; Worker chết giữa chừng thì cron trả các chỗ giữ không có đơn sau 15 phút.

## Hệ quả
- Không còn Neon, Hyperdrive, Vercel. Chi phí lúc đầu: 0đ (Workers Free + D1 Free: 5 triệu dòng đọc, 100.000 dòng ghi mỗi ngày, 5 GB). Vượt hạn mức ngày thì D1 báo lỗi tới 7 giờ sáng (00:00 UTC) hôm sau.
- Gói Free cho 10 ms CPU mỗi request: trang admin nặng có thể bị lỗi 1102. Khi có khách thật nên lên Workers Paid (5 USD/tháng).
- Payload ghi một tài liệu bằng nhiều câu lệnh không nằm trong transaction: lỗi giữa chừng có thể để lại dữ liệu dở (ví dụ một đơn thiếu dòng). Phần tiền và tồn chỗ được bảo vệ bằng batch và sổ; phần còn lại nhân viên sửa tay.
- Gói Free giới hạn số lần gọi D1 trong một request (một `batch()` tính là một lần). Trang admin nặng hoặc cron xử lý nhiều đơn có thể chạm giới hạn: phải kiểm tra trên staging.
- D1 giới hạn 100 biến mỗi câu lệnh. Xoá hàng loạt quá ~90 tài liệu trong admin có thể lỗi; xoá tồn chỗ theo sku dùng `deleteInventory` (`src/lib/d1.ts`).
- Khôi phục dữ liệu bằng D1 Time Travel: 7 ngày (Free), 30 ngày (Paid).
- Nếu một migration sau này dựng lại bảng `inventory` (drizzle tạo `__new_inventory`), các trigger mất theo bảng: phải tạo lại trong migration đó. Test `D1 guards` sẽ báo lỗi nếu thiếu.
