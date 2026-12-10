# 0003. Schema chỉ đổi qua migration, chạy lúc build

**Ngày:** 2026-12-09

## Bối cảnh
Chế độ tự đồng bộ schema (push) của Payload ở dev làm `next start` bị treo vì hỏi xác nhận. `prodMigrations` chạy migration mỗi lần app khởi động, không có khoá, và có thể chạy migration của bản Preview lên DB production.

## Quyết định
Push chỉ bật khi đặt `DB_PUSH=true`. Migration chạy một lần ở bước build trên Vercel (`pnpm migrate && pnpm build`). Preview dùng branch Neon riêng.

## Hệ quả
Mọi thay đổi schema cần `pnpm migrate:create`. CI kiểm tra migration chạy được trên DB trống.
