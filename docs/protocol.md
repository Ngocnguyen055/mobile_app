# Giao thức REST chat

Các thiết bị gửi và đồng bộ tin nhắn qua REST API có JWT. Môi trường triển khai qua Internet dùng HTTPS.

## Message envelope

```ts
type ChatMessage = {
  messageId: string;       // UUID do client tạo, dùng chống lặp
  sessionId: string;       // UUID của lượt gửi
  senderId: string;        // API lấy từ JWT
  receiverId: string;      // một user nhận cụ thể
  groupId?: string | null; // null cho 1:1, UUID cho nhóm
  type: "text" | "attachment";
  timestamp: number;       // epoch milliseconds
  body: string;
  attachments?: Array<{
    id: string;
    name: string;
    mime: string;
    size: number;
  }>;
  recalledAt?: string;    // ISO 8601 khi tin đã bị thu hồi
  sequence: number;
};
```

Tin 1:1 có `groupId = null`. Tin nhóm được API fan-out thành một envelope/delivery cho mỗi `receiverId`; các record giữ cùng `messageId` và `groupId`.

## Trạng thái

- `queued`: API đã lưu, người nhận chưa sync.
- `delivered`: API đã trả tin cho người nhận qua endpoint sync.
- `read`: người nhận đã mở hội thoại và xác nhận đọc.
- `received` là trạng thái trong response khi người đồng bộ là người nhận.
- `failed` được lưu trên Mobile khi gửi thất bại với lỗi từ chối của API.

SQLite có thể giữ `pending`, `sent`, `received` để tương thích lịch sử cục bộ; trạng thái authoritative của tin đã lên server là queued/delivered/read.

## Endpoint

Tất cả endpoint dưới đây cần `Authorization: Bearer <JWT>`.

```text
GET    /users/search?email=...
GET    /users/:userId
GET    /chat/blocks
POST   /chat/blocks/:userId
DELETE /chat/blocks/:userId
GET    /chat/relationships/:userId

POST   /chat/attachments
GET    /chat/attachments/:attachmentId

POST   /chat/messages/direct
POST   /chat/messages/group
GET    /chat/messages/sync?cursor=...&limit=100
POST   /chat/messages/read
DELETE /chat/messages/:messageId
DELETE /chat/conversations/direct/:userId
```

### Tạo tin 1:1

```json
{
  "receiverId": "507f1f77bcf86cd799439011",
  "messageId": "0f6c9b1c-038a-4a25-b749-bc51df265da8",
  "sessionId": "32c94056-7164-47ab-b3a5-94ebf943076e",
  "timestamp": 1793450000000,
  "sequence": 1793450000000,
  "body": "Xin chào",
  "attachmentIds": []
}
```

API lấy sender từ JWT. Schema từ chối trường `senderId` trong payload và yêu cầu nội dung hoặc ít nhất một tệp. Nếu một trong hai phía đã chặn phía kia, API từ chối gửi.

### Tạo tin nhóm

Payload giống direct nhưng thay `receiverId` bằng UUID `groupId` của kênh. API tra dự án sở hữu kênh, kiểm tra quyền gửi và lấy danh sách người nhận từ thành viên hiện tại. Gửi direct trả về một delivery, còn gửi nhóm trả về mảng delivery.

### Đồng bộ

```json
{
  "items": [
    { "message": {}, "status": "received" }
  ],
  "nextCursor": "opaque-cursor",
  "hasMore": false
}
```

Client lưu cursor sau khi ghi trang vào SQLite và gửi lại nguyên giá trị ở lần gọi tiếp theo. `limit` mặc định là 100, cho phép từ 1 đến 200. App đọc tiếp khi `hasMore = true`, đến giới hạn số trang của một lượt đồng bộ.

### Xác nhận đọc

```json
{ "messageIds": ["0f6c9b1c-038a-4a25-b749-bc51df265da8"] }
```

API chỉ đánh dấu các delivery có receiver là user hiện tại. User khác không thể xác nhận thay.

### Thu hồi tin đã gửi

`DELETE /chat/messages/:messageId` chỉ áp dụng cho tin do người gọi gửi. Khi đồng bộ, delivery đã thu hồi có `recalledAt`, nội dung rỗng và danh sách tệp rỗng. Với tin nhóm, API kiểm tra quyền ghi của kênh và gỡ ghim cùng giao dịch thu hồi.

## Attachment

Upload dùng `multipart/form-data`, tối đa 3 file và 5 MiB/file. Request phải có đúng một target: `receiverId` hoặc `groupId`. API ghi multipart vào tệp tạm, stream vào GridFS rồi xóa tệp tạm; không giữ toàn bộ file trong RAM. Sau upload, client đưa các ID nhận được vào `attachmentIds` của message. Quyền tải kiểm tra sender/receiver của direct hoặc membership hiện tại của group.

Metadata lưu trong `chat_attachments`; bytes nằm ở GridFS (`uploads.files`, `uploads.chunks`). Endpoint tải stream nội dung theo yêu cầu. Mobile cache file đã xem theo tài khoản và dùng lại file cục bộ; khi mở rộng quy mô nên chuyển sang object storage và URL ký ngắn hạn.

## Chống trùng, thứ tự và retry

- Unique key `(messageId, receiver)` khiến retry cùng message không tạo bubble thứ hai.
- Trong hội thoại, Mobile sắp theo `timestamp`, `messageId`, sender và receiver để có thứ tự xác định.
- Mobile ghi message và outbox SQLite trước khi gọi API.
- Lỗi mạng/5xx giữ outbox để retry.
- Với HTTP 401, 408, 425 và 429, ứng dụng giữ yêu cầu trong hàng đợi để thử lại khi có thể. Với các mã 4xx còn lại, ứng dụng đánh dấu tin là `failed` và bỏ yêu cầu khỏi hàng đợi.

Không có hàng đợi relay hoặc ACK từ peer. `delivered/read` là ACK ở cấp ứng dụng do API và thiết bị nhận cập nhật.

## Xóa và block

Xóa hội thoại thêm user hiện tại vào `hiddenFor` và xóa lịch sử hội thoại phía họ trong SQLite. Phía còn lại vẫn giữ lịch sử. Khi một trong hai người chặn người kia, API từ chối tin 1:1 mới và giữ dữ liệu đã lưu.

## Lỗi chuẩn

- `400`: schema, ID hoặc cursor sai, hoặc tệp vượt giới hạn khai báo của API.
- `401`: JWT thiếu hoặc hết hạn.
- `403`: bị chặn, ngoài membership hoặc không có quyền tệp.
- `404`: user/group/message/tệp không tồn tại hoặc bị che theo quyền.
- `409`: message ID xung đột với nội dung khác hoặc version conflict.
- `423`: dự án đã lưu trữ.
