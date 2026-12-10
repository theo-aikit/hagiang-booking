# Security

## Kiểm tra tự động

| Kiểm tra | Ở đâu | Chặn merge khi |
| --- | --- | --- |
| Test phân quyền (`tests/int/access.int.spec.ts`) | CI `check` | Khách đọc được đơn, cọc, hoa hồng, user, liên hệ hoặc tài khoản ngân hàng đối tác; khách thấy đối tác đã tắt; nhân viên sửa được user khác hoặc tự nâng quyền |
| `pnpm audit --audit-level=high` | Security `dependency-audit` | Có thư viện lỗ hổng mức high hoặc critical |
| Gitleaks | Security `secret-scan` | Commit chứa khoá, mật khẩu, token |
| CodeQL (`security-extended`) | Security `codeql` | Có cảnh báo bảo mật trong mã nguồn (miễn phí cho repo công khai; repo riêng tư cần GitHub Advanced Security) |
| Dependabot | `.github/dependabot.yml` | Mở PR cập nhật hằng tuần, gom nhóm Payload và Next/React |

Khi thêm collection hoặc trường nhạy cảm mới, thêm test tương ứng vào `access.int.spec.ts`.

Một số lỗ hổng chỉ gỡ được bằng `pnpm.overrides` trong `package.json` (hiện có `dompurify`, `happy-dom`). Gỡ override khi thư viện gốc đã cập nhật.

## Review bảo mật

PR chạm vào một trong các phần sau cần thêm **một lượt review bảo mật riêng** (agent khác, chỉ tập trung vào bảo mật), ngoài review thường:

- `access` của bất kỳ collection hoặc trường nào, `src/lib/access.ts`
- route công khai: đặt chỗ, tra cứu đơn, VietQR, cron, webhook
- xác thực, tài khoản, upload file
- dữ liệu cá nhân của khách (tên, số điện thoại, email)

## Cài đặt chủ dự án tự bật

- GitHub: Settings → Code security → Secret scanning và Push protection.
- GitHub: ruleset cho `main` (chặn push thẳng, bắt buộc `check`, `dependency-audit`, `secret-scan`).
- Xác thực 2 lớp cho GitHub, Vercel, Neon, Cloudflare.
- Mỗi nhân viên một tài khoản admin riêng, mật khẩu mạnh; khoá tài khoản khi nghỉ việc.

## Việc theo tính năng (chưa làm)

| Khi | Việc |
| --- | --- |
| Ngày 4, route đặt chỗ | Giới hạn tần suất theo IP và số điện thoại; Cloudflare Turnstile; giới hạn số đêm, số dòng, số lượng mỗi đơn để chống giữ hết phòng; validate toàn bộ input ở server, tự tính giá ở server (không tin giá từ client) |
| Ngày 4, tra cứu đơn | Bắt buộc cả mã đơn và số điện thoại; giới hạn số lần thử; không trả dữ liệu đơn khác |
| Ngày 4, VietQR | Chỉ trả thông tin ngân hàng của đối tác trong đơn, sau khi đơn ở trạng thái `deposit_pending` |
| Ngày 5, cron | Endpoint cron kiểm tra `Authorization: Bearer $CRON_SECRET` |
| Ngày 5, Telegram/email | Không đưa dữ liệu thừa của khách vào thông báo; token bot chỉ để trong biến môi trường |
| Ra mắt | Security headers và CSP trong `next.config.ts`; tắt GraphQL playground ở production; chính sách quyền riêng tư theo Nghị định 13/2023/NĐ-CP; xoá hoặc ẩn danh dữ liệu khách sau thời hạn lưu |
