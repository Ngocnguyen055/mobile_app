# Kịch bản demo DayMate

## Chuẩn bị

- MongoDB truy cập được, API chạy ở cổng 4000.
- Development build đã cài trên ít nhất một emulator. Phần chat offline nên có hai emulator/điện thoại.
- Đặt `EXPO_PUBLIC_API_URL` theo thiết bị. Emulator dùng `http://10.0.2.2:4000`, điện thoại dùng IP LAN cùng mạng hoặc URL HTTPS của máy chủ.
- Chạy `npm.cmd run seed` cho kịch bản An, Bình, Chi bên dưới. Xem tài khoản trong [README](../README.md#tạo-dữ-liệu-mẫu).
- Để trình diễn tình huống ở Phần 3 của báo cáo, dùng `npm.cmd run seed:demo` trên môi trường thử nghiệm. Bộ dữ liệu này gồm nhóm dự án **Trạm Đổi Sách** và dự án độc lập **Tạp chí Góc Sân**. Dùng các tài khoản có đuôi `.demo@example.test` trong README. Tài khoản của kịch bản kiểm thử ba người bên dưới thuộc bộ dữ liệu khác.
- Xóa/ghi chú rõ dữ liệu thử cũ để demo có kết quả dễ quan sát.

## Phần 1 — đăng nhập và lịch cá nhân

1. Đăng nhập Bình, rồi mở **Lịch** nếu thiết bị đã đổi màn hình mở đầu.
2. Chuyển giữa **Ngày**, **Tuần**, **Tháng** và **Năm**. Kiểm tra ngày đang chọn và công việc xuất hiện trong đúng khoảng thực hiện.
3. Chọn một ngày khác, bấm **Thêm sự kiện**.
4. Nhập Nội dung sự kiện, dùng date/time picker cho bắt đầu/kết thúc, chọn mốc nhắc rồi lưu.
5. Mở lại để sửa, sau đó xóa; giải thích reminder cũ được cập nhật/hủy.
6. Chuyển bộ lọc Tất cả/Cá nhân/Dự án và giải thích lịch dự án chỉ đọc từ màn hình lịch tổng.

Nếu đã cấu hình Google OAuth, tạo một sự kiện trong DayMate để kiểm tra lịch phụ **DayMate** trên Google. Tạo một sự kiện trên lịch Google chính, quay lại **Lịch** trong DayMate rồi chờ mục tự xuất hiện. Thử riêng Google Tasks sau khi cấp quyền đọc. [Cấu hình và phạm vi đồng bộ](../README.md#kết-nối-google-calendar)

## Phần 2 — dự án và phân quyền

1. An tạo một dự án phân cấp và trở thành Giám đốc.
2. Trong Thành viên, tìm Bình và Chi theo tên hoặc email rồi gửi lời mời. Đăng nhập hai tài khoản đó và chấp nhận trong **Dự án → Lời mời dự án**.
3. Tạo dự án con và chọn Bình làm Trưởng phòng. Từ tài khoản Bình, chấp nhận lời mời vào dự án con.
4. Vào dự án con, mời Chi từ danh sách thành viên dự án tổng. Từ tài khoản Chi, chấp nhận lời mời vào dự án con.
5. Bình tạo task có ngày giờ bắt đầu/kết thúc, phân công Chi.
6. Chi đăng nhập: xem task và chỉ cập nhật task của mình; thử thao tác quản lý không được phép để chứng minh API từ chối.
7. Mở Tiến độ, bung danh sách task từng người; chỉ ra chưa làm/đang làm/hoàn thành/quá hạn.
8. An lưu trữ dự án; xác nhận chỉ đọc. Khôi phục và chọn chính sách dự án con.
9. Giao Chi một task **09:00–11:00** ở **Giao diện** và một task **10:00–12:00** ở dự án khác. Đăng nhập Chi, mở **Lịch → Dự án** và chạm nhãn **Trùng giờ** để xem khoảng **10:00–11:00**. Đổi task thứ hai sang **11:00–12:00** để kiểm tra cảnh báo biến mất.
10. Trong một dự án con, mở **Công việc → Liên kết → Dòng thời gian** để xem việc găng. Chốt kế hoạch gốc rồi đổi một hạn và so sánh hai mốc. Mở **Tải việc** để xem giờ ước tính theo tuần.

## Phần 3 — thảo luận và thông báo

1. Đăng bài trong dự án kèm ảnh/tệp nhỏ.
2. User khác bình luận; tạo đủ bình luận để chứng minh vùng comment có thanh cuộn riêng.
3. Tác giả sửa nội dung của mình; manager thử ẩn/xóa nội dung vi phạm nhưng không sửa nội dung người khác.
4. Mở 🔔 Thông báo, đánh dấu đã đọc và mở dự án liên quan.

## Phần 4 — chat 1:1 giao offline

1. Trên thiết bị A, Bình mở **Tin nhắn**, tìm `an@example.test` và mở hội thoại.
2. Giữ thiết bị B/An chưa mở app. Bình gửi text và một tệp nhỏ.
3. Chỉ ra trạng thái `Đã gửi`; đây là tin đã được lưu để giao, không phải online P2P.
4. Mở app trên thiết bị B và đăng nhập An. Chờ đồng bộ để thấy hội thoại có tin mới.
5. An mở hội thoại. Tin đến trên máy B chỉ hiện giờ gửi. Sau lần đồng bộ, máy A hiển thị `Đã xem` dưới tin đã gửi.
6. Nhấn nút thông tin để xem ảnh/tệp đã gửi.
7. Chặn Bình từ An; thử gửi mới và ghi lại lỗi. Bỏ chặn để tiếp tục.
8. Nhấn giữ hội thoại ở danh sách để thử Xóa hoặc Chặn; giải thích xóa chỉ áp dụng phía hiện tại.

## Phần 5 — chat nhóm và thay đổi thành viên

1. Mở tab **Trao đổi** của dự án có An, Bình và Chi rồi gửi văn bản và tệp.
2. Tắt app của Chi, gửi thêm một tin, sau đó mở lại Chi để kiểm tra sync.
3. Giám đốc loại Chi khỏi dự án.
4. Gửi tin nhóm mới; Chi không được sync tin mới hoặc tải tệp mới, nhưng SQLite cũ trên máy vẫn giữ lịch sử trước đó.

Nếu đã cấu hình LiveKit, dùng hai tài khoản còn trong kênh để thử gọi nhóm, chia sẻ màn hình và gửi tệp trong cuộc gọi. [Cấu hình gọi nhóm](../README.md#cuộc-gọi-nhóm-trên-android)

## Phần 6 — lỗi và phục hồi

1. Dừng API trong khi app còn mở.
2. Gửi một tin text 1:1. Bubble phải được giữ trong SQLite/outbox và giao diện báo đồng bộ tạm gián đoạn.
3. Khởi động lại API; trong vài giây outbox tự retry.
4. Khởi động lại Mobile; lịch sử SQLite và cursor phải được phục hồi, không tạo bubble trùng.

## Bằng chứng cần nhóm tự thu

- Ảnh hai thiết bị của chat offline trước/sau khi người nhận mở app.
- Log API/Mongo cho cùng Message ID và trạng thái queued → delivered → read.
- Ảnh block, xóa hội thoại, ảnh/tệp và chat nhóm sau thay membership.
- Ảnh quyền của ba vai trò, task picker, tiến độ, archive và notification.
- Kết quả `typecheck`, `lint`, `test`, Android export/build và thời gian phép đo hiệu năng.

Chỉ đưa ảnh/log thật vào báo cáo. Android JavaScript export không chứng minh APK đã cài được; emulator đơn không chứng minh chat hai thiết bị.
