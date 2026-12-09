# Kế hoạch kiểm thử

## Phân biệt phạm vi

- **Tự động trên máy phát triển:** domain policy, API route/service với mock database, SQLite in-memory, typecheck, lint và Android JavaScript export.
- **Tích hợp Mongo thật:** các script `test:*` dùng URI trong `.env`; cần database test và quyền phù hợp.
- **Thủ công trên thiết bị:** UI/picker/notification, lifecycle Android, hai tài khoản/two-device chat, mạng yếu và APK.

Không xem unit test hoặc export là bằng chứng OAuth, notification hay build APK đã hoạt động trên thiết bị thật.

## Ma trận ca kiểm thử

| ID | Loại | Tình huống | Kỳ vọng | Bằng chứng |
| --- | --- | --- | --- | --- |
| F1 | Chức năng | Đăng ký, đăng nhập đúng/sai mật khẩu | JWT chỉ cấp cho credential hợp lệ | `api-auth.test.ts` + API thật |
| F2 | Chức năng | CRUD sự kiện cá nhân bằng picker | Lưu đúng start/end, sửa/xóa được, lịch Việt Nam | calendar tests + ảnh thiết bị |
| F3 | Chức năng | Tạo task có start/end và phân công | `startsAt < dueAt`, lịch và tiến độ cập nhật | API/task tests + ảnh |
| F4 | Chức năng | Reminder khi deadline đổi/hoàn thành | Hủy ID cũ, lập lại hoặc không còn notification | test policy + thiết bị |
| F5 | Chức năng | Dự án phân cấp và ba vai trò | Giám đốc/Trưởng phòng/Nhân viên đúng ACL | hierarchy tests + 3 login |
| F6 | Chức năng | Archive/restore tổng và dự án con | Archived chỉ đọc; cascade/restore đúng lựa chọn | hierarchy route test + API thật |
| F7 | Chức năng | Bài, bình luận, file và moderation | Tác giả sửa mình; manager chỉ ẩn/xóa đúng phạm vi | discussion tests + UI |
| F8 | Chức năng | Chat 1:1 khi người nhận chưa mở app | queued trong Mongo, sync sau, delivered/read | persistence tests + 2 thiết bị |
| F9 | Chức năng | Chat nhóm khi một user offline | Fan-out theo member; user sync sau | persistence test + 3 login |
| F10 | Chức năng | Tìm email, block và xóa hội thoại | Không tải danh bạ; block server-side; xóa một phía | direct-chat tests + UI |
| F11 | Chức năng | Một người nhận task từ hai dự án trong cùng ngày | Lịch hiện tên dự án, khoảng thời gian và cảnh báo khi thực sự chồng giờ | `calendar.test.ts`, kiểm thử API và ảnh thiết bị |
| F12 | Chức năng | Tạo sự kiện trên mỗi lịch sau khi kết nối Google | Sự kiện DayMate lên lịch phụ. Sự kiện có quyền đọc từ Google xuất hiện khi quay lại Lịch, kể cả khi chưa bấm Đồng bộ ngay | `google-calendar.test.ts` và tài khoản Google thử nghiệm trên Android |
| F13 | Chức năng | Cấp quyền Google Tasks và tạo nhiệm vụ có ngày | Lịch hiển thị nhiệm vụ cùng trạng thái hoàn thành | Tài khoản Google thử nghiệm trên Android |
| F14 | Chức năng | Chốt kế hoạch gốc rồi đổi hạn của một việc | Mốc gốc được giữ và màn Dòng thời gian hiển thị chênh lệch | `project-planning.test.ts` và UI với MongoDB |
| F15 | Chức năng | Giao việc kéo qua hai tuần và đặt giới hạn giờ | Giờ được chia theo ngày, hiển thị cảnh báo vượt giới hạn | `project-planning.test.ts` và UI |
| F16 | Chức năng | Hai thành viên gọi trong cùng kênh, chia sẻ màn hình và gửi tệp | Cả hai vào phòng, thấy hình chia sẻ và nhận tệp trong kênh | Kiểm tra token API và hai thiết bị kết nối LiveKit |
| F17 | Chức năng | Thu hồi tin do mình gửi | Người nhận thấy tin đã thu hồi sau đồng bộ, ghim của tin nhóm được gỡ | `test:hierarchy-api` và hai thiết bị |
| C1 | Đồng thời | Hai manager PATCH cùng version cũ | Một request thành công, request còn lại 409 | API test + Mongo replica set |
| C2 | Đồng thời | Outbox retry đồng thời cùng Message ID | Unique `(messageId, receiver)`, không bubble trùng | persistence test + DB query |
| R1 | Lỗi/phục hồi | Dừng API khi gửi text, sau đó mở lại | SQLite/outbox giữ tin và tự retry | `mobile-chat-sync.test.ts` + thủ công 2 thiết bị |
| R2 | Lỗi/phục hồi | Force stop/restart app giữa lúc sync | Cursor phục hồi, upsert idempotent, không mất lịch sử | SQLite/sync tests + thiết bị |
| S1 | Dữ liệu sai/bảo mật | Giả sender/receiver/group hoặc ID sai | JWT quyết định sender; schema/ACL từ chối | API persistence/security tests |
| S2 | Dữ liệu sai/bảo mật | User ngoài dự án tải tệp/đọc group | 403/404, không lộ metadata/bytes | discussion/chat tests |
| S3 | Dữ liệu sai/bảo mật | File quá 5 MiB hoặc quá 3 file | 400, không tạo message nửa chừng | multipart API test |
| P1 | Hiệu năng | Sync 1.000 delivery, page/cursor | Ghi p50/p95/max và RAM thật; không đặt ngưỡng giả | script đo + file evidence |

## Lệnh tự động

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run export -w @daymate/mobile
```

`test:calendar-api` và `test:contacts-api` dùng database trong `MONGO_URL` và cần dữ liệu từ `npm.cmd run seed`. Chạy trên môi trường development. `test:hierarchy-api` dùng database tạm riêng.

```powershell
npm.cmd run test:calendar-api
npm.cmd run test:contacts-api
npm.cmd run test:hierarchy-api
```

Luôn ghi ngày, commit, Node/JDK/Android version, database dùng local hay Atlas và toàn bộ output. Không chép số test cũ nếu vừa xóa/thêm test.

## Kiểm tra chat thủ công hai thiết bị

1. Dùng hai emulator hoặc một emulator + điện thoại, mỗi máy một tài khoản.
2. Người nhận đóng app; người gửi gửi text/tệp và chụp trạng thái queued.
3. Mở người nhận, đợi polling, chụp message và trạng thái phía gửi.
4. Tắt API, gửi text, kiểm tra outbox; mở API và kiểm tra retry.
5. Gửi lại cùng Message ID bằng công cụ HTTP ở môi trường test, đếm record Mongo.
6. Block, giả JWT/user target, thử file quá giới hạn và user ngoài group.
7. Tạo nhóm ba user, loại một user rồi gửi tin mới; xác nhận user bị loại không sync được.

## Phép đo hiệu năng

Khi bổ sung script benchmark, có thể dùng quy trình sau.

- tạo database test riêng;
- seed tối thiểu 1.000 delivery cho một user;
- gọi sync theo page như Mobile thực tế;
- đo từ client bằng `performance.now()` sau một lượt warm-up;
- báo p50/p95/max, page size, số record, cấu hình máy và Atlas/local;
- dọn đúng dữ liệu test ở cuối.

Không đưa con số vào báo cáo trước khi script được chạy và output được lưu trong `docs/evidence/`.

## Tiêu chí trước khi demo

- Typecheck/lint/test/export đều xanh ở commit demo.
- API `/health` và đăng nhập Atlas/local thành công.
- Development build Android đã được cài lại sau lần thay dependency native gần nhất.
- Hai thiết bị chứng minh chat offline, block và attachment.
- Ba tài khoản chứng minh ACL và thay đổi membership nhóm.
- Ảnh và log ghi thời điểm chạy cùng phiên bản đã kiểm thử.
