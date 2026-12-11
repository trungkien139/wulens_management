# wu.lens – quản lý bán lens

Next.js (web) + Express/Prisma (API) + PostgreSQL. Môi trường phát triển dùng Node.js 20.12+.

## Chạy trên máy

PostgreSQL dùng `127.0.0.1:5434`. Docker Compose dùng lại volume `pgdata`.

```bash
docker compose up -d db
cd api
test -f .env || cp .env.example .env
npm ci
npx prisma migrate deploy
npm run dev
```

Mở terminal khác tại thư mục gốc:

```bash
cd web
test -f .env.local || cp .env.example .env.local
npm ci
npm run dev -- --hostname 127.0.0.1
```

Mở web tại `http://localhost:3000` để đăng nhập. API chạy tại `http://127.0.0.1:4000`.

API tạo lại Prisma Client khi khởi chạy ở chế độ dev, khi schema thay đổi và trước khi build hoặc kiểm thử. Sau khi nhận migration mới, chạy `npx prisma migrate deploy` rồi khởi động lại API. API kiểm tra schema PostgreSQL trước khi mở cổng.

## Dữ liệu chạy thử

Chạy `cd api && npm run seed` trên **cơ sở dữ liệu chạy thử** để có năm mẫu lens, tám độ mỗi mẫu, tồn ban đầu 20 chiếc mỗi độ và hai loại quà. Mẫu trên cơ sở dữ liệu mới được chia giữa kho V1 và V2. Tệp [api/prisma/seed.ts](api/prisma/seed.ts) chứa danh mục, giá và tồn mẫu. Nhập danh mục kinh doanh đã chốt qua **Kho lens → Thêm mẫu mới**. Số chiếc mở kho được ghi vào lịch sử dưới lý do **Tồn đầu kỳ**.

## Quy tắc bán hàng

- Đơn hàng và kho lens tính theo chiếc. Migration chuyển 1 đôi thành 2 chiếc, chia đôi giá bán và giá vốn trên từng chiếc, giữ nguyên tổng tiền đơn cũ. Đơn mới cộng giá từng chiếc rồi làm tròn tiền hàng đến đồng gần nhất.
- Trang Đơn hàng lọc theo ngày đặt. Số thứ tự trong ngày tính từ đơn được tạo trước, đơn nháp có danh sách riêng. Số đơn hôm nay theo ngày Việt Nam.
- Khi tạo hoặc cập nhật đơn, chọn **Đã gói** hoặc **Chưa gói**. Đơn chờ xác nhận hoặc đơn nháp chưa gói được cảnh báo màu vàng.
- Danh sách **Đơn hàng** và **Khách hàng** chia trang (20 đơn, 24 khách mỗi trang), giữ nguyên bộ lọc và tìm kiếm khi chuyển trang.
- Ô **Mẫu lens** (tạo đơn, quà tặng, nhập / xuất kho) gợi ý theo chữ đang gõ: gõ một phần tên hoặc mã, không cần dấu, rồi chọn trong danh sách.
- Tồn lens tính theo chiếc trên từng độ và mẫu. Mỗi mẫu thuộc một kho. Migration đưa các mẫu hiện có vào V1, còn mẫu tạo mới chọn V1 hoặc V2. Có thể lọc kho, xem từng kho hoặc nhập/xuất theo kho. Phụ kiện dùng chung.
- Nhập giá hàng loạt tại **Kho lens → Nhập giá hàng loạt** bằng `.xlsx` hoặc `.csv`. Có thể chọn cột SKU/giá hoặc dùng bảng giá dạng ma trận; giá ghi theo cặp có dạng `240k/cặp` sẽ được chia đôi. Xem trước giá hiện tại, giá mới, mã trùng hoặc không khớp rồi mới xác nhận. Mỗi trang tính hỗ trợ tối đa 500 giá; các dòng lỗi không được áp dụng.
- Kiểm kê tại **Kho lens → Kiểm kê** theo kho và độ. Có thể để trống độ chưa đếm; màn hình tính chênh lệch trước khi xác nhận và ghi từng điều chỉnh cùng lý do vào lịch sử kho. Nếu tồn đã thay đổi sau khi tải trang, cần tải lại và kiểm kê lại.
- Mở **Đơn hàng → Danh sách soạn** để xem các đơn chờ xác nhận chưa đóng gói theo ngày đặt, kho lấy, mẫu, độ, số chiếc và quà kèm. Danh sách mặc định dùng ngày Việt Nam.
- Số lượng Khay đựng lens và Dung dịch ngâm lens được gợi ý theo số đôi quy đổi từ lens bán và lens tặng. Số lượng đã sửa tay giữ nguyên khi đổi sản phẩm. Các đơn cũ vẫn hiển thị Dung dịch nhỏ mắt đã lưu.
- Mỗi dòng bán mặc định là một đôi, chọn độ mắt trái và phải riêng. Có thể đổi sang chiếc lẻ, sửa giá/chiếc hoặc nhập giá sale. Mua đủ bốn chiếc bất kỳ được tặng một đôi khi bật khuyến mãi. Cả hai chiếc tặng được chọn riêng và trừ tồn với đơn giá 0 đồng.
- Lens theo từng độ và phụ kiện quà tặng báo sắp hết khi còn từ 1 đến 10 chiếc. Trang Nhập / xuất ghi nhận tồn phụ kiện, giao dịch thủ công và các phát sinh do tạo hoặc hoàn đơn.
- Đơn thường trừ lens và quà khi tạo. Đơn nháp trừ tồn khi xác nhận.
- Đơn nháp có thể xác nhận hoặc hủy. Đơn chờ xác nhận có thể chuyển đã giao, hủy hoặc hoàn. Đơn đã giao có thể hoàn. Đơn đã hủy hoặc hoàn kết thúc luồng. Khi đổi một đơn đã giao sang Hoàn hàng, app hỏi hai trường hợp: **Khách không nhận nữa** (đơn thành Hoàn hàng, lens và quà nhập lại kho) hoặc **Đổi sản phẩm khác cho khách** (mở trang đổi sản phẩm; đơn vẫn Đã giao, kho chỉ cộng trừ phần chênh lệch giữa sản phẩm cũ và mới, tiền hàng tính lại, lịch sử đổi được ghi trong đơn). App không theo dõi vận chuyển; mã vận đơn đã nhập trước đây vẫn nằm trong database.
- Hủy hoặc hoàn trả lens và quà có giao dịch trừ tồn tương ứng. Đơn quà tạo trước migration cần đối chiếu thủ công nếu phát sinh hoàn vì dữ liệu cũ thiếu dấu vết trừ quà.
- Doanh thu lấy tiền hàng của đơn đang ở trạng thái đã giao, theo ngày giao thực tế ở múi giờ `Asia/Ho_Chi_Minh`. Phí vận chuyển xuất hiện trong tổng thanh toán của đơn.

## Đăng nhập khi chạy thử

Điền cùng `WULENS_USER` và `WULENS_PASSWORD` trong `api/.env` và `web/.env.local`, rồi khởi động lại hai tiến trình. Mở `/login` để đăng nhập trên web. API nhận xác thực HTTP Basic, còn web giữ phiên bằng cookie HTTPS trong bản triển khai. Cấu hình hiện phục vụ một tài khoản vận hành. Bản production yêu cầu thông tin đăng nhập cho cả web và API. Khi tự triển khai qua mạng, dùng HTTPS và giữ API trong mạng nội bộ nếu hạ tầng hỗ trợ.

Để chạy bản production, dùng `npm run build` rồi `npm start` ở từng thư mục. Đặt `NODE_ENV=production` cho tiến trình API. Nếu API dùng địa chỉ khác, đặt `API_URL` cho web trước khi build và khi khởi động.

## Kiểm thử và sao lưu

Chạy `cd api && npm test`. Bộ kiểm thử tạo và dọn một schema riêng trên PostgreSQL cục bộ.

Tạo bản sao lưu ở thư mục chỉ người vận hành được đọc:

```bash
umask 077
mkdir -p backups
docker compose exec -T db pg_dump -U matmay -Fc matmay > backups/matmay.dump
```

Khôi phục vào **database riêng, mới tạo** và đối chiếu số lượng mẫu, biến thể, đơn hàng:

```bash
docker compose exec -T db createdb -U matmay matmay_restore
docker compose exec -T db pg_restore -U matmay --exit-on-error -d matmay_restore < backups/matmay.dump
docker compose exec -T db psql -U matmay -d matmay_restore -c 'SELECT count(*) FROM "LensModel";'
```

Xem trạng thái triển khai trong [PLAN.md](PLAN.md).

## Sao lưu và khôi phục

Trên Vercel, lịch `0 19 * * *` (2 giờ sáng giờ Việt Nam) gọi `/cron/backup` và lưu một file `.json.gz` vào Blob riêng tư `wulens-backups`, giữ 30 bản. Cần `BLOB_READ_WRITE_TOKEN` và `CRON_SECRET` ở dự án web. Chủ shop cũng tải được bản sao lưu tại trang **Cài đặt**.

Khôi phục vào một database **trống** đã chạy migration, trong thư mục `api`:

```bash
DATABASE_URL="<database trống>" npx prisma migrate deploy
DATABASE_URL="<database trống>" npx tsx scripts/restore.ts <file.json.gz>
```

## Tài khoản nhân viên

Chủ shop đăng nhập bằng `WULENS_USER` / `WULENS_PASSWORD`. Thêm nhân viên tại **Cài đặt**. Đổi mật khẩu hoặc khóa tài khoản sẽ đăng xuất nhân viên đó ngay.

## Triển khai web lên Vercel

Bản đổi đơn vị lens cần cập nhật API và web cùng đợt. Sau khi sao lưu cơ sở dữ liệu, tạm dừng tạo đơn và nhập/xuất kho trong lúc chạy migration và chuyển cả hai ứng dụng sang bản mới.

- Triển khai API trên một dịch vụ Node.js chạy liên tục với PostgreSQL riêng. Trong thư mục `api`, cài bằng `npm ci`, build bằng `npm run build`, áp dụng schema bằng `npx prisma migrate deploy`, rồi chạy `npm start`. Đặt `NODE_ENV=production`, `DATABASE_URL` của cơ sở dữ liệu triển khai và cặp `WULENS_USER` / `WULENS_PASSWORD`. Đặt `API_HOST=0.0.0.0` nếu dịch vụ yêu cầu lắng nghe trên giao diện mạng của container.
- Trong dự án Vercel, đặt **Root Directory** thành `web`, framework Next.js và `API_URL` thành URL HTTPS của API triển khai. Cấu hình cùng cặp `WULENS_USER` / `WULENS_PASSWORD` cho web. Đặt biến môi trường trước khi build để các đường dẫn chuyển tiếp trỏ đúng API.
- Sau khi deploy, đăng nhập và thử tạo mẫu, nhập kho, tạo đơn và xem báo cáo trên bộ dữ liệu thử.
- Có thể dùng tên dự án `wulens-vercel-app` nếu còn trống. Để gắn `wulens.com`, thêm miền vào dự án khi có quyền quản lý DNS và áp dụng bản ghi mà Vercel cung cấp. [Tài liệu cấu hình tên miền](https://vercel.com/docs/domains/working-with-domains/add-a-domain).

**Bản đang chạy trên Vercel:** dự án `wulens-vercel-app` có Root Directory `web` và được deploy từ gốc repo (`vercel deploy --prod` tại thư mục gốc; `.vercelignore` loại `backups`, `data` và file `.env`). Bước build cài và build cả `api`, sau đó web chạy API ngay trong function khi đặt `API_EMBEDDED=1` cùng `DATABASE_URL` của Neon. Dự án `wulens-vercel-api` là đường dự phòng qua `API_URL`. Cả hai chạy ở vùng `sin1`, cùng vùng với Neon.

Nếu đặt cả API trên Vercel, framework Express dùng `api/src/app.ts` làm điểm vào. Đặt cùng biến môi trường API như trên và chạy migration với PostgreSQL triển khai trước khi dùng app. [Tài liệu Express trên Vercel](https://vercel.com/docs/frameworks/backend/express).

## Cài wu.lens lên điện thoại

wu.lens là PWA, không cần cửa hàng ứng dụng. **iPhone:** mở trang bằng Safari, bấm Chia sẻ, chọn "Thêm vào MH chính". **Android:** mở bằng Chrome, bấm "Cài ứng dụng" trong **Cài đặt** (hoặc menu ba chấm, "Cài đặt ứng dụng"). Mỗi lần deploy, app tự cập nhật. Khi mất mạng app hiện trang "Không có kết nối mạng"; dữ liệu đơn, kho, khách không được lưu trên máy.

