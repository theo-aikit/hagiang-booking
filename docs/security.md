# Security

## Kiểm tra tự động

| Kiểm tra | Ở đâu | Tác dụng |
| --- | --- | --- |
| Test phân quyền (`tests/int/access.int.spec.ts`) | CI `check`, chặn merge | Qua Local API với quyền của khách và nhân viên: khách không đọc được đơn, cọc, hoa hồng, user, tồn chỗ; không thấy, lọc hay sắp xếp theo liên hệ, ngân hàng, % hoa hồng (kể cả qua quan hệ); không thấy đối tác, phòng đã tắt, bài nháp; không ghi được tồn chỗ, media, user. Nhân viên không tạo, xoá, sửa user khác và không tự nâng quyền. Chưa test qua REST/GraphQL (đã kiểm tra thủ công lúc review) |
| `pnpm audit --audit-level=high` | Security `dependency-audit`, chặn merge | Thư viện có lỗ hổng mức high hoặc critical |
| Gitleaks | Security `secret-scan`, chặn merge | Commit chứa khoá, mật khẩu, token |
| CodeQL (`security-extended`) | Security `codeql` | Ghi cảnh báo vào tab Security; **không** chặn merge trừ khi bật luật code scanning trong ruleset. Miễn phí cho repo công khai; repo riêng tư cần GitHub Advanced Security |
| Dependabot | `.github/dependabot.yml` | Mở PR cập nhật hằng tuần, gom nhóm Payload và Next/React; không chặn gì |

Các action trong workflow được ghim theo commit SHA; Dependabot cập nhật SHA hằng tháng.

Khi thêm collection hoặc trường nhạy cảm mới, thêm test tương ứng vào `access.int.spec.ts`.

Một số lỗ hổng chỉ gỡ được bằng `pnpm.overrides` trong `package.json` (hiện có `dompurify`, `happy-dom`). `happy-dom` bị ép lên bản 21 dù `@lexical/headless` khai báo ^20; `tests/int/happydom-compat.int.spec.ts` kiểm tra các API mà Lexical dùng. Gỡ override khi thư viện gốc đã cập nhật.

## Đăng nhập

- Đã tắt khoá tài khoản sau nhiều lần sai (`maxLoginAttempts: 0`): mặc định của Payload cho phép bất kỳ ai khoá nhân viên ra khỏi `/admin` và dò email nào tồn tại.
- Bù lại: mật khẩu mạnh và rate limit theo IP trong app (`src/lib/apiGuard.ts`, hook `beforeOperation` của mọi collection, chỉ áp cho REST): đăng nhập 10 lần/phút, quên mật khẩu 5 lần/giờ, đặt lại mật khẩu 10 lần/giờ. Chỉ tính theo IP, không theo email, để không ai khoá được nhân viên. Mỗi request chỉ bị tính một lần (các lệnh đọc lồng nhau của Payload khi populate quan hệ, hay lệnh `overrideAccess` nội bộ, không bị tính). Biết trước: kẻ tấn công có nhiều IP (dải IPv6, proxy) vẫn thử được nhiều mật khẩu; bù bằng mật khẩu mạnh, và có thể thêm Turnstile cho đăng nhập sau này. Bộ đếm ở bảng `rate_limits`, ghi ngoài transaction của request nên lần bị từ chối vẫn được tính. Nên thêm luật ở edge (Vercel Firewall) khi lên Pro để chặn trước khi tới DB.
- Quên mật khẩu gửi email qua Resend (Ngày 5). Link đặt lại lấy từ `NEXT_PUBLIC_SITE_URL`, không từ header của request (chống Host header poisoning). Không đặt `serverURL` của Payload vì nó bật danh sách origin CSRF cứng, làm hỏng admin trên domain `*.vercel.app` hoặc `www`. Biết trước: thời gian phản hồi có thể lộ email nhân viên có tồn tại hay không (đã giới hạn 5 lần/giờ mỗi IP).
- Ảnh đại diện trong admin là ảnh mặc định, không dùng Gravatar (Gravatar gửi mã băm email nhân viên ra ngoài).
- DB trống thì tài khoản đầu tiên tạo ở `/admin` thành admin: luôn bật Vercel Deployment Protection cho bản Preview, và tạo admin ngay sau lần deploy production đầu tiên.

## API HTTP (issue #2)

- GraphQL tắt hẳn (`graphQL.disable`): admin và site không dùng, bớt một bề mặt phải test.
- Đọc REST không đăng nhập: 300 yêu cầu/5 phút mỗi IP; `limit` tối đa 50, `pagination=false` bị bỏ qua, `depth` tối đa 2. Nhân viên đã đăng nhập không bị giới hạn này. Local API (site dùng) không bị ảnh hưởng.
- `GET /api/availability/*`: 120 yêu cầu/5 phút mỗi IP.
- Test: `tests/int/launch.int.spec.ts` gọi thẳng handler REST của Payload.

## Header bảo mật (issue #9)

`next.config.ts` gửi cho mọi đường dẫn: CSP, HSTS (2 năm), `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`. CSP tĩnh (để trang vẫn render tĩnh) nên `script-src` có `'unsafe-inline'` cho script khởi động của Next; vẫn chặn script, khung, form và kết nối tới origin khác, plugin, `<base>`, và việc site bị nhúng vào trang khác. Bên thứ ba duy nhất là Turnstile; ảnh R2 lấy origin từ `R2_PUBLIC_URL` lúc build. E2E (`tests/e2e`) fail nếu site hoặc admin báo vi phạm CSP. Bản Preview cho thêm `https://vercel.live` (thanh công cụ Vercel). HSTS có `includeSubDomains`: mọi subdomain của domain thật phải chạy HTTPS. Thêm dịch vụ ngoài (bản đồ, analytics, chat) thì phải thêm origin vào CSP.

## Dữ liệu khách (issue #9)

- Chính sách quyền riêng tư: `/chinh-sach-bao-mat` và `/en/privacy` (`src/site/privacyText.ts`), theo Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP. Ô đồng ý ở giỏ hàng dẫn tới trang này; `CONSENT_VERSION` lưu trên đơn. Tên đơn vị vận hành và liên hệ lấy từ `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`. Bản nháp: cần luật sư xem trước khi ra mắt.
- Ẩn danh sau thời hạn lưu: cron hằng ngày, xem [quyết định 0005](decisions/0005-thoi-han-luu-du-lieu-khach.md).

## Review bảo mật

PR chạm vào một trong các phần sau cần thêm **một lượt review bảo mật riêng** (agent khác, chỉ tập trung vào bảo mật), ngoài review thường:

- `access` của bất kỳ collection hoặc trường nào, `src/lib/access.ts`
- route công khai: đặt chỗ, tra cứu đơn, VietQR, cron, webhook
- xác thực, tài khoản, upload file
- dữ liệu cá nhân của khách (tên, số điện thoại, email)

## Cài đặt chủ dự án tự bật

- GitHub: Settings → Code security → Secret scanning và Push protection.
- GitHub: ruleset cho `main` (chặn push thẳng, bắt buộc `check`, `dependency-audit`, `secret-scan`; thêm luật code scanning nếu muốn CodeQL chặn merge).
- Xác thực 2 lớp cho GitHub, Vercel, Neon, Cloudflare.
- Mỗi nhân viên một tài khoản admin riêng, mật khẩu mạnh; khoá tài khoản khi nghỉ việc.

## Route công khai đã có

- `GET /api/availability/rooms`: chỉ trả giá và số chỗ còn đặt được, chặn ở 5 (`quantity` của loại phòng cũng ẩn với khách); kiểm tra `ids` (1–20 số), `from`/`to` (ngày hợp lệ, từ hôm nay, tối đa 62 đêm, trong cửa sổ 180 ngày); loại phòng đọc bằng quyền khách nên phòng hoặc đối tác đã tắt bị bỏ qua. Test trong `tests/int/access.int.spec.ts`. Chưa có rate limit riêng (nằm trong rate limit `/api/*` trước khi ra mắt).
- `GET /api/availability/bus`: như trên cho xe khách; kiểm tra thêm `direction`; `seatsPerTrip` ẩn với khách. Tuyến của nhà xe đã tắt bị bỏ qua.
- Biết trước: khách vẫn dò được số chỗ chính xác tới 10 phòng hoặc 20 người bằng cách đổi số lượng và xem còn đặt được không. Chấp nhận ở mức hiển thị; rate limit (#2) và giới hạn mỗi đơn ở Ngày 4 làm việc dò tốn công hơn.

- `POST /api/book` (Ngày 4): chỉ nhận `application/json`, Origin phải trùng site (chống CSRF), body tối đa 16 KB. Validate toàn bộ input ở server; giá, cọc, `commissionPercent` đều lấy từ DB, không tin số tiền từ client. Giữ chỗ bằng `UPDATE ... WHERE total - held - sold >= qty` trong một transaction, khoá dòng theo thứ tự `(sku, day)`; hỏng một dòng là rollback cả đơn. Giới hạn: 8 dòng, 14 đêm mỗi dòng, 10 đơn vị mỗi sku mỗi ngày sau khi gộp dòng, 60 đơn vị-ngày mỗi đơn, 3 đơn đang chờ mỗi số điện thoại, 10 yêu cầu/giờ mỗi IP. Turnstile khi có `TURNSTILE_SECRET_KEY` (kiểm tra cả `action` và `hostname`); thiếu key ở production (`VERCEL_ENV=production`) thì từ chối mọi yêu cầu. Trả về chỉ mã đơn và tổng tiền. Log lỗi không kèm chi tiết DB (có thể chứa dữ liệu khách).
- `POST /api/booking/lookup` (Ngày 4): cần cả mã đơn và số điện thoại (POST để số điện thoại không nằm trong URL); sai bất kỳ cái nào đều trả cùng một 404. Không trả tên, số điện thoại, email, ghi chú nhân viên hay hoa hồng. Ngân hàng và VietQR chỉ hiện khi đơn ở `deposit_pending`, chỉ cho đối tác có trong đơn; mã QR tạo tại server (không gửi số tài khoản cho dịch vụ QR bên ngoài). Giới hạn 20 lần/15 phút mỗi IP và 10 lần/giờ mỗi mã + IP (để người biết mã không khoá được chủ đơn).
- Rate limit lưu ở bảng `rate_limits` (Postgres), key là SHA-256 có muối `PAYLOAD_SECRET`, không lưu IP hay số điện thoại thô. IP lấy từ header của Vercel (`x-real-ip` trước, rồi `x-vercel-forwarded-for`), IPv6 tính theo /64 (địa chỉ được mở đầy đủ trước khi cắt; `::ffff:a.b.c.d` tính như IPv4). **Nếu đặt Cloudflare proxy trước Vercel**, phải bật `TRUST_CF_CONNECTING_IP=true`, nếu không mọi khách bị tính chung một IP của Cloudflare.
- Đơn và tồn chỗ: hook `bookings` khoá dòng đơn (`SELECT ... FOR UPDATE`) trước khi nhả hoặc chuyển giữ thành bán, nên hai lần đổi trạng thái cùng lúc không nhả chỗ hai lần. Bộ đếm không bị kẹp về 0: lệch là CHECK constraint báo lỗi. Đơn còn giữ hoặc đã bán chỗ không xoá được (phải huỷ trước); chỉ admin được xoá.
- `GET /api/cron` (Ngày 5): cần `Authorization: Bearer $CRON_SECRET` (so sánh thời gian hằng); thiếu secret hoặc secret ngắn hơn 16 ký tự thì từ chối mọi lời gọi. Chỉ hết hạn đơn `requested`, `confirmed_by_staff`, `deposit_pending`, không bao giờ đơn `deposited`. Phản hồi và log chỉ có số lượng, không có dữ liệu khách.
- Endpoint bảng kê hoa hồng (`POST /api/commission-statements/generate`, `GET /api/commission-statements/:id/csv`): chỉ nhân viên đã đăng nhập. CSV vô hiệu hoá công thức (ô bắt đầu bằng `= + - @` được thêm `'`).
- Thông báo (Ngày 5): Telegram chỉ có mã đơn, dòng đơn, tổng tiền, hạn giữ chỗ và link admin; không có tên, số điện thoại, email, Zalo hay ghi chú của khách (nhóm chat Telegram nằm ngoài hệ thống). Email cho khách không chứa số điện thoại hay thông tin đối tác; link tra cứu chỉ có mã đơn (vẫn cần số điện thoại để xem). Token bot và API key chỉ ở biến môi trường, không ghi log. Ở production thiếu `RESEND_API_KEY` thì email bị bỏ (không ghi địa chỉ khách vào log như adapter console của Payload).
- Nhật ký xử lý đơn (`staffLog`) chỉ server ghi: mỗi lần đổi trạng thái và mỗi ghi chú (ô "Thêm ghi chú") kèm email người làm; gửi `staffLog` từ client bị bỏ qua. Giá, cọc, `commissionPercent`, tổng tiền trên đơn chỉ admin sửa được (bảng kê hoa hồng tính từ đó). Đơn tạo mới phải ở `requested`, không tạo thẳng `completed`.
- Biết trước (Ngày 5): form đặt chỗ gửi email tới địa chỉ khách nhập (giới hạn bởi Turnstile và 10 yêu cầu/giờ mỗi IP; nội dung không chứa chữ khách nhập). CSV của bảng kê đã gửi được tính lại từ đơn hiện tại, nên nếu admin sửa tiền trên đơn đã hoàn thành thì CSV có thể lệch tổng đã gửi. Email nhắc cọc gửi sau khi trả phản hồi (`after()`); ngoài request (script, seed) thì gửi ngay trong transaction.
- Biết trước: Giá đọc ngoài transaction: giá đổi giữa lúc báo giá và lúc giữ chỗ không bị bắt, chấp nhận vì nhân viên xác nhận lại từng đơn.

## Trang công khai Ngày 6

- Cẩm nang và trang chặng đọc với quyền khách: chỉ bài `published` (`draft: false`), chỉ homestay của đối tác đang hoạt động. Test: bài nháp không đọc được dù yêu cầu `draft: true` (`access.int.spec.ts`), sitemap không có đối tác tắt, dữ liệu mẫu hay bài nháp (`guides.int.spec.ts`).
- JSON-LD in nội dung từ CMS trong `<script>`: `<` được thay bằng `\u003c` nên tên hay mô tả không đóng được thẻ script. `LodgingBusiness` chỉ dùng trường công khai, không có liên hệ, ngân hàng hay hoa hồng.
- Bản Preview không cho máy tìm kiếm lập chỉ mục (robots chặn tất cả, `noindex`), nhưng vẫn cần Vercel Deployment Protection (#4).

## Việc theo tính năng (chưa làm)

| Khi | Việc |
| --- | --- |
| Ra mắt | Đặt `NEXT_PUBLIC_SITE_URL` riêng cho từng môi trường Vercel (Production và Preview), vì link trong email và Telegram lấy từ đó. Đặt `CRON_SECRET`, `RESEND_API_KEY` (xác minh domain gửi), `TELEGRAM_*`; cron đang chạy mỗi ngày (gói Hobby); khi có khách thật thì lên Pro và đổi lịch về mỗi giờ. Gói Hobby chỉ dành cho dùng phi thương mại. Bản thử trên domain `*.vercel.app`: đặt `SITE_NOINDEX=true` để Google không lập chỉ mục. Tạo Turnstile site key + secret (bắt buộc ở production). Đặt `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE` cho trang quyền riêng tư; nhờ luật sư xem chính sách và thời hạn lưu. Khi lên Pro: thêm luật rate limit ở Vercel Firewall cho `/api/users/login` và `/api/*` |
