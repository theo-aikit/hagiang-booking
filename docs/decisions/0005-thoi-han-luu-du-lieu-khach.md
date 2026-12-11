# 0005. Thời hạn lưu dữ liệu khách và cách ẩn danh

**Ngày:** 2026-12-11

## Bối cảnh
Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và Nghị định 356/2025/NĐ-CP (hiệu lực 1/1/2026, thay Nghị định 13/2023) yêu cầu chỉ lưu dữ liệu cá nhân trong thời gian cần cho mục đích đã báo. Đơn đặt chỗ chứa tên, số điện thoại, email, Zalo, ghi chú của khách; nhật ký nhân viên thường chép lại những thông tin đó. Bảng kê hoa hồng và đối soát với đối tác cần mã đơn, dịch vụ và số tiền, không cần biết khách là ai.

## Quyết định
Cron hằng ngày (`src/lib/retention.ts`) ẩn danh đơn đã kết thúc (`completed`, `cancelled`, `expired`, và cả `deposited` nhân viên quên đóng) khi quá hạn, tính từ ngày cuối của chuyến:
- 90 ngày: đơn hết hạn hoặc huỷ mà chưa có khoản cọc nào.
- 730 ngày (24 tháng): đơn đã cọc hoặc đã hoàn thành, để xử lý hoàn cọc và khiếu nại.

Ẩn danh = tên và số điện thoại thành `[đã ẩn danh]` (trường bắt buộc vẫn hợp lệ khi nhân viên lưu lại đơn), xoá email, Zalo, ghi chú của khách, ghi chú nhân viên (chỉ giữ dòng đổi trạng thái do hệ thống ghi, nhận theo đúng nhãn trạng thái) và nội dung chuyển khoản của khoản cọc. Giữ mã đơn, dòng đơn, số tiền, % hoa hồng đã chốt. Không xoá hẳn đơn vì bảng kê hoa hồng tham chiếu tới đơn.

## Hệ quả
Số ngày nằm trong `RETENTION_DAYS` và được in ra trang chính sách quyền riêng tư; đổi số thì trang đổi theo, và phải tăng `CONSENT_VERSION`. Đơn ẩn danh không tra cứu được nữa (không còn số điện thoại). Chủ dự án đã đồng ý các thời hạn này (2026-12-11). Chính sách quyền riêng tư vẫn là bản nháp, cần luật sư xem trước khi ra mắt (#46).
