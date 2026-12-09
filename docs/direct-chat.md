# Chat Mobile có lưu và giao offline

DayMate lưu tin nhắn qua REST API vào MongoDB. Người nhận đồng bộ khi mở ứng dụng. SQLite trên mỗi thiết bị giữ lịch sử đã tải và tin đang chờ gửi.

## Phạm vi

- Tìm người chat bằng email, không có kết bạn hoặc tải toàn bộ danh bạ.
- Chat 1:1 và nhóm tự đồng bộ theo thành viên dự án.
- Text, ảnh và tệp; tối đa 3 tệp/lần, 5 MiB/tệp.
- Trạng thái `queued`, `delivered`, `read`; Message ID chống trùng.
- SQLite giữ lịch sử, cursor và outbox trên Android.
- Chặn tài khoản, xóa hội thoại phía người thao tác và kiểm tra quyền tải tệp.

## Luồng gửi

### Người gửi có API

1. Mobile tạo `messageId`, `sessionId`, timestamp và sequence.
2. Tin 1:1 được ghi SQLite với trạng thái `queued`.
3. `POST /chat/messages/direct` lưu document trong `chat_messages`.
4. Nếu người nhận đang offline, document tiếp tục ở trạng thái `queued`.
5. Khi người nhận mở app, polling gọi `/chat/messages/sync`; API trả tin và đổi trạng thái thành `delivered`.
6. Khi người nhận mở hội thoại, `/chat/messages/read` đổi trạng thái thành `read`.
7. Người gửi nhận trạng thái mới ở lần sync tiếp theo.

### Máy gửi tạm mất API

Tin text 1:1 được giữ trong `chat_outbox`. Polling thử gửi lại khi API hoạt động. Ảnh/tệp phải upload trước nên cần kết nối API tại thời điểm chọn tệp; nếu message create lỗi sau upload, metadata đã có được giữ trong outbox và gửi lại.

### Nhóm dự án

API tra kênh theo `groupId` và kiểm tra thành viên của dự án sở hữu kênh. Mỗi `messageId` có một bản ghi cho từng người nhận để theo dõi trạng thái riêng. Sau khi một người bị loại khỏi dự án, SQLite của họ vẫn giữ lịch sử đã tải và API chỉ giao tin mới cho thành viên hiện tại. Dự án lưu trữ từ chối tin và tệp mới.

## REST API

Danh sách endpoint và payload gửi, đồng bộ, đọc, thu hồi và tệp nằm trong [giao thức REST chat](protocol.md).

## MongoDB

### `chat_messages`

Mỗi record gồm Message ID, sender, receiver, group/project tùy chọn, body, attachment references, timestamp, sequence, status, delivered/read time và `hiddenFor`. Unique index `(messageId, receiver)` bảo đảm retry không tạo bản trùng.

### `chat_attachments`

Attachment thuộc đúng một direct receiver hoặc group. Metadata giữ `gridFsFileId`; bytes được chia chunk trong GridFS thay vì nằm trong document metadata. Response danh sách chỉ gồm `id`, `name`, `mime`, `size`, còn endpoint tải stream bytes khi cần. Dữ liệu `Buffer` cũ vẫn đọc được để tương thích; tệp mới không dùng cách đó.

### `user_blocks`

Block là quan hệ có hướng. Nếu một trong hai phía chặn, API từ chối tin 1:1 mới. Các tin queued từ người bị chặn chưa giao được ẩn với blocker. Block không tự xóa lịch sử đã có.

## SQLite Android

- `messages`: lịch sử hiển thị theo user scope.
- `chat_outbox`: request chưa ghi được lên API.
- `chat_sync_state`: cursor đồng bộ tăng dần theo `updatedAt + _id`.
- `direct_chat_contacts`: hội thoại đã mở hoặc contact suy ra từ message.
- `direct_chat_preferences`: cache block cục bộ.
- `attachment_cache`: URI, kích thước, MIME và thời điểm truy cập gần nhất của file đã cache theo tài khoản.

Mọi lần sync đều upsert theo khóa message nên nhận lặp không tạo bubble trùng. App polling khoảng 3 giây khi đang mở và sync ngay lúc khởi tạo/open hội thoại.

Ảnh/tệp được tải một lần vào cache riêng của tài khoản, kiểm tra kích thước trước khi dùng lại và dọn theo LRU khi tổng cache vượt 200 MiB. Cache được xóa lúc đăng xuất; hệ điều hành vẫn có thể tự dọn thư mục cache khi thiếu dung lượng.

## Xóa và quyền

Xóa hội thoại thêm user hiện tại vào `hiddenFor` trên các tin direct và xóa lịch sử hội thoại trên thiết bị của họ. Người còn lại vẫn giữ lịch sử. Tin gửi sau khi xóa sẽ xuất hiện bình thường. Thu hồi áp dụng cho một tin do chính mình gửi. Sau đồng bộ, tin hiển thị trạng thái đã thu hồi và API từ chối tải tệp chỉ còn gắn với tin đã thu hồi.

## Cách kiểm thử thủ công

1. Chạy MongoDB, API và Metro/development client.
2. Đăng nhập Bình trên máy A, giữ An chưa mở app.
3. Bình tìm `an@example.test`, gửi text và ảnh. Bubble phải hiện `Đã gửi` dù An chưa mở ứng dụng.
4. Mở app và đăng nhập An trên máy B. Sau khi đồng bộ, hội thoại xuất hiện và tin phía Bình tiếp tục hiện `Đã gửi`.
5. An mở hội thoại. Tin đến chỉ hiện giờ gửi. Phía Bình chuyển sang `Đã xem` sau lần đồng bộ.
6. Tắt API rồi gửi một tin text từ Bình. Tin hiện `Đang gửi` và được giữ trong hàng đợi SQLite. Khi mở lại API, app tự gửi lại và hiện `Đã gửi` sau khi server lưu tin.
7. Tạo dự án có ba thành viên. Tắt app một người, gửi văn bản hoặc ảnh trong **Trao đổi**, rồi mở lại máy người đó và kiểm tra lịch sử.
8. Xóa một thành viên rồi gửi tin nhóm mới; thiết bị bị loại không được sync tin đó.

## Giới hạn đã xác định

- Polling chỉ chạy ổn định khi app đang mở; chưa có FCM/Expo push hoặc background worker bảo đảm.
- Không có mã hóa đầu cuối; API/MongoDB nhìn thấy nội dung.
- Attachment nằm trong MongoDB GridFS, giới hạn 5 MiB/tệp và 3 tệp/lần; Atlas miễn phí vẫn có giới hạn tổng dung lượng.
- Không có gọi thoại/video, thu hồi tin hoặc delivery giữa hai máy khi cả hai đều không thể truy cập API.
- Test tự động dùng model mock và SQLite thật trong bộ nhớ; vẫn cần kiểm chứng Atlas và hai Android/emulator thật.
