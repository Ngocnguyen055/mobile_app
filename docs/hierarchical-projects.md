# Dự án và nhóm dự án

## Quyền theo phạm vi

Khi tạo, chọn **Dự án** cho một nhóm làm việc hoặc **Nhóm dự án** nếu cần một dự án tổng và nhiều dự án con. Dữ liệu cũ giữ nguyên loại dự án đã chọn.

Chủ dự án tổng xem tiến độ và quản lý mọi dự án con. Khi tạo dự án con, chủ dự án tổng có thể chỉ định ngay người phụ trách từ danh sách thành viên dự án tổng. Chủ dự án tổng có quyền quản lý nhánh nhưng chỉ trở thành thành viên của nhánh và các kênh chat khi được chọn trong danh sách hoặc tự nhận phụ trách.

| Thao tác | Chủ dự án tổng | Người phụ trách dự án con | Thành viên |
| --- | --- | --- | --- |
| Tạo dự án con, chỉ định người phụ trách và thêm thành viên vào nhánh | Có | | |
| Đổi quyền riêng của thành viên trong từng dự án | Có | | |
| Tạo và quản lý công việc của nhánh | Có | Trong nhánh phụ trách | |
| Nộp kết quả công việc | Việc được giao | Việc được giao | Việc được giao |
| Duyệt và yêu cầu sửa | Có | Trong nhánh phụ trách | |
| Xem công việc, thảo luận và tài liệu | Mọi nhánh | Nhánh đã tham gia | Nhánh đã tham gia |

Mục **Thành viên và quyền** cho phép chủ dự án chọn vai trò và lưu nhiều thay đổi cùng lúc. Bảng có các quyền mời người, tự rời nhóm, thêm hoặc sửa sự kiện, xóa sự kiện, ẩn bài hoặc xóa bình luận, tạo hoặc xóa kênh, ghim tin, sửa ngân sách và giờ, sửa tải việc. Nút mời áp dụng ở dự án hoặc dự án tổng. Chủ dự án tổng trực tiếp thêm thành viên đã có vào nhánh. Khi thành viên tự rời dự án tổng, quyền ở các nhánh cũng được thu hồi và các việc được giao trở về chưa phân công.

## Luồng sử dụng trên Android

### Dự án

1. Mở **Dự án → Dự án → Tạo dự án**. Người tạo là **Chủ dự án**. Sau khi tạo, vào **⋯ → Thành viên**, nhập ít nhất hai ký tự của tên hoặc email rồi chọn **Gửi lời mời** bên cạnh tài khoản phù hợp.
2. Người nhận đăng nhập bằng tài khoản của mình, mở **Thông báo → Lời mời dự án** và chọn **Chấp nhận** hoặc **Từ chối**. Sau khi chấp nhận, họ thấy dự án trong tab **Dự án**. Chủ dự án có thể thu hồi lời mời đang chờ. Lời mời hết hạn sau bảy ngày.
3. Chủ dự án mở **Công việc**, tạo việc, nhập ngày bắt đầu, deadline và chọn người thực hiện. Có thể sửa, đổi phân công hoặc xóa việc. Thành viên xem danh sách, mở việc được giao và chuyển giữa **Chưa làm**, **Đang làm** và **Hoàn thành** trong phạm vi ràng buộc. Mỗi người có thể nhận nhiều việc.
4. Xem **Tổng quan** để biết việc sắp đến hạn, quá hạn và đang chờ ràng buộc. Mở **Công việc** để xem bảng trạng thái hoặc danh sách theo người. **⋯ → Tiến độ** cho biết kết quả theo từng thành viên. **Việc của tôi** trong DayMate gom cả công việc của các dự án khác.
5. Dùng **Lịch** xem các mốc của nhóm. Người có quyền vào **Thêm mục** để tạo cuộc họp hoặc mốc deadline dùng chung, có thể đặt nhắc. Công việc được giao cũng hiện trên lịch cá nhân để đối chiếu trùng giờ.
6. Mở **Trao đổi** để chat theo kênh và **⋯ → Thảo luận** để lưu bài, bình luận hoặc tài liệu cần tra lại. Chủ dự án quản lý thành viên ở **⋯ → Thành viên**, theo dõi số giờ và ngân sách ở **Nguồn lực**, đổi thông tin hoặc lưu trữ ở **Quản lý**.

### Nhóm dự án

Dùng nhóm dự án khi nhóm chia công việc theo bộ phận hoặc mảng phụ trách. Ví dụ, An tạo **Đồ án tốt nghiệp** làm dự án tổng. Bình quản lý nhánh **Mobile**, Chi quản lý nhánh **Backend**. Dũng có thể tham gia cả hai nhánh và xem mọi việc mình được giao ở **Việc của tôi**.

```mermaid
flowchart TD
    Total["Đồ án tốt nghiệp · An là Chủ dự án tổng"]
    Total --> Mobile["Mobile · Bình là Người phụ trách"]
    Total --> Backend["Backend · Chi là Người phụ trách"]
    Mobile --> UI["Thiết kế màn hình → Tích hợp API"]
    Backend --> API["Thiết kế dữ liệu → Xây API"]
```

#### 1. Chủ dự án tổng lập dự án tổng

An mở **Dự án → Nhóm dự án → Tạo dự án**, nhập tên rồi tạo. DayMate gán vai trò **Chủ dự án tổng** cho An trong dự án này. An mở **⋯ → Thành viên**, tìm Bình, Chi và Dũng theo tên hoặc email rồi gửi lời mời. Mỗi người đăng nhập tài khoản của mình và xử lý lời mời ở **Thông báo → Lời mời dự án**.

Sau khi chấp nhận, thành viên vào được dự án tổng để xem thông tin chung, lịch, thảo luận và kênh của tổng. Lời mời đang chờ có thể được thu hồi và tự hết hạn sau bảy ngày.

#### 2. Chủ dự án tổng chia nhánh và chọn người phụ trách

An mở **Dự án con** trong dự án tổng và chọn tạo nhánh. Khi tạo **Mobile**, An chọn Bình trong danh sách người đã vào tổng. Bình nhận quyền ngay. An có thể tạo **Backend** trước rồi chỉ định sau ở **Dự án con → ⋯ → Quản lý**.

Trong **Mobile → ⋯ → Thành viên → Thêm thành viên**, An chọn Dũng và những người cần thêm. Họ nhận thông báo ngay khi quyền vào nhánh được cấp. Một người có thể phụ trách Mobile và là thành viên ở Backend. Vai trò được xét theo từng dự án.

#### 3. Người phụ trách giao việc, nhân viên cập nhật

Bình mở **Mobile → Công việc**, chọn tạo việc, điền nội dung, giờ bắt đầu, hạn chót và người phụ trách. Bình chỉ giao được cho người đã tham gia Mobile. Ở **Quản lý → Duyệt công việc**, bật yêu cầu duyệt để dùng **Cần làm → Đang làm → Chờ duyệt → Hoàn thành**. Người phụ trách có thể trả việc về **Cần sửa** kèm ghi chú. Dùng **Công việc tổng** để giao và duyệt đầu việc chung cho các nhánh. Chế độ **Theo người** cho phép xem khối lượng của từng thành viên. **⋯ → Tiến độ** hiển thị kết quả theo người, việc sắp đến hạn và quá hạn.

Ví dụ, đặt quan hệ **FS** từ *Thiết kế màn hình* đến *Tích hợp API* trong Mobile. Dũng chỉ bắt đầu *Tích hợp API* khi việc thiết kế đã hoàn thành và đủ thời gian chờ đã đặt. Nếu nút đang mờ, Dũng chạm vào để xem lý do. DayMate chỉ cho chọn công việc làm mốc trong cùng một nhánh. Khi Dũng nhận việc từ nhiều nhánh, **Việc của tôi** tập hợp chúng theo trạng thái, còn **Lịch** giúp xem thời gian và các việc trùng giờ.

#### 4. Theo dõi và trao đổi đúng phạm vi

| Màn hình | Dùng ở dự án tổng | Dùng ở dự án con |
| -------- | ----------------- | ---------------- |
| **Tổng quan** | Theo dõi tiến độ các nhánh mà tài khoản có quyền xem | Xem việc sắp đến hạn, quá hạn và đang chờ ràng buộc |
| **Lịch** | Đặt buổi họp chung hoặc hạn nộp đồ án | Đặt buổi rà soát, mốc bàn giao hoặc deadline của nhánh |
| **Trao đổi** | Thông báo và họp chung trong kênh của tổng | Nhắn tin theo kênh, ghim tin, gửi tệp và vào phòng gọi của nhánh |
| **Thảo luận** | Lưu quyết định, biên bản hoặc tài liệu dùng chung | Đăng bài và bình luận về thiết kế hoặc công việc của nhánh |
| **Nguồn lực** | Ghi giờ dự kiến, giờ thực tế, ngân sách và số tiền đã chi của tổng | Ghi và theo dõi các số liệu tương ứng cho nhánh |

Chủ dự án tổng xem tất cả các nhánh. Người phụ trách và Thành viên thấy dự án tổng cùng những nhánh họ đã tham gia. Các mốc lịch nhóm xuất hiện với thành viên có quyền xem. Người được giao xem việc từ nhiều nhánh trong lịch cá nhân và có thể đặt thời điểm nhắc mặc định.

#### 5. Đổi người phụ trách, kết thúc và khôi phục

Trong **⋯ → Thành viên**, Chủ dự án tổng có thể chọn người đã tham gia nhánh để thay Người phụ trách. Khi xóa một Người phụ trách đang đương nhiệm, Chủ dự án tổng chọn người thay ở từng nhánh liên quan. Khi xóa một thành viên, việc đang giao cho họ có thể chuyển sang người đủ quyền ở các nhánh bị ảnh hưởng hoặc trở về **Chưa phân công**.

Khi nhóm hoàn thành đồ án, Chủ dự án tổng vào **⋯ → Quản lý** để lưu trữ dự án tổng. Các dự án con cũng chuyển sang chỉ đọc. Khi khôi phục dự án tổng, Chủ dự án tổng có thể khôi phục cả các nhánh hoặc giữ chúng ở trạng thái lưu trữ.

### Ràng buộc công việc

Ở **Dự án tổng → Quản lý**, chủ dự án có thể bật **Liên kết giữa các dự án con**. Mở chi tiết công việc để chọn việc đầu mối thuộc nhánh khác mà bạn có quyền xem. DayMate báo cho người được giao khi việc đầu mối hoàn thành. Liên kết này dùng để theo dõi tiến độ và không chặn thao tác hoặc tự dời lịch. Người chưa có quyền xem nhánh đầu mối chỉ thấy thông tin chung.

Khi tạo hoặc sửa việc B, vào **Ràng buộc tiến độ → Thêm ràng buộc**, chọn việc A trong cùng dự án, đọc mô tả và ví dụ của bốn quan hệ, rồi bấm **Xác nhận ràng buộc** và lưu việc. Thời gian chờ là tùy chọn. Trong **Công việc → Liên kết**, bạn xem hai đầu liên kết, trạng thái và lý do chờ, hoặc lọc **Chỉ mục đang chờ**. Chạm một đầu liên kết để mở việc tương ứng. Nếu bấm nút trạng thái đang bị chặn, DayMate giải thích điều kiện cần đạt.

| Quan hệ | Mốc ở việc A | Mốc bị ràng buộc ở việc B |
| ------- | ------------ | ------------------------- |
| FS      | A kết thúc   | B bắt đầu                 |
| SS      | A bắt đầu    | B bắt đầu                 |
| FF      | A kết thúc   | B kết thúc                |
| SF      | A bắt đầu    | B kết thúc                |

**Kịch bản demo ngắn.** Trong nhánh **Trải nghiệm Mobile** của bộ mẫu, mở **Công việc → Liên kết** và chọn **Chỉ mục đang chờ**. Chạm *Kiểm thử luồng nhận phiếu* rồi thử chuyển sang **Đang làm** để hiện điều kiện FS. Mở việc làm mốc *Làm màn xác nhận phiếu đổi* để chỉ ra người được giao, trạng thái và thời gian chờ 15 phút. Nếu cần minh họa việc mở khóa ngay, đặt độ lệch về 0 trong bản demo rồi hoàn thành việc làm mốc.

### Xem tác động khi đổi lịch

1. Đăng nhập `an.demo@example.test`, mở **Trạm Đổi Sách → Trải nghiệm Mobile** và sửa *Làm màn xác nhận phiếu đổi*.
2. Lùi hạn hoàn thành hai ngày, rồi bấm **Xem tác động**. DayMate trình bày lịch hiện tại, lịch đề xuất và người phụ trách cho *Kiểm thử luồng nhận phiếu* và *Chuẩn bị bản Android bàn giao*, cùng mốc kết thúc dự kiến của nhánh.
3. Sơ đồ **Chuỗi tác động** cho thấy việc gốc, các việc phụ thuộc và hướng liên kết. Chạm vào một việc để xem giờ bắt đầu, kết thúc và các mốc mà việc đó phụ thuộc. Bấm **Sửa việc gốc** để quay lại bản nháp. Khi chọn **Áp dụng đổi lịch**, máy chủ kiểm tra lại phiên bản và lưu toàn bộ lịch trong cùng giao dịch. Người được dời lịch nhận thông báo trong app.
4. Mở **Công việc → Liên kết → Dòng thời gian**. Bật bộ lọc việc găng để thấy việc có thời gian dự phòng bằng 0. Chạm vào một thanh để mở công việc tương ứng.

DayMate tự dời các việc phụ thuộc chưa bắt đầu, giữ nguyên thời lượng và chỉ dời đủ để thỏa ràng buộc. Dòng thời gian tính theo lịch của từng dự án, dùng thời gian liên tục. Mốc kết thúc được lấy từ hạn công việc muộn nhất trong lịch.

### Kế hoạch gốc và tải công việc

- Trong **Công việc → Liên kết → Dòng thời gian**, người có quyền quản lý có thể **Chốt kế hoạch gốc** khi dự án đã có ít nhất một công việc có hạn. Bật **So sánh mốc gốc** để xem các việc đổi lịch, thêm mới hoặc đã xóa và so sánh mốc kết thúc.
- Khi giao hoặc sửa việc, nhập **Thời lượng ước tính**. Mở **Công việc → Tải việc** để xem theo tuần, tính từ thứ Hai theo giờ Việt Nam. Việc chưa hoàn thành kéo qua nhiều tuần được chia giờ theo số ngày. Việc thiếu lịch hoặc thiếu ước tính có số đếm riêng.
- Người có quyền quản lý nguồn lực có thể đặt giới hạn giờ mỗi tuần cho từng thành viên. Bỏ trống để gỡ giới hạn. Giới hạn thuộc từng dự án và được gỡ khi thành viên rời dự án đó.

### Chỉnh mốc trong bản xem trước

1. Trên sơ đồ, chạm vào *Kiểm thử luồng nhận phiếu* rồi chọn **Chỉnh lịch**. Bạn có thể đổi cả mốc bắt đầu và mốc kết thúc. Các việc phụ thuộc giữ nguyên thời gian cũng hiện trên sơ đồ.
2. Thử đặt mốc bắt đầu trước lúc việc làm màn xác nhận kết thúc rồi bấm **Kiểm tra lịch**. DayMate giữ lựa chọn trong bản nháp, chỉ ra mốc sớm nhất theo FS và chặn nút áp dụng. Chọn lại mốc hợp lệ để thấy lịch bàn giao được tính tiếp.
3. Đặt hai việc khác nhau cho cùng một người trong khoảng giao nhau để minh họa cảnh báo. Chạm **khoảng trùng giờ** để xem hai thanh thời gian, phần vàng là khoảng giao nhau. DayMate báo khoảng trùng mới hoặc tăng thêm trong các dự án bạn có quyền xem. Bạn có thể xác nhận **Giữ lịch và áp dụng** nếu hai việc làm xen kẽ được.
4. Sau khi lưu, mở **Công việc → Liên kết → Lịch sử** để xem người thực hiện, lịch trước và sau, các ràng buộc đã thêm hoặc gỡ, và việc nào được sửa tay. Bản xem trước và lần lưu bị chặn không tạo mục lịch sử.

Thao tác chỉnh trong bản xem trước dành cho việc phụ thuộc chưa bắt đầu mà bạn có quyền sửa. Cảnh báo trùng giờ đối chiếu lịch công việc của các dự án bạn được xem. Lịch cá nhân và nội dung dự án ngoài quyền truy cập không được dùng trong phần cảnh báo.

### Trao đổi, tệp và cuộc gọi

- **Trao đổi** tổ chức chat theo kênh. Chọn kênh, tìm tin đã đồng bộ, mở tin ghim hoặc tệp đã gửi. Người có quyền có thể mở tùy chọn của một tin nhắn để chuẩn bị công việc từ nội dung đó.
- Bấm **⋯ → Thu hồi tin nhắn** trên tin do mình gửi. Sau khi đồng bộ, mọi thành viên thấy thông báo thu hồi và tin được gỡ ghim. Với chat riêng, mở thông tin cuộc trò chuyện để xóa lịch sử ở phía mình.
- Bấm biểu tượng **kẹp giấy** trong kênh để gửi ảnh hoặc tài liệu. Dùng **Thảo luận** để viết nội dung dài, đính kèm tệp và giữ bình luận cùng bài. Mỗi bài hoặc lần gửi chat hỗ trợ tối đa ba tệp, mỗi tệp 5 MiB.
- Bấm biểu tượng **camera** trên cùng kênh để vào phòng nhóm. Mỗi thành viên tự bật mic hoặc camera khi cần. Khi chia sẻ màn hình, Android yêu cầu xác nhận. Biểu tượng chat trong phòng mở ô gửi tin hoặc tệp về cùng kênh. [Cấu hình cuộc gọi nhóm](../README.md#cuộc-gọi-nhóm-trên-android)
- Bấm **Thông báo** ở đầu app để xem các mốc và cập nhật liên quan. **Lời mời dự án** cũng xuất hiện trong màn Thông báo. Trong danh sách lời mời đã gửi, chọn **Gửi link** để mở trình chia sẻ của thiết bị. Liên kết chỉ dùng được với tài khoản đã được mời. Người dùng điều chỉnh nhắc cá nhân và kết nối Google Calendar ở **Cá nhân → Cài đặt**.

## Xóa, lưu trữ và khôi phục

Chủ dự án độc lập hoặc Chủ dự án tổng có thể dùng **⋯ → Quản lý → Xóa dự án** để đưa dự án vào **Thùng rác**. Khi xóa dự án tổng, các dự án con cũng bị ẩn. **Dự án → Thùng rác → Khôi phục** trả lại quyền truy cập. Dự án con từng bị xóa riêng cần được khôi phục riêng sau dự án tổng.

- Xóa khỏi tổng sẽ xóa khỏi các dự án con liên quan. Xóa khỏi một dự án con không xóa khỏi tổng hoặc các dự án con khác.
- Nếu người bị xóa là Người phụ trách, Chủ dự án tổng chọn người thay thế đã tham gia từng dự án con bị ảnh hưởng. Người phụ trách không tự bổ nhiệm người kế nhiệm.
- Mặc định task chuyển thành chưa phân công. Có thể chuyển toàn bộ task sang một người; người nhận phải thuộc **mọi dự án bị ảnh hưởng**. Nếu không đáp ứng, API từ chối toàn bộ thao tác, không xóa một phần. Giao diện không tự thêm người nhận task vào dự án khác.
- Membership, manager, phân công task và phiên bản nhóm chat được cập nhật trong cùng transaction. Quyền đọc dữ liệu dự án bị thu hồi; API kiểm tra quyền mới ở mỗi lần gửi, sync và tải tệp nhóm.
- SQLite của thiết bị bị loại vẫn giữ lịch sử đã tải. API kiểm tra lại quyền khi đồng bộ. Thành viên có quyền xem một tin đã thu hồi nhận nội dung thay thế trong lượt đồng bộ tiếp theo.
- Lưu trữ dự án tổng lưu trữ mọi dự án con. Dự án lưu trữ vẫn đọc được nhưng không sửa task, lịch, thành viên, nguồn lực, bài, bình luận hoặc gửi chat mới. Khôi phục tổng có lựa chọn khôi phục tất cả con hoặc giữ con lưu trữ. Người phụ trách không khôi phục con khi tổng còn lưu trữ. Chưa có xóa vĩnh viễn dự án.

**Quá hạn** là trạng thái hiển thị tính từ `status != done` và `dueAt < hiện tại`. API lưu trạng thái nghiệp vụ `todo / doing / review / changes / done` và trả `effectiveStatus`; không cho đặt `overdue` bằng tay. Task hoàn thành không đổi thành quá hạn. Tiến độ tính lại khi tải dữ liệu; Android tính nhãn theo giờ thiết bị nên cần kiểm tra giờ các máy.

## Chat và thông báo

`Project.chatGroupId` là UUID ổn định lưu MongoDB, có ngay khi tạo dự án. `chatRevision` tăng khi đổi membership / manager / archive. Nhóm dự án tổng do Chủ dự án tổng quản lý; nhóm con do Người phụ trách quản lý. Android tải lại dữ liệu dự án định kỳ khi đang xem hoặc sau thao tác ghi.

Mobile gửi nhóm qua `POST /chat/messages/group`; API đọc membership hiện hành, từ chối dự án lưu trữ và fan-out một trạng thái delivery cho từng người nhận. `/chat/messages/sync` kiểm tra lại membership trước khi trả tin. Ứng dụng không hiển thị presence online/offline vì không còn dịch vụ presence riêng.

Collection `notifications` là **hộp thư trong ứng dụng**, chưa có push server. Không gửi cho actor. Bài mới thông báo thành viên đúng dự án. Bình luận mới thông báo tác giả bài, người đã bình luận và user được nhắc bằng `@[userId]`, luôn giới hạn trong membership; Android chưa có bộ chọn mention. Người đã bị loại không đọc được thông báo của dự án cũ; thông báo bài bị ẩn không lộ tiêu đề cho người không được xem.

Được thêm vào dự án, bổ nhiệm Người phụ trách, giao / cập nhật task và cập nhật dự án tạo thông báo phù hợp. API quét mỗi phút để tạo một thông báo cho người được giao task chưa hoàn thành, còn hạn trong 24 giờ, khóa chống trùng theo task + deadline. Không gửi thêm cho Người phụ trách ở bản này. Hộp thư giữ thông báo cũ như lịch sử, nên đổi deadline hoặc hoàn thành không xóa thông báo đã ghi. Notification cục bộ Android theo lựa chọn 1 tuần / 1 ngày / 1 giờ vẫn do cơ chế nhắc lịch riêng cập nhật / hủy.

## API chính

Các endpoint cần JWT. `version` nên gửi khi sửa dự án / membership / nguồn lực; Android gửi phiên bản đã đọc. Task PATCH cần `version`; sửa bài và bình luận dùng `revision` để phát hiện dữ liệu cũ. Payload không được chứa trường ngoài schema.

| Method / URL                                               | Payload hoặc kết quả                                                              |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `POST /projects`                                           | `{name, description?, kind: "independent" \| "hierarchical"}`                     |
| `GET /projects`, `GET /projects/:id`                       | Vai trò, quyền, thành viên; chi tiết tổng thêm `children` đã lọc quyền            |
| `DELETE /projects/:id`, `GET /projects/trash`              | Đưa dự án vào Thùng rác và xem dự án đã xóa của chính mình                         |
| `PATCH /projects/:id/restore-deleted`                     | Khôi phục dự án từ Thùng rác                                                      |
| `DELETE /chat/messages/:messageId`                         | Thu hồi tin của mình và gỡ ghim khỏi kênh                                         |
| `POST /projects/:id/children`                              | `{name, managerId, memberIds?, version?}`                                         |
| `GET /projects/:id/member-candidates?q=...`                | Tìm tài khoản theo tên hoặc email trong phạm vi được mời                           |
| `GET/POST /projects/:id/invitations`                       | Xem lời mời chờ, hoặc gửi lời mời bằng `{userId}`                                  |
| `DELETE /projects/:id/invitations/:invitationId`           | Thu hồi lời mời                                                                   |
| `GET /project-invitations`                                | Lời mời chờ của người đang đăng nhập                                              |
| `POST /project-invitations/:invitationId/respond`          | `{accept: boolean}`. API thêm membership khi chấp nhận                            |
| `POST /chat/groups/:groupId/call-token`                    | URL và token tạm thời cho thành viên của kênh                                     |
| `PUT /projects/:id/manager`                                | `{userId, version?}`                                                              |
| `DELETE /projects/:id/members/:userId`                     | `{version?, reassignTo?: id \| null, replacementManagers?: [{projectId,userId}]}` |
| `POST /projects/:id/members`                               | `{userIds}` để thêm thành viên từ tổng vào dự án con.                              |
| `PATCH /projects/:id/access`                               | Lưu người phụ trách và các quyền đã thay đổi của nhiều thành viên.               |
| `PATCH /projects/:id/members/:userId/permissions`          | Chủ dự án chỉnh quyền của một thành viên.                                         |
| `POST /projects/:id/answers`                               | `{question}`, trả nguồn tra cứu và câu trả lời khi có mô hình cục bộ.             |
| `PATCH /projects/:id`                                      | `{name?, description?, reviewRequired?, version?}`                                                 |
| `PATCH /projects/:id/archive`                              | `{archived, restoreChildren?, version?}`                                          |
| `PATCH /projects/:id/resources`                            | Bốn số giờ / ngân sách + `version?`                                               |
| `GET /projects/:id/schedule-baseline`                     | Kế hoạch gốc hoặc `null`                                                         |
| `POST /projects/:id/schedule-baseline`                    | Chốt kế hoạch gốc, trả bản đã chốt nếu gọi lại                                    |
| `PUT /projects/:id/workload-capacity/:memberId`           | `{minutes}` nguyên từ 0 đến 10080 hoặc `null` để gỡ giới hạn                      |
| `GET /projects/:id/progress`                               | Tổng, `byProject`, `byPerson[].tasks` có `effectiveStatus`                        |
| `/projects/:id/discussions`                                | GET danh sách, POST JSON hoặc multipart `title / body / files`                    |
| `/projects/:id/discussions/:postId`                        | PATCH nội dung của tác giả với `revision`; DELETE tác giả hoặc moderator          |
| `PATCH /projects/:id/discussions/:postId/visibility`       | `{hidden: boolean}` dành cho moderator                                            |
| `/projects/:id/discussions/:postId/comments`               | GET / POST `{body}`                                                               |
| `/projects/:id/discussions/:postId/comments/:commentId`    | PATCH `{body,revision}` hoặc DELETE                                               |
| `GET /projects/:id/documents/:documentId`                  | Tệp sau kiểm tra quyền dự án và bài                                               |
| `GET /notifications?limit=50`                              | Hộp thư của chính người đăng nhập; tối đa 100 mục                                 |
| `PATCH /notifications/:id/read`, `/notifications/read-all` | Đánh dấu đã đọc                                                                   |

Lỗi thường gặp: 400 payload sai, 403 ngoài quyền, 404 không tồn tại / nội dung không được xem, 409 version cũ hoặc thiếu người thay Người phụ trách, 423 dự án đã lưu trữ. Khi gặp 409, tải lại trước khi sửa; không tự ghi đè thay đổi của người khác.

## Cấu hình và chuyển dữ liệu cũ

Transaction nhiều collection cần **MongoDB replica set**. Atlas dùng được với URI hiện tại, không đổi sang Mongo khác. Local dùng Compose đã cấu hình replica set `rs0`; URI mẫu có `?replicaSet=rs0`. Docker vẫn là tùy chọn.

API dùng `JWT_SECRET` ở server. Không đưa secret hoặc `MONGO_URL` vào biến `EXPO_PUBLIC_*`, vì mọi biến public được đóng gói vào ứng dụng.

Với database cũ: dừng API, sao lưu database rồi chạy tại thư mục gốc:

```powershell
npm.cmd run migrate:projects
# Đọc kết quả DRY RUN trước; lệnh trên không sửa dữ liệu.
npm.cmd run migrate:projects -- --apply
```

Migration bổ sung kind độc lập, membership/roles, group UUID ổn định, archive/version và revision của bài cũ; bỏ phân công task cho user không còn trong dự án. Tệp cũ được giữ để tải trong Thảo luận. Có thể chạy lại, không đổi group UUID đã lưu. Không chạy migration khi các service đang ghi dữ liệu.

Kiểm tra tích hợp riêng bằng `npm.cmd run test:hierarchy-api`: script tạo **database tạm riêng** trên cluster được cấu hình, chạy HTTP API với Mongo thật và dọn đúng database tạm ở cuối. Tài khoản DB cần quyền tạo / xóa database tạm. Script không chuyển đổi hay xóa database của app.

## Trạng thái kiểm chứng

Các test tự động kiểm tra ACL, phạm vi manager, transaction/session, thay manager, version conflict, archive cascade, post/comment/file permissions, inbox scope, task ownership và thu hồi quyền chat nhóm qua REST API. Một phần database trong unit test được mock. Chạy Android export chỉ kiểm tra đóng gói JavaScript, không chứng minh UI hoặc chức năng trên thiết bị.

Trước buổi demo, chạy kiểm tra với tài khoản ở các vai trò khác nhau trên Android. Thử thông báo hệ thống, gửi tệp và gọi trên hai thiết bị có quyền vào cùng kênh. Xem [test-plan.md](test-plan.md) và [cấu hình đồng bộ Google Calendar](../README.md#kết-nối-google-calendar).
