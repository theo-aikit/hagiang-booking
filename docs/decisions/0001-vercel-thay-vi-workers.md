# 0001. Deploy trên Vercel thay vì Cloudflare Workers

**Ngày:** 2026-12-09

## Bối cảnh
Mục tiêu có MVP trong 1 tuần. Next.js và Payload chạy trên Vercel không cần chỉnh. Trên Workers cần adapter OpenNext, adapter D1/R2 tự viết hoặc Postgres qua Hyperdrive.

## Quyết định
Vercel (gói Pro khi bán thật) + Postgres Neon vùng Singapore. Cloudflare giữ DNS và R2.

## Hệ quả
Chi phí cao hơn Workers khi lưu lượng lớn. Có thể chuyển sang Workers bằng OpenNext sau mà không phải viết lại.
