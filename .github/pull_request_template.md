## Thay đổi gì

<!-- 1–3 câu: PR này làm gì và vì sao -->

## Loại thay đổi

- [ ] Tính năng
- [ ] Sửa lỗi
- [ ] Hạ tầng / tài liệu

## Database

- [ ] Không đổi schema
- [ ] Có migration mới: tên file `src/migrations/...`, đã chạy `pnpm migrate` và `pnpm generate:types`
- [ ] Migration có thể rollback (`down` đúng) hoặc đã ghi cách xử lý nếu phải quay lại

## Kiểm tra

- [ ] CI xanh (typecheck, lint, migration, seed, test, build)
- [ ] Đã bấm thử trên bản Preview của Vercel (nếu đổi giao diện hoặc luồng đặt chỗ)
- [ ] Đã có review độc lập (agent khác đọc diff, không biết trước kết luận)
- [ ] Không lộ dữ liệu riêng tư ra API công khai (đơn đặt, cọc, hoa hồng, liên hệ và tài khoản ngân hàng đối tác)

## Ảnh chụp (nếu đổi giao diện)
