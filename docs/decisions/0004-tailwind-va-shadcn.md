# 0004. Tailwind CSS 4 và shadcn/ui cho web khách

**Ngày:** 2026-12-10

## Bối cảnh
Chủ dự án muốn dùng Tailwind và hỏi shadcn/ui có phải lựa chọn tốt không. Ngày 4 cần nhiều thành phần tương tác: giỏ hàng, hộp thoại, chọn ngày, chọn điểm đón.

## Quyết định
- Tailwind CSS 4 (cấu hình bằng `@theme` trong `src/site/globals.css`, plugin `@tailwindcss/postcss`).
- shadcn/ui kiểu new-york, nền Radix. Thành phần được chép vào `src/site/components/ui/` và thuộc về repo, sửa thoải mái.
- Màu, font, bán kính lấy từ token riêng (chàm, đá vôi, hồng tam giác mạch, Be Vietnam Pro), không dùng theme mặc định của shadcn để web không trông giống mọi site khác.
- Chỉ layout `(vi)` và `(en)` import `globals.css`, nên preflight của Tailwind không chạm vào admin Payload.

## Đã cân nhắc
- Mantine, Chakra, HeroUI: bộ thành phần đầy đủ nhưng là thư viện chạy lúc runtime, nặng hơn và khó đổi giao diện tận gốc.
- daisyUI: chỉ là class CSS, thiếu phần hành vi và trợ năng của hộp thoại, popover.
- Radix Themes: đẹp nhưng ít tuỳ biến hơn shadcn.

## Hệ quả
- Môi trường cloud hiện chặn `ui.shadcn.com`, nên `shadcn add` không chạy ở đây. Thành phần được chép tay theo mã nguồn shadcn. Trên máy chủ dự án, `pnpm dlx shadcn@latest add <tên>` chạy bình thường với `components.json`.
- Thêm phụ thuộc: `class-variance-authority`, `clsx`, `tailwind-merge`, `@radix-ui/react-*`.
- Tailwind chỉ quét `src/site` (`source("./")`). Link thường có màu chàm và gạch chân; vòng focus hồng đậm (`#a8285c`) để đủ tương phản.

## Cập nhật Ngày 4 (#23)

Đã chép tay thêm `sheet`, `dialog`, `select`, `calendar` (new-york, Tailwind 4, không có hiệu ứng vì không dùng tw-animate-css). Thêm phụ thuộc: `@radix-ui/react-dialog`, `@radix-ui/react-select`, `react-day-picker` 9, `lucide-react` (icon).

- Sheet: giỏ nhanh, mở khi bấm "Thêm vào giỏ" hoặc nút giỏ trên header (bấm thường; Ctrl/Cmd hoặc không có JavaScript thì vẫn là link tới trang giỏ).
- Dialog: xác nhận xoá dòng trong giỏ; khung chọn ngày ở trang homestay.
- Select: điểm đón trong giỏ. Form tìm xe vẫn dùng `<select>` gốc vì là form GET phải chạy được khi không có JavaScript.
- Calendar: chọn ngày nhận/trả phòng, tính ngày theo giờ Việt Nam (`timeZone="Asia/Ho_Chi_Minh"`), tối đa 62 đêm; không có JavaScript thì dùng ô ngày gốc trong `<noscript>`.
