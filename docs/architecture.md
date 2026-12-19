# Kiến trúc DayMate

## Tổng quan

```mermaid
flowchart LR
  Mobile[Android\nReact Native + Expo] -->|HTTPS REST + JWT| API[Express API]
  API --> Mongo[(MongoDB)]
  API -->|OAuth và đồng bộ lịch| Google[Google Calendar và Tasks]
  Mobile -->|Âm thanh và video| LiveKit[LiveKit]
  Mobile --> SQLite[(SQLite trên thiết bị)]
  Mobile --> Notify[Android notifications]
```

Ứng dụng Android gọi API để đọc và ghi dữ liệu dùng chung trong MongoDB. SQLite giữ lịch sử chat, hàng đợi gửi và lịch nhắc trên thiết bị. Google Calendar và LiveKit là các tích hợp tùy chọn. Tin nhắn đi qua REST, còn âm thanh, video và chia sẻ màn hình dùng WebRTC qua LiveKit. API cấp token LiveKit cho thành viên của kênh trong dự án đang hoạt động.

## Ranh giới module

### `frontend`

- `screens/`: màn hình cấp cao và điều hướng theo state.
- `components/`: UI lịch, task, dự án, thảo luận và chat.
- `hooks/`: điều phối state và hành động của màn hình; `hooks/chat/` tách state, đồng bộ, hội thoại cá nhân và nhóm.
- `services/api/`: HTTP client/token và các lời gọi API theo chức năng. `services/api.ts` là đầu mối export để các nơi gọi tiếp tục tương thích.
- `services/storage/`: schema, migration SQLite, chat/outbox/cursor và metadata cache tệp theo tài khoản.
- `services/reminders.ts`: đặt/hủy/đối soát notification trên thiết bị. `services/local.ts` là đầu mối export cho lưu trữ và nhắc việc.
- `services/chat/persistence.ts`: gửi outbox, giữ tin khi lỗi tạm thời và ghi trang sync trước khi tiến cursor.
- `styles/app/`: style chia theo layout, UI chung, dự án, bộ lọc thời gian, task, chat và tài khoản; `styles/app.ts` gom lại registry.
- `domain/`: kiểu và chính sách thuần, có thể test không cần React Native.
- `types/api.ts`: DTO của API dùng trong Mobile; `types/index.ts`: kiểu điều hướng và form. Các file này không khởi tạo native module.

UI không truy cập MongoDB. API service không điều khiển component. Chính sách quyền hiển thị trong Mobile chỉ phục vụ trải nghiệm; API luôn kiểm tra lại quyền.

### `backend`

- `index.ts` kết nối MongoDB, khởi động API và tiến trình xử lý nhắc hạn, đồng bộ Google Calendar.
- `app.ts`: lắp middleware và các nhóm route qua `createApi()`, dùng được trong test mà không mở kết nối MongoDB hay worker.
- `config.ts`: đọc cấu hình và kiểm tra JWT secret của production.
- `http/`: middleware JWT, validation chung, project context và xử lý lỗi HTTP.
- `auth/`, `tasks/`, `calendar/`: route và schema request theo chức năng.
- `models.ts`: schema/index Mongoose.
- `projectAccess.ts`: vai trò và quyền dự án.
- `projectRoutes.ts` ghép các route dự án, thành viên, nguồn lực, kế hoạch, kênh trao đổi và tiến độ. Các thao tác transaction dùng chung nằm ở `projects/mutations.ts`.
- `discussionRoutes.ts`: lắp các route trong `discussions/`: bài, bình luận và tài liệu; policy, schema và xử lý attachment có module riêng.
- `chatPersistenceRoutes.ts`: endpoint store-and-forward, sync, read và attachment chat.
- `chatPersistenceService.ts`: kiểm tra message, fan-out nhóm, cursor và delivery state.
- `directChatRoutes.ts` / `directChatService.ts`: tìm user, block và ẩn hội thoại.
- `notifications.ts`: hộp thư thông báo dự án/task/thảo luận.

### `shared`

- Chứa các kiểu dữ liệu, quy tắc quyền theo dự án và phép tính lịch công việc mà cả hai workspace dùng chung.
- Các module dùng chung có thể chạy riêng trong kiểm thử TypeScript.

Hướng dẫn lần theo từng luồng và quy ước bảo trì: [Bản đồ mã nguồn](code-map.md).

## Dữ liệu chính

- `users`: tài khoản và password hash.
- `projects` lưu quan hệ dự án tổng và dự án con, người quản lý, thành viên, trạng thái lưu trữ, phiên bản, nguồn lực và giới hạn giờ mỗi tuần theo thành viên.
- `project_members`: vai trò theo từng dự án; user không có vai trò toàn cục.
- `tasks` lưu công việc, thời lượng ước tính và ràng buộc. `events` lưu sự kiện và mốc lịch.
- `ScheduleBaseline` lưu một bản kế hoạch gốc cho mỗi dự án. `ScheduleRevision` lưu lịch sử các lần đổi lịch hoặc ràng buộc đã áp dụng.
- `discussions`, `comments`, `documents`: nội dung lâu dài và metadata tệp.
- `notifications`: hộp thư trong ứng dụng.
- `chat_messages`: một record delivery cho mỗi người nhận.
- `chat_attachments`: metadata và `gridFsFileId`; bytes nằm trong `uploads.files/uploads.chunks` của GridFS.
- `user_blocks`: quan hệ chặn có hướng.

Các thao tác thay đổi membership/manager/task liên quan dùng MongoDB transaction, vì vậy Mongo local cần replica set.

## Chat offline

```mermaid
sequenceDiagram
  participant A as Mobile A
  participant S as REST API
  participant D as MongoDB
  participant B as Mobile B
  A->>A: lưu SQLite + outbox
  A->>S: POST message
  S->>D: upsert theo messageId + receiver
  S-->>A: queued
  B->>S: GET sync(cursor)
  S->>D: đọc delivery của B
  S-->>B: message + nextCursor
  B->>B: upsert SQLite
  B->>S: POST read
  A->>S: GET sync(cursor)
  S-->>A: trạng thái delivered/read mới
```

Message ID làm khóa chống lặp khi outbox retry. Chat nhóm fan-out một delivery cho từng thành viên hiện hành. Khi user bị loại khỏi dự án, API không trả tin nhóm mới cho họ; lịch sử SQLite cũ vẫn còn trên thiết bị. Polling chạy khi app mở, hiện chưa có push/background sync bảo đảm.

## Lịch và nhắc việc

Ứng dụng tổng hợp công việc và sự kiện thành lịch ngày, tuần, tháng và năm. `expo-notifications` đặt lời nhắc và SQLite lưu ID của từng thông báo. Khi thời gian thay đổi, ứng dụng hủy nhắc cũ và đặt lại các mốc còn hiệu lực. Khi hoàn thành hoặc xóa việc, ứng dụng hủy nhắc liên quan.

Lịch dự án hỗ trợ sự kiện và mốc deadline dùng chung. Người có quyền quản lý công việc tạo và sửa các mục trong dự án đang hoạt động. Mốc deadline là một thời điểm trong lịch. Worker lưu lời nhắc vào hộp thông báo của thành viên còn quyền truy cập dự án, với khóa chống trùng theo mốc và hạn chót. Thiết bị đã tải lịch và cấp quyền cũng đặt thông báo hệ thống.

Google Calendar tích hợp qua OAuth. API đồng bộ hai chiều sự kiện cá nhân đã liên kết và nhập các sự kiện trong phạm vi người dùng cấp quyền. Khi mở lại màn Lịch, ứng dụng yêu cầu đồng bộ sớm và tải lại dữ liệu khi lượt xử lý hoàn tất. Thao tác sửa hoặc xóa sự kiện Google gửi `If-Match` để phát hiện phiên bản cũ. Quyền ghi lịch chính và đọc Google Tasks được cấp riêng. [Cấu hình Google Calendar](../README.md#kết-nối-google-calendar)

## Bảo mật

- JWT xác định user; client không được tự khai sender của message.
- Password lưu bằng bcrypt hash.
- Zod giới hạn trường, kiểu và độ dài payload.
- API kiểm tra membership/role trước mọi dữ liệu dự án, chat nhóm và tệp.
- Attachment tối đa 5 MiB/tệp, tối đa 3 tệp/lần; upload dùng tệp tạm trên API rồi stream vào GridFS, quyền tải được kiểm tra lại.
- Mobile cache tệp theo tài khoản trong thư mục riêng, xác minh kích thước, theo dõi LRU bằng SQLite và tự dọn khi vượt 200 MiB.
- Block được kiểm tra server-side, không chỉ khóa nút ở Mobile.
- `EXPO_PUBLIC_API_URL` là địa chỉ API trong bundle. MongoDB URI, JWT secret, thông tin OAuth và khóa LiveKit thuộc cấu hình máy chủ.

## Chạy local và Internet

Local dùng API `:4000`, MongoDB `:27017` và Metro `:8081`. Emulator truy cập host qua `10.0.2.2`. Khi hai thiết bị không cùng mạng, đưa API ra HTTPS bằng reverse proxy/tunnel rồi build app với `EXPO_PUBLIC_API_URL` tương ứng. Caddy mẫu chỉ expose API; MongoDB không nên mở trực tiếp ra Internet.

Bản DayMate Online dùng HTTPS để gọi API Node.js trên Render. Máy chủ truy cập MongoDB Atlas, giữ khóa của các dịch vụ tích hợp và cấp mã vào phòng sau khi kiểm tra quyền. Ứng dụng kết nối trực tiếp với LiveKit Cloud để truyền âm thanh, video và màn hình. Caddy là một phương án tự triển khai riêng.

## Giới hạn kiến trúc

- Chat polling 3 giây khi app ở foreground; khi app ở nền thì các vòng polling tạm dừng, và app chỉ đọc lại SQLite khi có tin gửi đi hoặc tin mới về. Vẫn chưa có push nên chưa tối ưu pin/băng thông cho sản phẩm lớn.
- Attachment bytes trong MongoDB chỉ phù hợp tệp nhỏ.
- Không có E2EE; server đọc được nội dung.
- `newArchEnabled` hiện tắt để giữ build ổn định; cần đánh giá lại khi nâng Expo/React Native.
