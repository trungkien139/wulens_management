# Kế hoạch WULENS

## 1. Giữ API hoạt động khi yêu cầu lỗi

- [x] Chuyển lỗi từ route bất đồng bộ vào bộ xử lý của Express.
- [x] Kiểm tra đơn thiếu tồn, xuất quá tồn, sai dữ liệu và tìm đơn không tồn tại. API trả lỗi HTTP, rollback giao dịch và tiếp tục phục vụ yêu cầu sau đó.

## 2. Sửa kỳ báo cáo và quy tắc cập nhật đơn

- [x] Dùng ngày đặt cho bộ lọc đơn và ngày giao cho doanh thu. Kiểm tra báo cáo ở hai phía ranh giới tháng và năm theo giờ Việt Nam.
- [x] Xác nhận nháp trừ tồn lens và quà một lần. Gửi lại trạng thái đã giao giữ nguyên `deliveredAt`. Hủy và hoàn cạnh tranh chỉ trả tồn một lần.
- [x] Khóa luồng chuyển trạng thái. Đơn hủy hoặc hoàn trả tồn đã ghi nhận. Báo cáo doanh thu, số đơn còn hiệu lực và tổng giá trị khách cập nhật theo trạng thái.
- [x] Sửa thêm các trường hợp tồn bằng 0 ở một độ bị bỏ qua khi cảnh báo, dữ liệu có giá âm hoặc số độ trùng, thao tác kho trống, và danh sách kho giữ dữ liệu cũ sau khi tạo mẫu.
- [x] Bổ sung bộ kiểm thử API bằng `npm test` trong `api`. Toàn bộ 8 kiểm thử đạt ngày 10/12/2026.
- [x] Sửa lỗi tạo đơn có quà khi tiến trình dev giữ Prisma Client cũ. Tạo lại client khi chạy dev, build và kiểm thử. API kiểm tra cột theo dõi tồn quà trước khi nhận yêu cầu.
- [x] Chặn nhập hoặc hoàn tồn vượt giới hạn PostgreSQL. Kiểm thử xác nhận giao dịch rollback và trả HTTP 409 cho tồn lens hoặc quà vượt giới hạn.

## 3. Hoàn thiện thao tác trên web

- [x] Hoàn tất tạo đơn, xem chi tiết và đổi trạng thái, thêm mẫu lens, nhập xuất kho và xem chi tiết khách.
- [x] Cải thiện dashboard, thống kê, biểu mẫu và tìm kiếm. Dùng thanh điều hướng bên trái trên desktop và thanh điều hướng dưới trên điện thoại.
- [x] Kiểm tra bản build production bằng Chromium với schema kiểm thử riêng. Luồng tạo mẫu, nhập kho, xử lý đơn vượt tồn, lưu nháp, xác nhận, giao hàng, xem khách và đối chiếu doanh thu đều đạt. Kiểm tra bố cục tại chiều rộng 390 px và 1440 px.

## 4. Chuẩn bị chạy thử với người dùng

- [x] Chuẩn bị dữ liệu mẫu với 5 mẫu lens, 40 biến thể và tồn đầu kỳ. Có hướng dẫn trong [README.md](README.md) để nhập mẫu và kiểm tra lịch sử kho.
- [x] Bổ sung biểu mẫu đăng nhập cho web và xác thực HTTP Basic cho API, bắt buộc trong cấu hình production. Kiểm tra từ chối thông tin thiếu hoặc sai và cho phép truy cập bằng tài khoản thử.
- [x] Sao lưu trước và sau migration. Đã thử khôi phục bản sau migration vào database riêng và xác nhận đủ 5 mẫu, 40 biến thể và 2 migration.
- [x] Cấu hình hai dự án Vercel cho bản chạy thử và kết nối PostgreSQL trên Neon. Cấu hình hiện hỗ trợ một tài khoản vận hành.

## 5. Đơn hàng, kho và khuyến mãi

- [x] Hiển thị tổng đơn, số đơn hôm nay và thứ tự trong ngày. Lọc đơn theo ngày, tháng hoặc năm. Cập nhật màu từng trạng thái, nút đóng gói và cảnh báo thiếu mã vận đơn.
- [x] Chuyển tồn lens và giá bán sang đơn vị chiếc. Migration giữ tổng tiền đã lưu của đơn cũ. Tạo đơn theo đôi mặc định, chọn độ từng mắt, chọn cùng độ hoặc mua lẻ một chiếc.
- [x] Hỗ trợ giá theo chiếc và khuyến mãi mua 4 chiếc tặng 2 chiếc. Lens tặng hiển thị riêng với giá 0 đồng. Backend kiểm tra điều kiện, tính tiền và trừ tồn trong một giao dịch. Hủy hoặc hoàn đơn trả lens và phụ kiện theo số lượng đã trừ.
- [x] Thêm Kho V1 và Kho V2. Trang Kho lens mặc định hiển thị tất cả mẫu và có hai nút lọc ngay trên trang. Trang chi tiết từng kho, nhập/xuất và lịch sử hiển thị đúng phạm vi kho. Đơn hàng lấy tồn theo kho của từng mẫu. Mẫu mới bắt buộc chọn kho.
- [x] Ghi nhận nhập/xuất phụ kiện ở kho chung và báo sắp hết khi còn tối đa 10 chiếc. Gợi ý số lượng Khay đựng lens và Dung dịch ngâm lens theo tổng lens mua và tặng, giữ số đã sửa tay. Ẩn Dung dịch nhỏ mắt khỏi đơn mới và giữ tên trên đơn cũ.
- [x] Thêm xác nhận trước khi xóa sản phẩm hoặc quà. Phí vận chuyển để trống được lưu thành 0, số nhập được phân cách hàng nghìn.
- [x] Kiểm tra 14 ca API, build web và chạy Chromium ở chiều rộng 390 px. Kiểm tra lọc hai kho, nhập Kho V2, tạo đơn từ cả hai kho, thay đổi quà và phí vận chuyển. Kiểm thử migration với dữ liệu cũ và chạy seed hai lần trên cơ sở dữ liệu riêng.

## 6. Triển khai bản Kho V1/V2

- [x] Sao lưu Neon và áp dụng migration tạo V1/V2. Đã đối chiếu tồn kho, quà, lịch sử giao dịch và tổng tiền đơn cũ. Năm mẫu hiện có được gán vào V1 vì chưa có danh sách phân kho, nên V2 ban đầu trống. [Bản sao trước migration](backups/wulens-neon-before-warehouses-2026-12-10T235456.dump)
- [x] Kích hoạt API và web trên Vercel, cả hai ở trạng thái Ready. Kiểm tra trang đăng nhập và yêu cầu xác thực trên tên miền chính. Các luồng có đăng nhập được kiểm thử trên dữ liệu riêng. [Web](https://wulens-vercel-app.vercel.app/login) · [API](https://vercel.com/kien1392005-7176/wulens-vercel-api/GcMJGx4PamT6b4wkomUGZ4CkfqaV)

## 7. Nhập tồn thực tế và cập nhật tạo đơn

- [x] Nhập 85 mẫu và 3.773 chiếc từ [WULENS STOCK.xlsx](< WULENS STOCK.xlsx>) lên Neon và kiểm tra trên Vercel. V1 có 38 mẫu, 1.424 chiếc. V2 có 47 mẫu, 2.349 chiếc. Đã ẩn 5 mẫu thử và giữ lịch sử đơn hàng.
- [x] Tách mẫu cũ và mới theo bảng. Bổ sung 1.392 dòng tồn bằng 0 cho các độ còn trống. Kho lens có nút Điền giá cho mẫu chưa có giá và nút Xóa có xác nhận.
- [x] Gộp hai độ của một đôi trên một dòng ở danh sách và chi tiết đơn. Chiếc lẻ có dòng riêng. Trên form tạo đơn, dùng độ chiếc 1 và độ chiếc 2.
- [x] Tự điền giá bán mỗi chiếc ngay khi chọn mẫu trong form tạo đơn. Có thể sửa giá theo từng dòng. Chế độ Sale dùng ô giá sale riêng. Đã build và kiểm tra trên Chromium.
- [x] Triển khai bản tự điền giá cùng các công cụ mới lên Vercel ngày 11/12/2026. API và web ở trạng thái Ready; trang đăng nhập trả 200, các trang khác chuyển hướng đăng nhập. Chưa kiểm tra luồng có đăng nhập trên production.

## 8. Giá hàng loạt, kiểm kê và soạn đơn

- [x] Nhập giá từ Excel `.xlsx` hoặc CSV: chọn trang tính/cột, quy đổi giá theo cặp sang giá mỗi chiếc, xem trước SKU khớp/không khớp/trùng/lỗi trước khi xác nhận. API kiểm tra giá cũ và cập nhật nguyên tử để tránh ghi đè thay đổi đồng thời.
- [x] Ghép tên cột giá với SKU đã tách Cũ/Mới. Nếu một tên gốc ứng với nhiều SKU phiên bản, xem trước từng SKU riêng; hỗ trợ ghi chú trong tên cột và tên phiên bản thiếu dấu ngoặc.
- [x] Kiểm kê theo kho và độ: chỉ lưu các độ đã nhập số đếm, xem trước chênh lệch, bắt buộc lý do và ghi điều chỉnh có dấu vào lịch sử. API từ chối nếu tồn vừa đổi hoặc mẫu thuộc kho khác.
- [x] Danh sách soạn đơn theo ngày: gom lens theo mẫu/độ, hiện kho lấy, số chiếc và số chiếc tặng, kèm phụ kiện; lọc riêng đơn chưa gói đang thiếu mã vận đơn.
- [x] Double-check API với integration suite: 18 nhóm kiểm thử đạt, gồm cập nhật giá bị trùng/không khớp/lỗi và dữ liệu cũ thay đổi; kiểm kê tăng/giảm/khớp tồn và xung đột; soạn đơn nhiều kho, quà, thiếu vận đơn và đơn không còn cần gói.
- [x] Build production web thành công bằng `npx next build --webpack`. Build mặc định Turbopack bị giới hạn quyền tạo tiến trình phụ của môi trường hiện tại.
- [x] Deploy các tính năng lên Vercel ngày 11/12/2026. Neon đủ 8 migration và schema khớp, không cần migration mới. [Bản sao Neon trước deploy](backups/wulens-neon-before-deploy-2026-12-11T134054.dump)
- [ ] Áp dụng bảng giá lên Neon production qua trang Nhập giá hàng loạt (xem trước 75 dòng rồi xác nhận).

## 9. Tăng tốc thao tác trên production

- [x] Chuyển function API và web từ `iad1` (Mỹ) sang `sin1` (Singapore), cùng vùng với Neon `ap-southeast-1`, bằng `vercel.json` ở `api` và `web`. Trước đó mỗi truy vấn database đi khứ hồi Mỹ – Singapore.
- [x] Đo bằng log: API xử lý 4–7 ms nhưng web chờ 280–330 ms mỗi lần gọi vì request từ web sang API đi qua mạng công cộng. Chạy API ngay trong function của web (`API_EMBEDDED=1`, gọi qua cổng loopback). Dự án web build từ gốc repo với Root Directory `web`; dự án API vẫn giữ để nhận webhook Viettel Post. Nếu API nhúng lỗi, web tự chuyển về API riêng.
- [x] Thêm khung tải trang (`app/loading.tsx`), đánh thức API và Neon khi mở hoặc quay lại tab (`/backend/health`), bỏ middleware cho `/backend/`, ghi thời gian từng request vào log (`[timing]`).
- [x] Cache trang đã xem 30 giây (`experimental.staleTimes`), làm mới sau mỗi lần lưu. Tab và nút phản hồi ngay khi bấm; trạng thái đơn đổi trước khi server xác nhận, lỗi thì trở lại. Kiểm tra bằng Chromium trên schema tạm và deploy ngày 11/12/2026.
- [x] Gộp ghi lịch sử kho lens/quà thành một lệnh `createMany` trong tạo đơn, đổi trạng thái đơn và nhập/xuất kho. Sau khi tạo đơn hoặc tạo mẫu, web chuyển trang phía client thay vì tải lại toàn trang. 18 kiểm thử API đạt; đã deploy ngày 11/12/2026.

## 10. Nâng cấp ngày 11/12/2026

- [x] "Sắp hết" tính theo tổng tồn của mẫu: từ 1 đến 10 chiếc.
- [x] Sao lưu tự động mỗi ngày lúc 2 giờ sáng vào Vercel Blob riêng tư `wulens-backups`, giữ 30 bản; tải về và sao lưu ngay tại trang Cài đặt. Khôi phục vào database trống bằng `scripts/restore.ts`.
- [x] Sửa đơn nháp và đơn chờ xác nhận; chỉ phần chênh lệch được trừ hoặc hoàn kho.
- [x] Gõ số điện thoại tự điền khách cũ. In phiếu giao hàng.
- [x] Giá vốn theo mẫu (bình quân khi nhập kho), báo cáo lãi gộp và mẫu bán chạy. Gợi ý nhập hàng theo số bán 30 ngày, đủ cho 45 ngày.
- [x] Tài khoản nhân viên: không xem doanh thu, lãi, giá vốn; không sửa giá, xóa mẫu, quản lý tài khoản hay sao lưu.
- [x] Giao diện mới theo màu logo, tròng kính theo màu mẫu và thước tồn theo độ.
- [x] 23 kiểm thử API và các luồng trên Chromium đạt; đã áp dụng migration lên Neon và deploy. [Bản sao Neon trước nâng cấp](backups/wulens-neon-before-upgrade-2026-12-11T162842.dump)

## 11. Kế hoạch tiếp theo

1. **Deploy production.** Kết nối lại Vercel và triển khai code đã build; kiểm tra các trang nhập giá, kiểm kê, danh sách soạn đơn và luồng tạo đơn trên URL production.
2. **Áp dụng bảng giá.** Tệp hiện có 74 ô giá theo cặp. Sau khi ghép tên với SKU cũ/mới, dự kiến có 75 cập nhật (cột `CLE 6m` áp dụng cho hai SKU phiên bản); 10 mẫu không có giá trong tệp sẽ để trống. Xem trước đủ 75 dòng trên production rồi cập nhật Neon.
3. **Chốt dữ liệu còn thiếu.** Xác nhận độ của 9 chiếc Muse Brown tại V2!R38 trước khi ghi tồn. Thử khôi phục backup Neon trong môi trường riêng và thống nhất lịch backup.

**Lưu ý dữ liệu giá:** [WULENS STOCK.xlsx](data/WULENS%20STOCK.xlsx) có 74 ô giá theo cặp. Sau khi ghép tên cột với SKU cũ/mới, dự kiến có 75 mẫu được cập nhật (cột `CLE 6m` áp dụng cho hai SKU cũ/mới); 10 mẫu còn lại không có giá trong tệp nên tiếp tục để trống. Chưa ghi giá lên Neon production vì tính năng nhập cần được deploy trước và kết nối production không có trong phiên này.

## 12. Gợi ý mẫu lens và bỏ theo dõi vận chuyển (12/12/2026)

- [x] Ô chọn mẫu lens (tạo đơn, quà tặng, nhập / xuất kho) gợi ý theo chữ đang gõ, không phân biệt dấu, dùng được bằng bàn phím.
- [x] Bỏ trạng thái Đang giao, đơn vị vận chuyển, mã vận đơn và đồng bộ Viettel Post. Migration `20261212090000_remove_shipping_status` chuyển đơn đang giao về chờ xác nhận. Cột và bảng cũ vẫn giữ trong database.

## 13. Phân trang và đổi hàng (12/12/2026)

- [x] Phân trang theo số trang cho Đơn hàng (20 đơn/trang, vẫn nhóm theo ngày, số thứ tự trong ngày không đổi) và Khách hàng (24/trang).
- [x] Đơn đã giao chuyển Hoàn hàng chia hai trường hợp: khách không nhận nữa (hoàn kho như trước) hoặc đổi sản phẩm. Đổi sản phẩm có trang riêng `/orders/[id]/exchange`, kho chỉ cộng trừ phần chênh lệch, đơn giữ trạng thái Đã giao và giờ giao, lưu lịch sử đổi trong bảng `OrderExchange` (migration `20261212120000_order_exchange`, có trong sao lưu).

## 14. Mã vận đơn trở lại và kế hoạch đóng gói thành app (12/12/2026)

- [x] Thêm lại ô **Mã vận đơn** (chỉ ghi chú, không theo dõi trạng thái, không còn Viettel Post). Nhập khi tạo hoặc sửa đơn; đơn đã giao vẫn bổ sung hoặc xóa được ở mục Cập nhật đơn. Hiện trong chi tiết, danh sách, phiếu in, và tìm kiếm theo mã. Mã cũ trong database hiện lại, không cần migration.

### Đóng gói thành app (PWA): đã làm 12/12/2026

Mục tiêu: chủ shop và nhân viên mở wu.lens từ màn hình chính điện thoại như app thật, không qua thanh địa chỉ trình duyệt.

**Hướng chọn: PWA (cài từ trình duyệt).** Không cần tài khoản cửa hàng ứng dụng, không tốn phí, mỗi lần deploy lên Vercel là app tự cập nhật. Các bước:
1. Manifest: `web/app/manifest.ts` (tên wu.lens, `display: standalone`, màu nền paper `#f4f2ea`, màu chủ đạo `#4e5833`, `start_url: /`).
2. Icon: 192, 512 và bản maskable từ logo hiện có (`wulens-avatar.jpg`), thêm `apple-touch-icon` cho iPhone.
3. Cho phép manifest và icon truy cập không cần đăng nhập trong `web/proxy.ts` (trình duyệt tải chúng không kèm cookie khi kiểm tra cài đặt).
4. Service worker tối thiểu: chỉ lưu icon, font và trang offline "Không có mạng, thử lại". Không lưu dữ liệu đơn, kho hay khách để không hiện số liệu cũ; mọi thao tác ghi cần mạng.
5. Màn hình chính trên iPhone: thêm `viewport-fit=cover`, chừa vùng an toàn cho thanh dưới (BottomNav), kiểm tra thanh trạng thái.
6. Kiểm thử: Lighthouse mục PWA, cài thử trên iPhone (Safari, Chia sẻ, Thêm vào MH chính) và Android (Chrome, Cài đặt ứng dụng); đăng nhập, tạo đơn, đăng xuất trong chế độ standalone; cookie phiên giữ khi mở lại app.
7. Deploy bằng quy trình hiện tại (web từ gốc repo). Không cần đổi database hay API.

**Giai đoạn sau, chỉ khi cần:**
- Gói bằng Capacitor để đưa lên App Store / Google Play: cần tài khoản Apple Developer (99 USD/năm) và Google Play (25 USD một lần), mất 1 đến 2 tuần duyệt. Chỉ nên làm nếu cần thông báo đẩy hoặc máy quét mã vạch gốc.
- Thông báo đẩy (đơn mới, lens sắp hết): Web Push chạy được trên PWA, iPhone yêu cầu iOS 16.4 trở lên và app đã được thêm vào màn hình chính.
- Tên miền riêng (ví dụ app.wulens.vn) thay cho `wulens-vercel-app.vercel.app`: cấu hình trong dự án Vercel, cần mua tên miền.

Đã làm các bước 1 đến 5 của hướng PWA: `web/app/manifest.ts`, icon trong `web/public/icons` (192, 512, maskable, apple-touch-icon), `web/public/sw.js` chỉ giữ trang `/offline.html` và icon, `web/components/ServiceWorker.tsx`, `viewport-fit=cover`, `appleWebApp`, và thẻ hướng dẫn cài app ở **Cài đặt** (`InstallApp.tsx`, Android có nút cài một chạm). `web/proxy.ts` cho phép manifest, service worker, trang offline và icon không cần đăng nhập. Phiên đăng nhập vẫn 8 giờ (`sessionSeconds` trong `web/lib/auth.ts`).

