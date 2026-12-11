# 0005. Thời hạn lưu dữ liệu khách và cách ẩn danh

**Ngày:** 2026-12-11

## Bối cảnh
Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và Nghị định 356/2025/NĐ-CP (hiệu lực 1/1/2026, thay Nghị định 13/2023) yêu cầu chỉ lưu dữ liệu cá nhân trong thời gian cần cho mục đích đã báo. Đơn đặt chỗ chứa tên, số điện thoại, email, Zalo, ghi chú của khách; nhật ký nhân viên thường chép lại những thông tin đó. Bảng kê hoa hồng và đối soát với đối tác cần mã đơn, dịch vụ và số tiền, không cần biết khách là ai.

## Quyết định
Cron hằng ngày (`src/lib/retention.ts`) ẩn danh đơn đã kết thúc (`completed`, `cancelled`, `expired`) khi quá hạn, tính từ ngày cuối của chuyến:
- 90 ngày: đơn hết hạn hoặc huỷ mà chưa có khoản cọc nào.
- 730 ngày (24 tháng): đơn đã cọc hoặc đã hoàn thành, để xử lý hoàn cọc và khiếu nại.

Ẩn danh = tên thành `[đã ẩn danh]`, xoá số điện thoại, email, Zalo, ghi chú của khách, ghi chú nhân viên (giữ dòng đổi trạng thái) và nội dung chuyển khoản của khoản cọc. Giữ mã đơn, dòng đơn, số tiền, % hoa hồng đã chốt. Không xoá hẳn đơn vì bảng kê hoa hồng tham chiếu tới đơn.

## Hệ quả
Số ngày nằm trong `RETENTION_DAYS` và được in ra trang chính sách quyền riêng tư; đổi số thì trang đổi theo, và phải tăng `CONSENT_VERSION`. Đơn ẩn danh không tra cứu được nữa (không còn số điện thoại). Đơn kẹt ở `deposited` (nhân viên quên chuyển `completed`) không bị ẩn danh: nhân viên cần đóng đơn sau chuyến đi. Thời hạn là đề xuất, cần luật sư xem cùng chính sách quyền riêng tư trước khi ra mắt.
