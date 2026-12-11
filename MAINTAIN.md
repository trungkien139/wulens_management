# MAINTAIN.md: Bảo trì và chịu lỗi cho wu.lens

Trạng thái: **ĐÃ DUYỆT 12/12/2026, ĐANG THỰC HIỆN.** Phần mã đã **deploy lên production 12/12/2026**. Các việc chờ bạn xem mục 12.
File này vừa là kế hoạch vừa là chỗ theo dõi: sau mỗi hạng mục hoàn thành, cập nhật cột Trạng thái và mục 10 (Nhật ký).

Quy ước trạng thái: `[ ]` chưa làm · `[~]` đang làm · `[x]` xong · `[-]` bỏ qua (kèm lý do).

---

## 1. Mục tiêu và tóm tắt đề xuất

**Mục tiêu của bạn:** khi mất mạng hoặc hệ thống sập, shop vẫn bán hàng được và không mất dữ liệu.

**Tóm tắt đề xuất (đọc phần này trước):**

| Câu hỏi                                      | Trả lời ngắn                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Có cần Kafka không?                         | **Chưa.** Kafka hợp với hệ thống hàng nghìn sự kiện mỗi giây và nhiều đội. wu.lens có 5 đến 7 người dùng, vài chục đơn mỗi ngày. Vận hành Kafka (máy chủ riêng, theo dõi, nâng cấp) tốn công hơn cả app. Thay bằng hàng đợi trong chính database và hàng đợi trên điện thoại (mục 5, 6). |
| Có cần HAProxy không?                       | **Chưa.** HAProxy chia tải giữa nhiều máy chủ do bạn tự thuê. Hiện app chạy trên Vercel, Vercel đã tự chia tải nhiều vùng. Thêm HAProxy chỉ có ích khi bạn chuyển sang tự chạy máy chủ (mục 7, phương án C).                                                                                                  |
| Cái gì thực sự cứu shop khi mất mạng?   | **Chế độ offline trên điện thoại** (mục 5): xem hàng và khách đã tải về, ghi đơn vào hàng đợi, có mạng thì tự đồng bộ. Đây là việc giá trị nhất.                                                                                                                                                           |
| Cái gì cứu dữ liệu khi sập?              | **Sao lưu ra ngoài Vercel + kiểm tra khôi phục định kỳ** (mục 4). Hiện sao lưu chỉ nằm trong Vercel Blob và một máy cá nhân.                                                                                                                                                                                                |
| Cái gì cứu shop khi Vercel hoặc Neon sập? | **Trang khẩn cấp chỉ đọc + hệ thống dự phòng bật tay** (mục 7).                                                                                                                                                                                                                                                                    |
| Biết sập sớm thế nào?                     | **Giám sát và báo động qua điện thoại** (mục 8). Hiện chưa có.                                                                                                                                                                                                                                                                   |

Thứ tự đề nghị: **Giai đoạn 1** (giám sát, sao lưu ngoài, quy trình phát hành an toàn) rồi **Giai đoạn 2** (offline) rồi **Giai đoạn 3** (dự phòng). Giai đoạn 4 (Kafka, HAProxy) chỉ khi đạt điều kiện ở mục 9.

---

## 2. Hiện trạng (đã kiểm tra)

| Thành phần        | Hiện tại                                                                                                                                   | Điểm yếu                                                                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web + API           | Vercel, vùng sin1, API chạy ngay trong function của web (`API_EMBEDDED=1`); dự án API riêng làm đường dự phòng qua `API_URL` | Một nhà cung cấp. Vercel sập thì cả hai cùng sập.                                                                                            |
| Database            | Neon Postgres, ap-southeast-1                                                                                                                | Một database, một vùng. Cần xác nhận gói Neon có khôi phục theo thời điểm (PITR) và lưu bao lâu.                                     |
| Sao lưu tự động | Vercel Cron `0 19 * * *` (2 giờ sáng giờ Việt Nam) lưu file `.json.gz` vào Vercel Blob (riêng tư), giữ 30 bản                  | Mỗi ngày một lần, nên có thể mất tối đa gần 24 giờ dữ liệu. Cùng nhà cung cấp với app. Chưa có kiểm tra khôi phục định kỳ. |
| Sao lưu thủ công | `pg_dump` vào thư mục `backups/` trên máy bạn trước mỗi lần cập nhật database                                                | Một bản duy nhất trên một laptop, chứa tên, SĐT, địa chỉ khách thật. Thư mục này không có mã hóa.                                |
| Giám sát          | Chưa có. Có `/api/health`; cần xác nhận nó có thật sự truy vấn database hay không                                              | Sập mà không ai biết cho đến khi nhân viên báo.                                                                                             |
| Offline             | Chỉ có trang "Không có kết nối mạng". Không có dữ liệu offline, không ghi được khi mất mạng                                 | Mất mạng là ngừng bán trên app.                                                                                                                |
| Phát hành         | Deploy tay bằng `vercel deploy --prod`. Sao lưu và migration chạy tay                                                                  | Dễ quên bước, chưa có môi trường thử có dữ liệu giống thật.                                                                           |
| Đăng nhập        | Phiên 8 giờ, nhân viên bị khóa được ngay                                                                                            | Chưa có quy trình khi mất điện thoại.                                                                                                         |

---

## 3. Các tình huống sự cố cần che

| # | Tình huống                                                                                   | Khả năng                 | Hậu quả hiện tại                       | Giải pháp (mục) |
| - | ---------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------ | ------------------ |
| A | Mạng của shop hoặc của một điện thoại bị mất                                         | Cao                        | Không xem, không ghi được             | 5                  |
| B | Vercel gặp sự cố (web không vào được)                                                  | Thấp, vài giờ mỗi năm | Cả shop ngừng                            | 7, 8               |
| C | Neon gặp sự cố hoặc hết hạn mức                                                         | Thấp                      | Web lên nhưng báo lỗi dữ liệu        | 4, 7               |
| D | Dữ liệu hỏng do lỗi người dùng hoặc lỗi phần mềm (xóa nhầm, bản cập nhật lỗi) | Trung bình                | Mất dữ liệu, tồn kho sai               | 4, 6               |
| E | Bản cập nhật mới bị lỗi                                                                  | Trung bình                | App hỏng sau deploy                       | 6                  |
| F | Mất điện thoại hoặc lộ mật khẩu                                                        | Trung bình                | Người lạ xem được khách, giá, tồn | 8                  |
| G | Mất tài khoản Vercel, Neon hoặc Blob (bị khóa, quên 2FA)                                | Thấp                      | Mất cả hệ thống                        | 4, 7               |

---

## 4. Sao lưu và khôi phục (làm trước, rẻ và quan trọng nhất)

Nguyên tắc **3-2-1**: 3 bản, 2 nơi khác nhau, 1 bản ngoài hệ thống đang chạy.

| ID  | Hạng mục                                                                                                                                                                                           | Ghi chú                                                                                                                     | Trạng thái |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 4.1 | Xác nhận gói Neon: PITR bao nhiêu ngày, có tạo nhánh (branch) để thử khôi phục không                                                                                                   | Chỉ kiểm tra, không tốn công                                                                                            | `[ ]`      |
| 4.2 | Sao lưu thứ hai **ngoài Vercel**: bản `pg_dump` mã hóa tự động đẩy lên Cloudflare R2 hoặc Backblaze B2 (hoặc Google Drive của shop). Chạy bằng GitHub Actions hoặc Cron    | Cần tài khoản dịch vụ lưu trữ thứ hai và khóa mã hóa do bạn giữ (ghi ở nơi an toàn, không để trong repo) | `[~]`      |
| 4.3 | Tăng tần suất: mỗi 6 giờ (hiện 24 giờ). Giữ 7 ngày mỗi 6 giờ, 30 ngày mỗi ngày, 12 tháng mỗi tháng                                                                                  | Vercel Hobby giới hạn cron; có thể chuyển lịch sang GitHub Actions                                                     | `[~]`      |
| 4.4 | (Đã tự động: workflow `restore-drill.yml` chạy mùng 1 hằng tháng, tự bỏ qua đến khi có khóa R2.) Kiểm tra khôi phục **mỗi tháng**: tải bản sao lưu, khôi phục vào database trống (script `api/scripts/restore.ts` đã có), so số dòng và vài đơn mẫu, ghi vào Nhật ký | Một bản sao lưu chưa từng khôi phục thử thì chưa đáng tin                                                        | `[x]`      |
| 4.5 | Báo động khi sao lưu thất bại hoặc quá 12 giờ chưa có bản mới                                                                                                                           | Gắn vào mục 8                                                                                                             | `[~]`      |
| 4.6 | Dọn bản sao lưu cá nhân trong `backups/`: mã hóa hoặc chuyển vào ổ an toàn, bỏ tệp `wulens-preview-login.md` khỏi thư mục dự án                                               | Có dữ liệu khách thật                                                                                                   | `[ ]`      |
| 4.7 | Xuất bản sao lưu **dạng đọc được** (CSV: đơn, khách, tồn kho). Đã có nút **Xuất ra Excel** trong Cài đặt; chủ shop tải mỗi tuần và cất vào Google Drive                                                             | Khi mọi hệ thống hỏng, shop vẫn mở được Excel và biết ai đặt gì                                                | `[~]`      |

**Mục tiêu đề nghị:** mất dữ liệu tối đa **6 giờ** (RPO), khôi phục xong trong **2 giờ** (RTO) khi database hỏng.

---

## 5. Chế độ offline trên điện thoại (che tình huống A)

Đây là phần làm cho "mất mạng vẫn dùng được". Phạm vi chọn có chủ đích, để không làm sai tồn kho.

**Phạm vi đã chốt (theo quyết định của bạn, 12/12/2026):**
- **Xem:** các trang hay dùng (tổng quan, đơn, tạo đơn, danh sách soạn, kho, nhập xuất, khách) và 10 đơn gần nhất được lưu sẵn trên máy, làm mới mỗi 15 phút khi có mạng. Dải báo "Đang offline" ghi giờ tải dữ liệu để không ai tưởng đó là số mới.
- **Ghi:** mọi thao tác của shop (tạo, sửa, đổi, hoàn đơn, cập nhật vận đơn, nhập xuất, kiểm kê kho) được lưu vào hàng đợi trên máy khi mất mạng. Có mạng thì tự gửi lần lượt theo thứ tự.
- **Nếu máy chủ từ chối** (ví dụ hết hàng): thao tác đó **không được thực hiện**, dải báo đỏ hiện ngay, mục "Thao tác chờ gửi" ghi rõ lý do, máy chủ ghi log (hiện trong Cài đặt của chủ shop). Nhân viên chọn Gửi lại hoặc Bỏ.
- **Luôn cần mạng:** tài khoản nhân viên, sao lưu, xem trước giá.
- Hạn chế đã biết: dữ liệu xem offline chỉ là bản đã tải; tồn kho trên máy là ước lượng. Hai người offline cùng bán chiếc cuối thì người gửi sau bị từ chối.

**Cách đồng bộ an toàn:**

1. Mỗi yêu cầu ghi có **khóa chống trùng** (idempotency key) do điện thoại sinh. Gửi lại nhiều lần vẫn chỉ tạo một đơn. Hiện API **chưa có**, phải thêm trước.
2. Có mạng thì hàng đợi gửi lần lượt theo thứ tự.
3. Nếu server từ chối (ví dụ hết hàng lúc đồng bộ): đơn không biến mất, chuyển sang "Cần xử lý" kèm lý do, nhân viên sửa hoặc hủy. Đơn offline **không trừ tồn cho tới khi server nhận**, nên tồn trên máy chỉ là ước lượng.
4. Mã đơn `LHxxxx` do server cấp khi đồng bộ; mã tạm chỉ để nhận diện trên máy.

**Rủi ro cần chấp nhận:** hai nhân viên offline cùng bán chiếc cuối cùng, người đồng bộ sau bị từ chối. Với 5 đến 7 người, hiếm, và có "Cần xử lý" để giải quyết.

| ID  | Hạng mục                                                                                                                                                                                                | Trạng thái |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 5.1 | API: khóa chống trùng cho `POST /orders` và sửa vận đơn, lưu trong bảng riêng, hạn 7 ngày                                                                                                  | `[x]`      |
| 5.2 | Web: lưu dữ liệu xem vào IndexedDB, làm mới mỗi lần mở app khi có mạng, nhãn thời điểm dữ liệu                                                                                           | `[x]`      |
| 5.3 | Web: hàng đợi ghi (IndexedDB), thử lại khi có mạng, trạng thái Đang chờ / Cần xử lý, nút Thử lại                                                                                         | `[x]`      |
| 5.4 | Service worker: lưu trang app (đã đăng nhập) để mở được offline; **không** lưu trang chứa số liệu doanh thu cho nhân viên                                                        | `[x]`      |
| 5.5 | Giao diện: dải báo "Đang offline" cố định, vô hiệu hóa các nút không hỗ trợ offline kèm lý do                                                                                            | `[x]`      |
| 5.6 | Bảo mật dữ liệu trên máy: các trang đã lưu bị xóa mỗi lần đăng nhập hoặc đăng xuất; trang của nhân viên không chứa giá vốn (API đã lọc). Hàng đợi chưa gửi được giữ lại qua đăng xuất để không mất đơn | `[x]`      |
| 5.7 | Kiểm thử trên iPhone và Android thật: bật chế độ máy bay, tạo 3 đơn, bật mạng, xác nhận đủ 3 đơn, không trùng                                                                      | `[~]`      |

Ước lượng công: khoảng 4 đến 6 ngày làm việc. iPhone có thể xóa dữ liệu lưu trên máy nếu không dùng app lâu (khoảng 7 ngày với Safari, ít bị hơn với app đã thêm vào màn hình chính). Vì vậy hàng đợi chưa đồng bộ phải được nhắc rõ trên màn hình.

---

## 6. Phát hành an toàn và quan sát (che tình huống D, E)

| ID  | Hạng mục                                                                                                                                                                                          | Ghi chú                                                               | Trạng thái |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------ |
| 6.1 | Script một lệnh `scripts/release.sh` (đã dùng cho lần deploy này): sao lưu database, chạy migration, deploy, kiểm tra nhanh, dừng nếu bước nào lỗi                                                                             | Thay cho các bước tay hiện nay                                     | `[x]`      |
| 6.2 | Quy tắc migration "mở rộng rồi thu gọn": thêm cột trước, bỏ cột ở lần sau, để bản cũ và mới chạy được cùng một database và quay lại được                              | Bản bỏ trạng thái Đang giao vừa rồi đã làm theo hướng này | `[ ]`      |
| 6.3 | Quay lại bản trước bằng `vercel rollback` (vài phút). Ghi lệnh vào runbook, thử một lần                                                                                               |                                                                        | `[ ]`      |
| 6.4 | Môi trường thử: nhánh Neon (copy dữ liệu, đã ẩn thông tin khách) để thử migration trước khi chạy production                                                                       | Tránh dùng dữ liệu khách thật khi thử                           | `[ ]`      |
| 6.5 | Chạy bộ test API (`npm test`) tự động mỗi lần đẩy mã (GitHub Actions). Hiện thư mục dự án **chưa là git repo**, cần khởi tạo và đưa lên một kho riêng tư trước | Cũng là một bản sao lưu mã nguồn                                | `[~]`      |
| 6.6 | Nhật ký thao tác: ai đổi giá, đổi hàng, hủy, xóa lúc nào (đã đề xuất ở danh sách tính năng)                                                                                   | Hỗ trợ truy vết khi dữ liệu sai                                   | `[ ]`      |
| 6.7 | Giới hạn mềm: cảnh báo nếu một người hủy hoặc hoàn nhiều đơn bất thường trong một ngày                                                                                          | Tùy chọn                                                             | `[ ]`      |

---

## 7. Hệ thống dự phòng (che tình huống B, C, G)

Ba phương án, từ rẻ đến đắt. **Đề nghị bắt đầu bằng A, thêm B khi shop thấy cần, bỏ qua C trừ khi đạt điều kiện ở mục 9.**

### Phương án A: Trang khẩn cấp chỉ đọc (BỎ QUA: bạn chọn phương án B)

Khi web chính không vào được, nhân viên mở một địa chỉ khác để **xem** tồn kho, khách và đơn gần nhất.

- Một trang tĩnh sinh tự động từ bản sao lưu mỗi 6 giờ, đẩy lên nơi lưu trữ khác Vercel (Cloudflare Pages hoặc R2), bảo vệ bằng mật khẩu.
- Đủ để biết còn hàng không, khách nào, đơn nào đang chờ giao. Không ghi được; việc cần ghi thì ghi tay (sổ hoặc ghi chú) rồi nhập lại sau.
- Chi phí thấp, công khoảng 1 đến 2 ngày.

| ID   | Hạng mục                                                                                            | Trạng thái |
| ---- | ----------------------------------------------------------------------------------------------------- | ------------ |
| 7A.1 | Job xuất dữ liệu chỉ đọc mỗi 6 giờ (đơn 30 ngày, khách, tồn kho) đã bỏ giá vốn      | `[-]`      |
| 7A.2 | Trang tĩnh trên nhà cung cấp khác, có mật khẩu, có nhãn "Dữ liệu lúc …"                 | `[-]`      |
| 7A.3 | Tờ hướng dẫn ngắn dán ở shop: địa chỉ trang khẩn cấp, mật khẩu ở đâu, cách ghi tạm | `[-]`      |

### Phương án B: Chạy dự phòng bật tay (ĐÃ CHỌN)

Có sẵn một bản app thứ hai ở nhà cung cấp khác (Fly.io, Render hoặc một máy ảo nhỏ ở Singapore) trỏ tới một **database dự phòng** nhận dữ liệu từ Neon.

- Database dự phòng nhận bản sao lưu 6 giờ một lần (hoặc sao chép liên tục nếu gói hỗ trợ). Khi Vercel hoặc Neon sập: bật bản dự phòng, báo mọi người dùng địa chỉ dự phòng. **Có thể mất tới 6 giờ dữ liệu** và phải nhập lại sau khi hệ thống chính hồi phục.
- Cần quy trình chuyển đổi rõ ràng, và quy trình **đưa dữ liệu ngược về** hệ thống chính sau sự cố, nếu không sẽ có hai nguồn dữ liệu khác nhau.
- Chi phí hàng tháng nhỏ (vài chục nghìn đến vài trăm nghìn đồng, cần kiểm tra bảng giá hiện hành), công khoảng 3 đến 5 ngày kèm một buổi diễn tập.
- Mỗi lần có migration phải áp dụng cho cả hai; thêm vào script `release`.

**Theo dõi phương án B:**

| ID | Hạng mục | Trạng thái |
|---|---|---|
| 7B.1 | `Dockerfile` ở gốc dự án: chạy web + API nhúng, tự migration khi khởi động. Đã build và chạy thử | `[x]` |
| 7B.2 | `deploy/standby/docker-compose.yml`: Postgres dự phòng + app + công cụ `refresh`. Đã thử nạp một bản sao lưu vào database trắng, đăng nhập, xem đơn và kho | `[x]` |
| 7B.3 | `deploy/standby/refresh.sh`: làm trống database dự phòng rồi nạp bản R2 mới nhất. Chạy tay hoặc đặt lịch 6 giờ. **Chưa thử với R2 thật** vì chưa có khóa R2 | `[~]` |
| 7B.4 | Chọn máy chủ dự phòng (VPS Singapore hoặc Fly.io/Render) và tạo tài khoản | `[ ]` chờ bạn |
| 7B.5 | Diễn tập chuyển sang dự phòng và chuyển ngược về (đo thời gian, ghi vào Nhật ký) | `[ ]` |
| 7B.6 | Quy trình chuyển ngược: sau sự cố, nhập lại dữ liệu đã ghi trên dự phòng vào hệ thống chính (xem runbook mục 13) | `[ ]` |

### Phương án C: Tự chạy máy chủ có HAProxy (chưa đề nghị)

HAProxy đứng trước 2 máy chủ app, mỗi máy kiểm tra sức khỏe, máy nào chết thì HAProxy dồn lưu lượng sang máy còn lại; database có máy chính và máy phụ tự chuyển (Patroni hoặc pg_auto_failover).

- Cần ít nhất 4 máy (2 app, 2 database) cộng thêm HAProxy thứ hai (bằng không HAProxy lại là điểm chết duy nhất), có người trực và biết vận hành.
- Chi phí và công bảo trì lớn hơn nhiều so với rủi ro của một shop 5 đến 7 người. Vercel và Neon đã cung cấp sẵn phần chia tải và sao lưu mà phương án này tự dựng lại.
- Chỉ có lý khi: số người dùng tăng mạnh, cần chạy tại chỗ trong mạng LAN của shop, hoặc có yêu cầu không dùng đám mây.

---

## 8. Giám sát, báo động và vận hành

| ID  | Hạng mục                                                                                                                                                                                | Ghi chú                                                        | Trạng thái |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------ |
| 8.1 | Nâng `/api/health` thành kiểm tra sâu: truy vấn database, trả mã lỗi nếu không được                                                                                        | Hiện cần xác nhận nó chỉ trả "ok" hay có chạm database | `[x]`      |
| 8.2 | Dịch vụ giám sát bên ngoài (UptimeRobot hoặc Better Stack, có gói miễn phí) ping `/api/health` mỗi 1 đến 5 phút                                                          | Báo qua Telegram, email hoặc SMS                              | `[~]`      |
| 8.3 | Báo động sao lưu: nếu chưa có bản mới sau 12 giờ thì báo                                                                                                                      | Liên kết 4.5                                                  | `[~]`      |
| 8.4 | Theo dõi lỗi (Sentry gói miễn phí): gom lỗi JavaScript và lỗi API, báo lỗi mới                                                                                                 |                                                                 | `[ ]`      |
| 8.5 | Theo dõi mức dùng Neon và Vercel (dung lượng, giờ chạy, băng thông), báo khi chạm 80%                                                                                         | Hết hạn mức cũng là một dạng sập                        | `[ ]`      |
| 8.6 | Bật xác thực hai lớp (2FA) cho tài khoản Vercel, Neon, GitHub, nhà cung cấp lưu trữ phụ; cất mã khôi phục ở nơi an toàn, có **hai người** biết                | Che tình huống G                                              | `[ ]`      |
| 8.7 | Quy trình mất điện thoại: khóa tài khoản trong Cài đặt, đổi mật khẩu, xem nhật ký (6.6). Cân nhắc rút ngắn phiên đăng nhập trên app (hiện 8 giờ)              | Cần bạn quyết định thời hạn phiên                       | `[x]`      |
| 8.8 | (Dependabot đã bật mỗi tháng; `npm audit` 12/12/2026: web sạch, API còn cảnh báo `zod` lồng trong thư viện Vercel Blob, không nằm trên đường xử lý yêu cầu, bản sửa buộc hạ cấp nên chấp nhận.) Lịch bảo trì: hằng tháng cập nhật thư viện (kiểm tra lỗ hổng bằng `npm audit`), xem lại hạn mức, thử khôi phục (4.4); hằng quý xoay mật khẩu chủ shop và khóa |                                                                 | `[~]`      |
| 8.9 | Trang trạng thái nội bộ trong Cài đặt: thời gian sao lưu gần nhất, kích thước database, số đơn chờ đồng bộ                                                           | Chủ shop thấy nhanh hệ thống có ổn không                 | `[~]`      |
| 8.10 | Báo động qua **Zalo** khi sao lưu lỗi, hệ thống không phản hồi, có thao tác offline bị từ chối | Cần Zalo Official Account (OA) và token API. Trong lúc chờ, GitHub Actions gửi email khi sao lưu hoặc kiểm tra sống bị lỗi | `[ ]` chờ bạn |

---

## 9. Kafka và HAProxy: khi nào mới nên dùng

**Kafka** (hệ thống truyền sự kiện). Chỉ cân nhắc khi **có ít nhất hai** điều kiện sau:

- Có nhiều hệ thống cần nhận cùng một sự kiện (ví dụ: kế toán, Zalo/SMS, kho thứ hai, báo cáo) và chúng hỏng độc lập nhau.
- Hàng trăm sự kiện mỗi giây trở lên, hoặc cần phát lại lịch sử sự kiện.
- Có người chuyên vận hành.

Trước đó, **thay thế nhẹ hơn** và đủ cho shop:

- **Bảng hàng đợi trong Postgres (transactional outbox):** khi tạo đơn, ghi luôn một dòng "việc cần làm" (gửi Zalo, xuất kế toán) trong cùng giao dịch; một job nhỏ xử lý và thử lại. Không mất việc khi sập giữa chừng, không thêm hệ thống mới.
- **Hàng đợi có sẵn dạng dịch vụ** (ví dụ QStash hoặc Vercel Queues) nếu cần thử lại tự động từ ngoài.
- Hàng đợi ghi trên điện thoại (mục 5), chính là "Kafka phía máy khách" cho tình huống mất mạng.

**HAProxy:** chỉ khi chuyển sang phương án C ở mục 7. Trên Vercel không có chỗ cho nó.

**Điều kiện xem lại quyết định này:** số người dùng vượt 30, hoặc có chi nhánh thứ hai, hoặc cần liên thông phần mềm kế toán/kho khác. Ghi quyết định vào mục 11.

---

## 10. Nhật ký thực hiện

| Ngày      | Hạng mục           | Kết quả   | Người làm |
| ---------- | -------------------- | ----------- | ------------ |
| 12/12/2026 | Lập kế hoạch này | Chờ duyệt | Claude       |

---

## 11. Quyết định và câu hỏi (đã trả lời)

**Lộ trình (đã duyệt):**

| Giai đoạn                    | Nội dung                                   | Công ước tính                        | Chi phí hằng tháng ước tính                                              |
| ------------------------------ | ------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------ |
| 1. Nền tảng (nên làm ngay) | 4.1 đến 4.7, 6.1 đến 6.5, 8.1 đến 8.9 | 3 đến 4 ngày                          | Gần như 0 (các gói miễn phí); lưu trữ sao lưu phụ vài nghìn đồng |
| 2. Offline                     | Mục 5                                      | 4 đến 6 ngày                          | 0                                                                              |
| 3. Dự phòng                  | 7A, rồi 7B nếu cần                       | 1 đến 2 ngày (A), 3 đến 5 ngày (B) | A: gần 0; B: vài chục đến vài trăm nghìn đồng                        |
| 4. Kafka, HAProxy              | Chưa làm, xem mục 9                      |                                          |                                                                                |

Các con số chi phí và công là ước tính, cần kiểm tra bảng giá hiện hành của từng nhà cung cấp trước khi mua.

**Câu hỏi cần bạn trả lời:**

1. Bạn đồng ý **không** dùng Kafka và HAProxy ở giai đoạn này, thay bằng hàng đợi Postgres và hàng đợi trên điện thoại? Nếu vẫn muốn dùng, cho tôi biết lý do (ví dụ học tập, có kế hoạch mở rộng) để tôi thiết kế cho đúng. -- Không cần dùng Kafka và HAProxy
2. Mức mất dữ liệu chấp nhận được khi sập: **6 giờ** (đề nghị), hay cần ngắn hơn? -- 6 giờ là hợp lí
3. Shop có chấp nhận ghi tạm bằng tay khi cả Vercel sập (phương án A), hay cần ghi được ngay (phương án B)? -- Phương án B, khi sập có thể làm ở chế độ offline
4. Offline có cần ghi đơn mới, hay chỉ cần xem là đủ? (Ghi đơn cần thêm công và có rủi ro hết hàng khi đồng bộ.) ở chế độ offline có thể Write, nhưng khi có mạng để đồng bộ , sẽ báo lỗi và không thực hiện request đó, báo log ngay.
5. Bạn dùng dịch vụ lưu trữ phụ nào: Google Drive của shop (dễ), Cloudflare R2 hoặc Backblaze B2 (rẻ, chuẩn kỹ thuật)? Thông báo sự cố nhận qua Telegram, Zalo hay email? -- cloudflare R2, thông báo qua zalo
6. Phiên đăng nhập trên điện thoại giữ bao lâu: 8 giờ (hiện tại), 7 ngày hay 30 ngày? -- 7 ngày
7. Thư mục dự án chưa phải git repo: bạn đồng ý tạo kho riêng tư trên GitHub để có sao lưu mã nguồn và chạy test tự động? -- tạo 1 repo mới đặt tên là wulens và để private cho tôi

**Nhật ký quyết định:**

| Ngày | Quyết định | Lý do |
|---|---|---|
| 12/12/2026 | Không dùng Kafka và HAProxy | Quy mô 5 đến 7 người, vận hành tốn công hơn lợi ích |
| 12/12/2026 | Mất tối đa 6 giờ dữ liệu khi sập (RPO 6 giờ) | Chủ shop chấp nhận |
| 12/12/2026 | Chọn phương án B (app dự phòng bật tay) thay cho A (trang chỉ đọc) | Khi sập vẫn cần ghi được |
| 12/12/2026 | Offline được ghi; khi gửi lại bị từ chối thì không thực hiện và báo log ngay | Chủ shop chọn |
| 12/12/2026 | Sao lưu ngoài Vercel: Cloudflare R2. Báo sự cố: Zalo | Chủ shop chọn |
| 12/12/2026 | Phiên đăng nhập 7 ngày | Đỡ phải đăng nhập mỗi sáng; chấp nhận rủi ro mất máy, khóa tài khoản được ngay trong Cài đặt |
| 12/12/2026 | Tạo kho GitHub riêng tư tên `wulens` | Sao lưu mã nguồn, chạy test tự động |

---

## 12. Việc cần bạn làm (tôi không tự làm được)

| # | Việc | Vì sao cần | Làm xong thì |
|---|---|---|---|
| 1 | **Tạo kho GitHub riêng tư `wulens` và đẩy mã lên.** Máy chưa có `gh` và chưa đăng nhập GitHub. Mã đã được commit sẵn trong thư mục dự án (không chứa dữ liệu khách). Lệnh: tạo kho rỗng tên `wulens` (Private) trên github.com, rồi chạy `git remote add origin git@github.com:<tên-bạn>/wulens.git && git push -u origin main` | Sao lưu mã nguồn, chạy test và các lịch sao lưu, kiểm tra sống | Báo tôi, tôi kiểm tra CI chạy xanh |
| 2 | **Tạo bucket Cloudflare R2** (tên gợi ý `wulens-backups`), tạo API token quyền đọc/ghi riêng cho bucket đó, gửi tôi 4 giá trị: Account ID, Access Key ID, Secret Access Key, tên bucket. Hoặc tự đặt vào Vercel (web) với tên `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Không có khóa thì bản sao lưu ngoài Vercel chưa chạy | Tôi thử sao lưu thật, thử khôi phục từ R2 |
| 3 | **Tạo khóa mã hóa sao lưu** (tùy chọn nhưng nên): `openssl rand -base64 32`, đặt vào Vercel với tên `BACKUP_ENCRYPTION_KEY` và **cất bản sao ở nơi an toàn ngoài máy này**. Mất khóa là không giải mã được sao lưu | Dữ liệu khách nằm trong sao lưu | |
| 4 | ~~Đồng bộ `CRON_SECRET`~~ (đã xong). Ghi chú cũ: **Đồng bộ `CRON_SECRET`** (làm cùng lúc hai nơi): trong Vercel, dự án `wulens-vercel-app`, Settings, Environment Variables, sửa `CRON_SECRET` thành đúng chuỗi bạn đã đặt trong GitHub, rồi báo tôi để deploy lại (giá trị chỉ có hiệu lực sau lần deploy kế). Trước đó, lịch sao lưu GitHub sẽ báo lỗi 401. **Đặt secret `CRON_SECRET` trong GitHub** (Settings, Secrets and variables, Actions) bằng đúng giá trị `CRON_SECRET` của dự án web trên Vercel | Lịch sao lưu 6 giờ gọi app bằng khóa này | |
| 5 | **Chọn máy chủ dự phòng** (VPS Singapore vài đô một tháng, hoặc Fly.io/Render) và cho tôi truy cập, hoặc tự chạy theo mục 13 | Phương án B cần một máy chủ khác Vercel | |
| 6 | **Zalo OA:** tạo Official Account, lấy App ID, Secret và token; cho tôi biết người nhận tin | Báo động qua Zalo | |
| 7 | **Neon:** vào console, kiểm tra gói có khôi phục theo thời điểm (PITR) bao nhiêu ngày và ghi vào mục 4.1 | Biết thêm một lớp bảo vệ | |
| 8 | **Bật 2FA** cho Vercel, Neon, GitHub, Cloudflare; cất mã khôi phục, có hai người biết | Mất tài khoản là mất tất cả | |
| 9 | ~~Duyệt deploy~~ | Đã deploy 12/12/2026 | Xong |

---

## 13. Quy trình khi sự cố (runbook)

**Mất mạng ở shop hoặc trên một điện thoại:** cứ làm việc bình thường. Dải màu vàng hiện "Đang offline". Đơn tạo lúc này nằm trong "Thao tác chờ gửi". Có mạng lại, app tự gửi; nếu có thao tác bị từ chối, dải đỏ hiện lên, mở "Thao tác chờ gửi" xem lý do rồi Gửi lại hoặc Bỏ. Đừng xóa dữ liệu trình duyệt hoặc gỡ app khi còn thao tác chờ gửi (sẽ mất).

**Vercel hoặc Neon không vào được (mất kết nối quá 15 phút):**
1. Kiểm tra `https://wulens-vercel-app.vercel.app/healthz`, và trang trạng thái của Vercel và Neon.
2. Nếu chưa phục hồi sau khoảng 30 phút và shop cần bán: trên máy dự phòng chạy `docker compose run --rm refresh` (nạp bản R2 mới nhất, mất tối đa 6 giờ dữ liệu), rồi `docker compose up -d app`.
3. Báo mọi người dùng địa chỉ dự phòng (cùng tên đăng nhập và mật khẩu). Ghi lại giờ chuyển.
4. Khi hệ thống chính hồi phục: **không** nạp ngược cả database. Xuất danh sách đơn và thao tác đã phát sinh trên dự phòng kể từ giờ chuyển, nhập lại vào hệ thống chính (đơn tạo mới, nhập xuất kho), kiểm tra tồn kho, rồi mới báo mọi người quay lại.
5. Ghi vào Nhật ký: thời gian sập, thời gian chuyển, dữ liệu phải nhập lại.

**Dữ liệu sai hoặc hỏng:** tải bản sao lưu gần nhất trước thời điểm hỏng (Vercel Blob hoặc R2), khôi phục vào một database trắng (`npx tsx scripts/restore.ts <file>`), đối chiếu rồi chép phần cần thiết. Không khôi phục thẳng đè lên production.

**Mất điện thoại:** Cài đặt, khóa tài khoản nhân viên đó (đăng xuất ngay lập tức), đổi mật khẩu.

**Bản cập nhật lỗi:** `npx vercel rollback` trong thư mục gốc để quay về bản trước (không đụng database; các migration luôn viết để bản cũ chạy được).

---

## 14. Tóm tắt kỹ thuật đã làm (để tra cứu)

- API: khóa chống trùng `Idempotency-Key` (bảng `IdempotencyKey`, giữ 7 ngày), bảng `SyncFailure`, `GET /api/sync-failures` (chủ shop), `/api/healthz` công khai tối thiểu, sao lưu hai nơi (Vercel Blob và R2, mã hóa AES-256-GCM nếu có `BACKUP_ENCRYPTION_KEY`), giữ bản R2: 7 ngày đầy đủ, mỗi ngày 1 bản đến 30 ngày, mỗi tháng 1 bản đến 1 năm; `restore.ts` đọc file hoặc `r2:latest`.
- Web: `lib/offline-queue.ts` (IndexedDB), `OfflineManager`, `OfflineQueueList`, trang `/offline-queue`, `public/sw.js` (ưu tiên mạng, rơi về bản đã lưu), `/healthz`, phiên 7 ngày.
- Hạ tầng: `.github/workflows` (ci, backup 6 giờ, uptime 10 phút), `Dockerfile`, `deploy/standby`.
- Kiểm tra: 27 test API đạt (thêm khóa chống trùng, log từ chối, giữ bản R2, mã hóa); trên Chromium thử mất mạng, tạo 2 đơn, có mạng lại (1 thành công, 1 bị từ chối vì hết hàng, tồn trừ đúng một lần, có log), đăng xuất xóa trang đã lưu; bản dự phòng nạp sao lưu vào database trắng và đăng nhập được. **Chưa thử:** R2 thật, iPhone và Android thật.
