# DayMate

DayMate là ứng dụng Android quản lý lịch, công việc và dự án nhóm. Repository gồm ứng dụng mobile, API và các script phát triển.

## Cấu trúc dự án

- `frontend/` chứa ứng dụng React Native/Expo, giao diện, điều hướng và các hàm gọi API.
- `backend/` chứa API Express, xác thực, kiểm tra quyền và truy cập MongoDB.
- `shared/` chứa các kiểu dữ liệu và quy tắc nghiệp vụ dùng chung.

Xem cách lần theo một chức năng trong [Bản đồ mã nguồn](docs/code-map.md).

## Công nghệ

- Mobile: React Native + Expo development build + TypeScript.
- API: Node.js, Express, Mongoose, JWT.
- Dữ liệu dùng chung: MongoDB Atlas hoặc MongoDB replica set local.
- Dữ liệu trên thiết bị: SQLite cho lịch sử chat, outbox, cursor đồng bộ và lịch nhắc.
- Nhắc việc: `expo-notifications`.

Tin nhắn dùng **store-and-forward qua REST API**. API lưu tin trong MongoDB để người nhận đồng bộ khi mở ứng dụng. Cuộc gọi nhóm dùng LiveKit và WebRTC.

## Chức năng chính

- Đăng ký, đăng nhập và phiên JWT.
- Dự án hoặc nhóm dự án, với vai trò Chủ dự án tổng, Người phụ trách và Thành viên.
- Mời người dùng đã đăng ký bằng tên hoặc email. Người nhận chọn chấp nhận hoặc từ chối trong **Dự án → Lời mời dự án**.
- Quản lý thành viên, dự án con, lưu trữ/khôi phục và nguồn lực/ngân sách.
- Task có thời gian bắt đầu/kết thúc, phân công, trạng thái, deadline và tiến độ từng người.
- Chủ dự án, chủ dự án tổng và người phụ trách có thể đặt quan hệ FS, SS, FF, SF giữa các task trong phạm vi quản lý.
- Mỗi dự án có tổng quan tiến độ và lối vào công việc, lịch và trao đổi. Dự án có task trực tiếp dùng bảng trạng thái hoặc danh sách theo người.
- **Kế hoạch → Tải việc** cộng giờ ước tính theo thành viên và tuần. Người có quyền quản lý tải việc có thể đặt giới hạn giờ. Biểu mẫu phân công hiển thị tải dự kiến cho tuần kết thúc công việc.
- **Kế hoạch → Dòng thời gian** hiển thị việc găng và cho người có quyền quản lý dự án chốt một kế hoạch gốc. Sau khi đổi lịch, có thể so sánh các mốc với bản đã chốt.
- **Việc của tôi** gom công việc được giao từ các dự án đang có quyền xem, có bộ lọc trạng thái và tìm theo tên việc hoặc dự án.
- Lịch ngày/tuần/tháng/năm theo định dạng Việt Nam, gồm sự kiện cá nhân và công việc từ các dự án. **Lịch của tôi** hiển thị công việc theo khoảng thực hiện và đánh dấu những việc được giao bị trùng giờ.
- Kết nối Google Calendar để tự đồng bộ, xem sự kiện từ Google và sửa sự kiện đủ quyền ngay trong DayMate.
- Trong **Dự án → Lịch → Thêm mục**, người có quyền quản lý công việc có thể lập sự kiện hoặc mốc deadline cho nhóm. Mốc xuất hiện trên lịch của thành viên có quyền truy cập. Lời nhắc xuất hiện trong hộp thông báo của DayMate. Thông báo hệ thống chạy trên thiết bị sau khi thành viên tải lịch và cấp quyền thông báo.
- Trong **Ảnh đại diện → Cài đặt → Thông báo và lời nhắc**, thành viên chọn thời gian báo trước cho sự kiện mới và công việc được giao. Nếu thời điểm báo trước cho công việc đã qua nhưng chưa đến hạn, DayMate đặt nhắc vào đúng hạn.
- Nhắc trước 1 tuần, 1 ngày, 1 giờ và các mốc ngắn hơn có trong giao diện.
- Bảng thảo luận có bài viết, bình luận và tệp nhỏ.
- Tab **Tin nhắn** có trò chuyện trực tiếp và thư mục kênh dự án. Màn chat dự án có ngăn đổi kênh, bản nháp riêng từng kênh, tìm trong lịch sử đã đồng bộ, tin nhắn ghim và tệp đã gửi.
- Kênh dự án có phòng gọi nhóm, bật/tắt mic và camera, chia sẻ màn hình Android và gửi tệp trong chat. Xem [Cấu hình cuộc gọi nhóm](#cuộc-gọi-nhóm-trên-android).
- Người có quyền tạo việc có thể mở tùy chọn của tin nhắn dự án để chuẩn bị một công việc từ nội dung trao đổi.
- Tin text, ảnh/tệp nhỏ, chặn người dùng, xóa hội thoại phía mình và trạng thái queued/delivered/read.
- Hộp thông báo với bộ lọc chưa đọc và lối tắt đến cài đặt lời nhắc.
- Trong **Ảnh đại diện → Cài đặt**, bạn có thể chỉnh lời nhắc, kết nối Google Calendar, chọn màn mở đầu và kiểu xem mặc định của Lịch. Mục **Trợ giúp** giải thích các thao tác thường dùng trong dự án.

## Yêu cầu môi trường

- Node.js 22 LTS.
- Android Studio, Android SDK và một emulator đang chạy.
- JDK 17. Có thể dùng JBR đi kèm Android Studio.
- MongoDB Atlas, hoặc Docker nếu muốn chạy MongoDB local.

DayMate tích hợp LiveKit và WebRTC trong bản dựng Android riêng. Để phát triển và thử cuộc gọi, dùng `expo run:android`. Expo Go không có các thành phần cuộc gọi mà ứng dụng cần.

### Cài bản trực tuyến trên Android

Khi đã có APK kết nối đến API trên Render, người thử chỉ cần cài APK và có Internet. Các bước cài đặt môi trường bên dưới dành cho người phát triển.

Trên Windows đã cấu hình JDK 17, Android SDK và cài các gói của dự án, chạy tại thư mục gốc một trong hai lệnh sau.

- `npm.cmd run online:apk -- https://daymate-api.onrender.com` kiểm tra API và kết nối MongoDB qua `/health` trước khi tạo `DayMate-Online.apk` với địa chỉ cố định.
- `npm.cmd run online:apk` tạo `DayMate-Setup.apk` để chọn máy chủ DayMate trên Render khi mở ứng dụng.

APK nằm trong `.daymate-local/online/`. Chỉ cấu hình thông tin đăng nhập MongoDB, khóa AI và khóa bí mật LiveKit trên máy chủ. Không đưa các giá trị này vào APK hoặc Git.

## Cài đặt lần đầu

Tại thư mục gốc repository:

```powershell
npm.cmd ci
if (-not (Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
```

Đặt `.env` **ở thư mục gốc**, cùng cấp với `package.json`. Mẫu dùng MongoDB replica set local. Nếu dùng Atlas, thay `MONGO_URL` bằng URI của database đó.

```dotenv
MONGO_URL=mongodb://127.0.0.1:27017/student_planner?replicaSet=rs0
JWT_SECRET=local-development-only-secret
API_PORT=4000
EXPO_PUBLIC_API_URL=http://10.0.2.2:4000
```

Quy ước URL:

- Android emulator: `http://10.0.2.2:4000`.
- Điện thoại thật cùng Wi-Fi: `http://IP_LAN_CUA_MAY:4000`.
- APK dùng qua Internet: URL HTTPS thật, ví dụ `https://api.example.org`.

Không commit `.env`. `.env.example` chỉ chứa cấu hình mẫu, không chứa secret thật.

### MongoDB Atlas

Trong Atlas, tạo database user, cho IP hiện tại truy cập trong Network Access rồi copy connection string vào `MONGO_URL`. Nếu mật khẩu có ký tự đặc biệt, phải URL-encode. Có thể kiểm tra SRV bằng:

```powershell
Resolve-DnsName -Type SRV _mongodb._tcp.TEN_CLUSTER.mongodb.net
```

### MongoDB local tùy chọn

Docker không bắt buộc cho Android. Nếu dùng local:

```powershell
docker compose -f deploy/compose.yaml up -d
```

URI mẫu đã cấu hình replica set:

```dotenv
MONGO_URL=mongodb://127.0.0.1:27017/student_planner?replicaSet=rs0
```

Replica set cần cho các transaction cập nhật membership/task/project atomically.

## Tạo dữ liệu mẫu

Để dùng tài khoản của mình, mở DayMate, chọn **Đăng ký**, nhập họ tên, email và mật khẩu. Tài khoản được lưu trên MongoDB của API mà ứng dụng đang kết nối. Người dùng đăng ký trên hai thiết bị dùng cùng API có thể tìm và mời nhau. Email dùng làm tên đăng nhập. Bản này chưa có xác minh email hoặc đặt lại mật khẩu qua email.

Dữ liệu mẫu là tùy chọn cho buổi demo. Bỏ qua mục này nếu muốn thử quy trình với tài khoản tự đăng ký.

Sau khi MongoDB truy cập được:

```powershell
npm.cmd run seed
```

Tài khoản mẫu dùng chung mật khẩu `StudentDemo123!`:

- `an@example.test`
- `binh@example.test`
- `chi@example.test`

Script seed có thể chạy lại; nó không tạo lặp user và dữ liệu mẫu chính.

### Dữ liệu mẫu để trình diễn DayMate

Khi API development đang chạy và kết nối MongoDB, chạy `npm.cmd run seed:demo`. Bộ mẫu tạo dự án phân cấp **Trạm Đổi Sách** với ba nhánh và dự án độc lập **Tạp chí Góc Sân**. Có công việc đã xong, đang làm, quá hạn và chờ ràng buộc FS, cùng lịch nhóm, bài thảo luận, bình luận, số liệu nguồn lực, kênh có tin ghim, tệp đính kèm và tin nhắn riêng. Các dự án thuộc bốn tài khoản dành riêng cho demo.

| Tài khoản demo | Dùng để trình diễn |
| --- | --- |
| `an.demo@example.test` | Nguyễn Minh Anh, chủ dự án tổng Trạm Đổi Sách và Tạp chí Góc Sân |
| `binh.demo@example.test` | Khánh Linh, phụ trách Trải nghiệm Mobile, có lời mời vào Tạp chí Góc Sân |
| `chi.demo@example.test` | Lê Tuấn Kiệt, phụ trách Dữ liệu & Backend |
| `dung.demo@example.test` | Hoàng Phúc, phụ trách Vận hành, nhận việc ở các nhánh khác |

Mật khẩu chung của bốn tài khoản demo là `DayMateDemo123!`. Chạy bộ mẫu trên môi trường development. Các mục đã tạo được nhận diện khi chạy lại, và thời gian công việc mới được đặt tương đối so với ngày tạo mẫu.

## Chạy ứng dụng

Mở hai terminal tại thư mục gốc.

Terminal 1 — API:

```powershell
npm.cmd run dev:api
```

Kiểm tra API tại `http://localhost:4000/health`.

Terminal 2 — build/cài development client lần đầu:

```powershell
npm.cmd run android
```

Sau khi development client đã được cài, các lần sửa TypeScript thông thường chỉ cần:

```powershell
npm.cmd run dev:mobile
```

Sau đó nhấn `a` để mở app trên emulator. Nếu vừa đổi dependency/plugin native, phải chạy lại `npm.cmd run android`.

Nếu Expo báo `could not read ok from ADB Server`, khởi động lại ADB bằng đúng Android SDK dùng trong Android Studio rồi thử nhấn `a` lại. Trên PowerShell, khi `ANDROID_HOME` đã được cấu hình:

```powershell
$adb = Join-Path $env:ANDROID_HOME 'platform-tools\adb.exe'
& $adb kill-server
& $adb start-server
& $adb devices -l
```

Với Medium Phone đang chạy, kết quả `devices -l` phải có dòng `emulator-5554` ở trạng thái `device`. Nếu lệnh `kill-server` cũng bị treo thì dừng các tiến trình `adb.exe` của SDK đó trong Task Manager rồi chạy lại `start-server`.

Nếu chỉ cần tạo APK debug mà không cài lên emulator:

```powershell
cd frontend/android
.\gradlew.bat app:assembleDebug -x lint -x test
```

APK nằm tại `frontend/android/app/build/outputs/apk/debug/app-debug.apk`. Đây là bản debug/development, không phải APK release đã ký để phát hành.

### JDK và Android SDK trên Windows

Cho terminal hiện tại, chọn thư mục JDK 17 đã cài trên máy (đường dẫn dưới đây là ví dụ):

```powershell
$env:JAVA_HOME = "C:\Java\jdk-17"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
```

Nếu Gradle không thấy SDK, tạo `frontend/android/local.properties` trên máy cá nhân:

```properties
sdk.dir=C:\\Users\\TEN_BAN\\AppData\\Local\\Android\\Sdk
```

`local.properties` là cấu hình riêng của máy và không nên commit.

Nếu `frontend/android/gradle.properties` có `org.gradle.java.home`, giá trị đó phải trỏ tới JDK 17 phù hợp; nó có thể ghi đè JDK chọn qua `JAVA_HOME`. JBR đi kèm Android Studio mới có thể là Java 24/25. Với cấu hình build hiện tại, dùng JDK 17 để tránh lỗi Prefab/CMake kèm thông báo `A restricted method in java.lang.System has been called`.

Nếu SDK nằm ở ổ khác, dùng đúng thư mục có `platform-tools/adb.exe` cho cả `ANDROID_HOME` và `sdk.dir`. Ví dụ với SDK tại `F:\Downloads\AndroidSdk`:

```powershell
$env:ANDROID_HOME = "F:\Downloads\AndroidSdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
Test-Path "$env:ANDROID_HOME\platform-tools\adb.exe"
```

Nếu build báo `[CXX1101] ... did not have a source.properties file`, bản NDK tương ứng chưa được cài đầy đủ. Kiểm tra phiên bản trong log build, rồi cài lại đúng phiên bản qua **Android Studio → SDK Manager → SDK Tools → Show Package Details → NDK (Side by side)**. Đảm bảo SDK Manager đang dùng cùng thư mục SDK với dự án. [Hướng dẫn cài phiên bản NDK cụ thể](https://developer.android.com/studio/projects/install-ndk#specific-version).

Không tự tạo `source.properties` để bỏ qua lỗi: compiler và các thư viện NDK cũng phải được cài đầy đủ. Sau khi cài xong, chạy lại `npm.cmd run android`.

## Luồng kiểm thử nhanh

Xem [luồng sử dụng dự án và nhóm dự án](docs/hierarchical-projects.md#luồng-sử-dụng-trên-android) để biết vai trò, lời mời, phân công, ràng buộc, lịch, chat và lưu trữ.

1. Đăng nhập `binh@example.test` và kiểm tra lịch mở ngay sau login.
2. Tạo/sửa/xóa sự kiện cá nhân, chọn ngày giờ bằng picker và đặt nhắc.
3. Tạo dự án và gửi lời mời theo tên hoặc email. Dùng tài khoản được mời để vào **Thông báo → Lời mời dự án** và chấp nhận, sau đó tạo và giao việc từ tài khoản chủ dự án.
4. Dùng An tạo nhóm dự án rồi mời Bình và Chi vào dự án tổng. Sau khi họ tham gia, tạo dự án con và chọn người phụ trách. Trong **Thành viên** của dự án con, An chọn nhiều người trong dự án tổng để thêm.
5. Đăng nhập người phụ trách hoặc thành viên để kiểm tra nút và API đều giới hạn đúng quyền.
6. Đăng bài thảo luận, bình luận và tải tệp nhỏ.
7. Mở Tin nhắn, tìm email của user khác, gửi tin khi user kia chưa mở app.
8. Đăng nhập user nhận trên emulator/thiết bị thứ hai; tin phải được sync và đổi trạng thái giao/đọc.
9. Tắt API, gửi một tin text; mở lại API và kiểm tra outbox tự gửi lại.
10. Vào **Tin nhắn → Kênh dự án**. Chạm tên kênh để chuyển giữa **Chung** và một kênh khác. Chủ dự án hoặc người có quyền điều phối mở **•••** cạnh tin nhắn và chọn **Ghim cho cả kênh**. Thành viên mở tab **Ghim** để xem. Dùng **Tìm** cho nội dung hoặc tên tệp, và **Tệp** để mở tài liệu đã chia sẻ. Sau đó xóa một thành viên và kiểm tra quyền truy cập kênh.

Chi tiết ở [docs/demo-script.md](docs/demo-script.md) và [docs/test-plan.md](docs/test-plan.md).

Trong tab **Lịch**, chọn bộ lọc **Dự án** hoặc **Tất cả**. Ngày có dấu `!` chứa công việc trùng giờ. Chạm nhãn **Trùng giờ** trên thẻ để xem tên công việc, dự án và khoảng giờ chồng nhau.

### Quan hệ phụ thuộc giữa task

Trong form **Tạo task** hoặc **Sửa công việc**, mở **Phụ thuộc vào**, chọn công việc làm mốc từ cùng dự án rồi chọn loại quan hệ. Chữ đầu là mốc của công việc làm mốc, chữ sau là mốc của công việc đang giao. `F` là kết thúc và `S` là bắt đầu. Có thể đặt nhiều quan hệ cho cùng một task. Độ lệch mặc định là `0` phút. Số dương đặt mốc sớm nhất muộn hơn, số âm cho phép mốc đến sớm hơn.

API kiểm tra lịch dự kiến khi tạo task, sửa mốc thời gian hoặc đổi quan hệ. Nếu lịch xung đột, thông báo cho biết task và mốc sớm nhất để chỉnh. Muốn xóa một task đang được tham chiếu, trước tiên gỡ liên kết trong các task phụ thuộc.

Thẻ công việc hiển thị nhãn ràng buộc, tên task liên quan và thao tác đang phải chờ. Chạm nút bị mờ để xem lý do. Khi cập nhật trạng thái, API dùng mốc bắt đầu hoặc hoàn thành thực tế của task liên quan. Độ lệch dương tính từ mốc thực tế; độ lệch âm cho phép bắt đầu hoặc hoàn thành sớm theo mốc dự kiến. Với task cũ thiếu mốc thực tế, thời điểm cập nhật gần nhất được dùng để tính thời gian chờ sau khi đã đạt trạng thái tương ứng.

### Màn làm việc theo dự án

1. Mở **Dự án** và chọn một dự án. **Tổng quan** hiển thị tiến độ và các việc cần chú ý. Chạm một ô **Sắp đến hạn**, **Quá hạn** hoặc **Chờ ràng buộc** để vào bảng với bộ lọc tương ứng.
2. Trong **Công việc**, dùng **Bảng** để xem theo trạng thái hoặc **Theo người** để xem theo thành viên. Mở **Chi tiết** trên thẻ để xem ràng buộc hoặc cập nhật trạng thái theo quyền.
3. Mở **Kế hoạch → Dòng thời gian** để xem việc găng và chốt kế hoạch gốc. Mở **Kế hoạch → Tải việc** để xem giờ ước tính theo tuần và đặt giới hạn cho từng thành viên nếu có quyền quản lý tải việc.
4. Trong **Trao đổi**, người có quyền tạo việc có thể bấm **••• → Tạo công việc** trên một tin nhắn. Kiểm tra nội dung, người phụ trách và thời hạn trước khi lưu.

## Kiểm tra mã nguồn

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run export -w @daymate/mobile
```

Các script tích hợp dùng MongoDB thật:

```powershell
npm.cmd run test:calendar-api
npm.cmd run test:contacts-api
npm.cmd run test:hierarchy-api
```

Chạy `npm.cmd run seed` trước `test:calendar-api` và `test:contacts-api` trên database development. Script lịch tạo dữ liệu tạm trong database của `MONGO_URL`, còn script danh bạ chỉ đọc. `test:hierarchy-api` tạo và dọn một database kiểm thử riêng trên MongoDB đã cấu hình. Ba lệnh này kiểm tra API và MongoDB. Kiểm tra luồng OAuth trên thiết bị theo phần [Kết nối Google Calendar](#kết-nối-google-calendar).

## Database cũ và migration

Nếu database đã có dữ liệu từ phiên bản trước, hãy sao lưu trước. “Sao lưu rồi chạy migration” nghĩa là tạo bản backup để có thể khôi phục nếu dữ liệu cũ không đúng schema, sau đó chạy thử migration ở chế độ chỉ đọc:

```powershell
npm.cmd run migrate:projects
```

Đọc kết quả DRY RUN. Chỉ khi đúng mới áp dụng:

```powershell
npm.cmd run migrate:projects -- --apply
```

Trong lúc migration, dừng API để không có request ghi đồng thời. Database mới tạo bằng `seed` không cần migration.

Để bản cài hiện có tiếp tục dùng đúng Android sandbox và lịch sử SQLite, `applicationId` cũ `edu.student.plannerds01` cùng tên file cục bộ `ds01-chat.db` được giữ lại như định danh tương thích. Đây chỉ là tên kỹ thuật cũ, không kéo theo mã hoặc dependency DS01. Hai cột SQLite cũ `peer_id` được tự đổi sang `user_id` khi app mở.

## Cấu trúc repository

```text
src/
  api/       REST API, schema Mongoose, ACL, chat persistence
  mobile/    màn hình, component, hook, service API/SQLite
scripts/     seed, migration và kiểm tra tích hợp
tests/       test tự động
docs/        kiến trúc, nghiệp vụ, giao thức và kịch bản demo
deploy/      Mongo local, biến môi trường Internet và Caddy mẫu
```

Tài liệu chính:

- [Kiến trúc](docs/architecture.md)
- [Bản đồ mã nguồn và quy ước bảo trì](docs/code-map.md)
- [Chat lưu và giao offline](docs/direct-chat.md)
- [Dự án phân cấp và phân quyền](docs/hierarchical-projects.md)
- [Giao thức REST chat](docs/protocol.md)
- [Kế hoạch kiểm thử](docs/test-plan.md)
- [Phân công và dàn ý báo cáo](docs/team-and-report.md)

## Triển khai API tùy chọn

Khi demo cùng Wi-Fi, chạy API trên máy tính, đặt `EXPO_PUBLIC_API_URL` thành địa chỉ LAN của máy đó rồi khởi động lại Metro. Điện thoại phải truy cập được API qua Wi-Fi. Có thể tạo tài khoản ngay trong bản local.

Nếu cần dùng app khi máy phát triển đã tắt, triển khai API trên máy chủ luôn chạy và trỏ tới MongoDB Atlas hoặc replica set. Dùng `deploy/internet.env.example` cho `.env` ở thư mục gốc trên máy chủ và tạo `JWT_SECRET` riêng tối thiểu 32 ký tự. Trong `deploy/Caddyfile.example`, đổi hostname thành tên miền của API và dùng cổng trùng với `API_PORT`. File mẫu đã bật `encode zstd gzip` để nén phản hồi JSON; nếu máy chủ đang dùng Caddyfile cũ, thêm dòng này vào khối của API rồi chạy `caddy reload`. Khởi động API từ gốc dự án bằng `npm.cmd run start -w @daymate/api` trên Windows hoặc `npm run start -w @daymate/api` trên Linux.

Đặt `EXPO_PUBLIC_API_URL` thành URL HTTPS này trong môi trường đóng gói Android rồi tạo APK có chữ ký. Các biến `EXPO_PUBLIC_*` nằm trong bundle ứng dụng. Giữ MongoDB URI, JWT secret, khóa Google OAuth và khóa LiveKit ở cấu hình API. [Tài liệu tạo APK của Expo](https://docs.expo.dev/build-reference/apk/)

## Trợ lý DayMate

Mở **Trợ lý DayMate** từ biểu tượng trò chuyện ở đầu các màn hình chính. Dùng phạm vi **Toàn bộ DayMate** để hỏi cách sử dụng, xem lịch của mình và xem việc được giao ở các dự án bạn có quyền truy cập. Chọn một dự án ở bộ chọn phạm vi để hỏi về thành viên, vai trò, tiến độ hoặc trao đổi của nhóm. Mục **Trợ lý DayMate** trong menu dự án mở cùng màn hình với dự án đó đã được chọn.

Trợ lý trả lời bằng tiếng Việt hoặc tiếng Anh theo câu hỏi. Khi hỏi về công việc được giao hoặc vai trò và danh sách việc theo người, DayMate truy vấn dữ liệu hiện tại và giới hạn theo quyền truy cập. Phạm vi dự án tổng bao gồm công việc từ các dự án con bạn được xem. Phần **Nguồn** mở được công việc, dự án hoặc màn hình hướng dẫn liên quan.

Với câu hỏi tự do, trợ lý tra cứu công việc, lịch, bài viết và bình luận, tên tệp và tin nhắn trong phạm vi được phép đọc. Tệp đính kèm được tra theo tên và thông tin chia sẻ. Lịch sử hỏi đáp nằm trong phiên đang dùng app.

Bạn cũng có thể hỏi cách dùng DayMate, chẳng hạn “Làm sao để gọi video?”, “Làm thế nào để tự đồng bộ Google Calendar?” hoặc “Tôi đổi ngôn ngữ ở đâu?”. Trợ lý dùng hướng dẫn thao tác tiếng Việt và tiếng Anh của ứng dụng. Các hướng dẫn có đích đến cho phép mở màn hình liên quan từ phần **Nguồn**. Câu hỏi thao tác thông dụng vẫn trả lời được khi dịch vụ AI bên ngoài gián đoạn.

Với câu hỏi nhiều ý, bạn có thể hỏi dữ liệu và thao tác trong cùng tin nhắn. Ví dụ “Nhóm có bao nhiêu thành viên? Làm sao để gọi video?”. Có thể tìm URL đã chia sẻ trong dự án theo chủ đề, kênh, người gửi hoặc thời gian. Nút **Mở liên kết** sử dụng URL trong bản ghi. Để hỏi việc của mình xuyên dự án ngay khi đang mở dự án, ghi rõ **tất cả dự án**.

Bộ đánh giá tiếng Việt dùng dữ liệu và thời điểm cố định. Chạy `npm test -- tests/daymate-assistant-eval.test.ts` để kiểm tra các câu về hướng dẫn, bản ghi, quyền truy cập và ngữ cảnh. Bật `DAYMATE_EVAL_GROQ=1` khi muốn chạy thêm phép thử Groq thật với dữ liệu giả lập. Đặt `DAYMATE_EVAL_ALT_MODEL` để so sánh thêm một model khả dụng với cùng câu hỏi và công cụ.

Để đánh giá luồng mobile với dữ liệu MongoDB, dùng workspace demo đã seed và chạy `npx.cmd tsx scripts/eval-daymate-grounded.mjs --fresh`. Script đăng nhập bằng tài khoản demo, gửi cùng payload với mobile và đối chiếu với API nghiệp vụ. Dùng `--holdout` để chạy bộ câu kết hợp trước đó, `--offline` để đo luồng dự phòng hoặc `--mutate` để kiểm tra cập nhật trạng thái trên một công việc thử được dọn sau lượt chạy.

### Dùng Groq Free

Tạo một khóa trong [GroqCloud API Keys](https://console.groq.com/keys). Trong `.env` của máy chạy API, đặt `DAYMATE_AI_PROVIDER=groq` và thêm khóa Groq. Sau khi lưu file, khởi động lại API bằng `npm.cmd run dev:api`.

```dotenv
DAYMATE_AI_PROVIDER=groq
GROQ_API_KEY=your_groq_key_here
# DAYMATE_GROQ_MODEL=openai/gpt-oss-120b
```

Groq Free có hạn mức theo số lượt và số token. Groq lập kế hoạch tra cứu từ câu hỏi và ngữ cảnh gần đây. Backend thực thi từng phép đọc theo phiên đăng nhập và tạo câu trả lời cùng nguồn kiểm chứng. Với câu hỏi cần hai bước, Groq còn nhận phần kết quả đã đọc cần thiết để chọn bước tiếp theo. Khi Groq tạm thời không trả lời hoặc hết hạn mức, DayMate dùng luồng dự phòng từ dữ liệu có sẵn. [Hạn mức](https://console.groq.com/docs/rate-limits) · [Chính sách xử lý dữ liệu](https://console.groq.com/docs/your-data)

### Dùng OpenAI

Để chọn OpenAI cho câu hỏi tự do, đặt cấu hình sau trong `.env` trên máy chạy API, rồi khởi động lại API.

```dotenv
DAYMATE_AI_PROVIDER=openai
OPENAI_API_KEY=your_key_here
DAYMATE_OPENAI_MODEL=gpt-5.4-mini
```

Tạo khóa trong [OpenAI API keys](https://platform.openai.com/api-keys) và giữ khóa trên máy chạy API. Chế độ này gửi câu hỏi, ngữ cảnh gần đây và phần dữ liệu DayMate được phép đọc mà mô hình yêu cầu đến OpenAI. DayMate đặt `store=false` trên Responses API. Chính sách lưu nhật ký của nhà cung cấp vẫn áp dụng. [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data)

Với cả Groq và OpenAI, mô hình có thể đọc thông tin dự án và tìm công việc, sự kiện, bài viết hoặc tệp theo quyền của người dùng. Nếu bạn có quyền tạo công việc, trợ lý có thể điền bản nháp để bạn xem và lưu bằng biểu mẫu DayMate.

### Dùng mô hình cục bộ

Để chạy mô hình ngay trên máy development, đặt `DAYMATE_LOCAL_AI=llama` trong `.env`, mở `npm.cmd run dev:ai`, rồi khởi động lại API. Lần đầu trên Windows x64, lệnh tải llama.cpp và mô hình Qwen2.5 0.5B đã ghim bản, khoảng 520 MB, kiểm tra SHA-256 và lưu trong `.daymate-local/ai/`. Trên hệ điều hành khác, cần `llama-server` có sẵn. Ollama là một tùy chọn khác.

Nếu máy chạy API có Ollama tại `127.0.0.1:11434`, đặt `DAYMATE_OLLAMA_MODEL` bằng tên mô hình đã cài rồi khởi động lại API. DayMate gửi câu hỏi và các đoạn trích phù hợp vào mô hình cục bộ để tạo câu trả lời kèm nguồn. Màn hình vẫn trả các nguồn tìm được khi mô hình chưa chạy.

## Cuộc gọi nhóm trên Android

1. Tạo một dự án LiveKit Cloud hoặc chạy máy chủ LiveKit. Điền ba biến dưới đây trong `.env` của API và khởi động lại API. Địa chỉ ở môi trường production phải dùng `wss://`.

   ```dotenv
   LIVEKIT_URL=wss://meet.example.org
   LIVEKIT_API_KEY=
   LIVEKIT_API_SECRET=
   ```

2. Cập nhật bản Android có module cuộc gọi.

   ```powershell
   npm.cmd run prebuild -w @daymate/mobile -- --no-install
   npm.cmd run android
   ```

3. Hai tài khoản đã tham gia cùng kênh mở **Dự án → Trao đổi**, chọn cùng kênh rồi bấm biểu tượng camera ở đầu kênh. Mỗi người tự vào phòng. Mic và camera ở trạng thái tắt khi vào. Bấm **Chia sẻ màn hình** và xác nhận hộp thoại hệ thống để trình bày. Bấm **Dừng chia sẻ** hoặc **Rời cuộc gọi** khi xong.
4. Khi đang gọi, bấm biểu tượng chat trên đầu phòng để mở ô soạn tin của kênh. Bấm kẹp giấy để gửi tệp mà vẫn ở trong phòng. Tệp được lưu cùng tin nhắn trong kênh. Mỗi lần gửi tối đa ba tệp, mỗi tệp tối đa 5 MiB.

API cấp mã vào phòng có thời hạn cho thành viên của kênh. Phòng nhóm hiện mở theo kênh và thành viên tự tham gia. [Tài liệu chia sẻ màn hình của LiveKit](https://docs.livekit.io/transport/media/screenshare/)

Để thử trên Android emulator, đặt `LIVEKIT_URL=ws://10.0.2.2:7880`, `LIVEKIT_API_KEY=devkey` và `LIVEKIT_API_SECRET=secret` trong `.env` của API development. Mở một terminal riêng cho `npm.cmd run dev:calls` và giữ terminal đó mở khi demo. Lần đầu trên Windows x64, lệnh tải LiveKit từ bản phát hành chính thức, kiểm tra SHA256 rồi lưu chương trình trong `.daymate-local/`. Trên hệ điều hành khác, lệnh dùng `livekit-server` có sẵn trên `PATH`. Có thể dùng `DAYMATE_LIVEKIT_BINARY` để chỉ định đường dẫn chương trình đã cài.

Khi thử với điện thoại và tablet trên cùng mạng với laptop, đặt `LIVEKIT_URL=ws://<IPv4-nội-bộ-của-laptop>:7880` và dùng API key riêng cùng secret ngẫu nhiên tối thiểu 32 ký tự. Khởi động lại API và `npm.cmd run dev:calls`. Cổng 7880 TCP dùng cho tín hiệu, 7881 TCP và 7882 UDP dùng cho WebRTC. Bản chạy qua Internet dùng máy chủ WSS.

Khi app báo chưa kết nối được tới LiveKit, hãy kiểm tra `http://127.0.0.1:7880` trên máy tính, rồi bấm **Thử kết nối lại** trong phòng. Nếu dịch vụ này phản hồi mà cuộc gọi vẫn lỗi, kiểm tra kết nối media của LiveKit. Địa chỉ `10.0.2.2` dành cho máy ảo Android. Điện thoại thật ngoài máy cần địa chỉ LiveKit truy cập được từ thiết bị. Bản qua Internet cần `wss://` và khóa riêng. [Chạy LiveKit cục bộ](https://docs.livekit.io/transport/self-hosting/local/) · [Cổng và tường lửa LiveKit](https://docs.livekit.io/transport/self-hosting/ports-firewall/)

## Kết nối Google Calendar

Mỗi người dùng có thể bật đồng bộ trong **Ảnh đại diện → Cài đặt → Google Calendar**. Khi API đang chạy, máy chủ kiểm tra thay đổi trên Google khoảng hai phút một lần. Tạo, sửa hoặc xóa sự kiện cá nhân trong DayMate sẽ đưa lượt xử lý lên sớm. App cũng yêu cầu kiểm tra ngay khi bạn mở màn **Lịch** hoặc quay lại DayMate ở màn này. Màn **Lịch** tự tải lại khi lượt đồng bộ hoàn tất. Nút **Đồng bộ ngay** vẫn dùng được để yêu cầu thủ công.

- Sự kiện cá nhân do DayMate tạo được đưa lên lịch phụ **DayMate** trên Google. Đổi tên, đổi giờ hoặc xóa mục đã liên kết trong cửa sổ đồng bộ sẽ phản ánh về app. Nếu cùng sửa một mục trước lượt đồng bộ, thay đổi trong DayMate được ưu tiên.
- Công việc được giao được xuất từ DayMate. DayMate quản lý trạng thái, mốc thời gian và các phụ thuộc của task.
- Sau khi cấp quyền xem lịch Google cá nhân, các mục từ lịch chính Google xuất hiện ở **Lịch → Tất cả** hoặc **Cá nhân**. Mục tạo trực tiếp trong lịch phụ **DayMate** trên Google cũng xuất hiện. Các mục này có nhãn **Google Calendar** và nút **Mở trên Google**. Khoảng hiển thị bao phủ 90 ngày trước và 365 ngày sau ngày hiện tại, gồm các lần lặp trong khoảng này.
- Bạn có thể đổi tiêu đề, thời gian hoặc xóa sự kiện Google do mình tổ chức từ DayMate. Với lịch Google chính, bật tùy chọn **Cho phép sửa lịch Google chính** và cấp quyền trên Google trước. Nếu sự kiện đã được sửa trong lúc biểu mẫu đang mở, DayMate yêu cầu tải lịch và mở lại mục đó.
- Nhiệm vụ tạo trong Google Calendar nằm trong **Google Tasks**. Sau khi cấp quyền bằng nút **Cho phép xem Google Tasks**, nhiệm vụ có ngày sẽ xuất hiện ở **Lịch → Tất cả** hoặc **Cá nhân**, kèm trạng thái hoàn thành. Google Tasks API cung cấp ngày nên DayMate hiển thị theo ngày. Bạn chỉnh sửa nhiệm vụ trên Google.
- Khi ngắt kết nối, các mục đã xuất vẫn có thể xem trong Google Calendar.

1. Trong [Google Cloud Console](https://console.cloud.google.com/), bật **Google Calendar API**. Cấu hình Google Auth Platform, thêm tài khoản Google thử nghiệm và tạo OAuth Client ID loại **Web application**.
2. Thêm **Authorized redirect URI** trùng với giá trị `GOOGLE_CALENDAR_REDIRECT_URI`. Dùng URL HTTPS của API cho điện thoại dùng ngoài môi trường phát triển. Khi thử cục bộ, có thể đăng ký `http://localhost:4000/integrations/google-calendar/callback`. Mở máy ảo trước khi chạy `npm.cmd run dev:mobile` hoặc `npm.cmd run android` để tự nối cổng callback qua ADB. Nếu mở lại máy ảo sau đó hoặc thấy `localhost refused to connect`, chạy `npm.cmd run android:calendar` rồi bắt đầu lại từ DayMate. Có thể chỉ định máy ảo hoặc điện thoại đang kết nối ADB bằng `npm.cmd run android:calendar -- <serial>`. [Chuyển tiếp cổng qua ADB](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server)
3. Điền bốn biến sau vào `.env` của backend. Tạo khóa mã hóa bằng `node -p "require('node:crypto').randomBytes(32).toString('base64')"` và lưu khóa bên máy chủ.

   ```dotenv
   GOOGLE_CALENDAR_CLIENT_ID=
   GOOGLE_CALENDAR_CLIENT_SECRET=
   GOOGLE_CALENDAR_REDIRECT_URI=https://api.example.org/integrations/google-calendar/callback
   GOOGLE_CALENDAR_TOKEN_KEY=
   ```

4. Trong **Google Auth Platform → Data Access**, thêm `openid`, `https://www.googleapis.com/auth/calendar.app.created` và `https://www.googleapis.com/auth/calendar.events.owned.readonly`. Thêm `https://www.googleapis.com/auth/calendar.events.owned` nếu bật tính năng chỉnh sửa lịch chính từ DayMate. Khởi động lại API.
5. Trong ứng dụng, mở **Ảnh đại diện → Cài đặt → Google Calendar**, cấp quyền và chọn **Quay lại DayMate**. Tài khoản đã kết nối trước có thể bấm **Cho phép xem lịch Google chính** để cấp quyền xem.
6. Để kiểm tra đồng bộ hai chiều, tạo một sự kiện cá nhân trong DayMate rồi đợi sự kiện xuất hiện ở lịch phụ **DayMate** trên Google. Đổi giờ sự kiện hoặc tạo một sự kiện trên lịch Google chính, rồi quay lại màn **Lịch** của DayMate và chờ lượt tự đồng bộ. Sự kiện nhập từ Google có nhãn **Google Calendar**.
7. Để xem nhiệm vụ, bật **Google Tasks API** cho cùng dự án Google Cloud, thêm `https://www.googleapis.com/auth/tasks.readonly` trong **Google Auth Platform → Data Access**, rồi cấp quyền **Cho phép xem Google Tasks** trong DayMate.

Quyền `calendar.app.created` cho phép sửa lịch phụ do DayMate tạo. DayMate dùng `calendar.events.owned.readonly` để xem và chỉ yêu cầu `calendar.events.owned` khi người dùng bật quyền sửa lịch chính. Quyền `openid` giúp nhận biết cùng tài khoản Google khi cấp lại quyền. Với OAuth kiểu **External** ở trạng thái **Testing**, Google cấp refresh token có hạn bảy ngày. [Tài liệu OAuth](https://developers.google.com/identity/protocols/oauth2/web-server) · [Thời hạn refresh token](https://developers.google.com/identity/protocols/oauth2#expiration)

## Giới hạn hiện tại

- Chat đồng bộ bằng polling khi app đang mở; chưa có FCM/Expo Push hoặc background worker đảm bảo khi app bị hệ điều hành đóng.
- Nội dung chat chưa mã hóa đầu cuối; API/MongoDB có thể đọc dữ liệu.
- Attachment mới được stream qua tệp tạm vào MongoDB GridFS, tối đa 5 MiB/tệp và 3 tệp/lần. Mobile giữ cache cục bộ tối đa 200 MiB theo tài khoản.
- Xóa hội thoại chỉ ẩn/xóa phía người thao tác; không thu hồi lịch sử của người còn lại.
- Cần kiểm chứng thủ công trên hai Android/emulator và Atlas thật; test tự động không thay thế bằng chứng thiết bị.

## Hướng phát triển

- Hỗ trợ thêm lịch Microsoft Outlook.
- Push notification/background sync cho chat và thông báo dự án.
- Object storage cho quy mô lớn thay GridFS khi dung lượng Atlas hoặc lưu lượng tăng cao.
- Mã hóa đầu cuối, chỉnh sửa tin nhắn và tìm kiếm toàn văn trên máy chủ.
