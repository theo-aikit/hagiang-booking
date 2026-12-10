# 0003. Schema chỉ đổi qua migration, chạy lúc build

**Ngày:** 2026-12-09

## Bối cảnh
Khi đã dùng chế độ tự đồng bộ schema (push) ở dev rồi chạy migration trên cùng DB, Payload hỏi xác nhận và làm tiến trình bị treo. `prodMigrations` chạy migration mỗi lần app khởi động (nhiều instance cùng lúc) và có thể chạy migration của bản Preview lên DB production.

## Quyết định
Push chỉ bật khi đặt `DB_PUSH=true`. Migration chạy một lần ở bước build trên Vercel (`pnpm migrate && pnpm build`). Preview dùng branch Neon riêng.

## Hệ quả
Mọi thay đổi schema cần `pnpm migrate:create`. CI kiểm tra migration chạy được trên DB trống và không có thay đổi schema nào bị quên tạo migration. `payload migrate` cũng không có khoá: hai bản build cùng lúc trên cùng một DB vẫn có thể chạy chồng, nên Preview và production phải dùng DB khác nhau.
