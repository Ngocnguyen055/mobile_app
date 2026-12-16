import type { DayMateGuideDestination } from "../../shared/projectAnswers.ts";

export type DayMateGuide = {
  id: string;
  terms: string[];
  destination?: DayMateGuideDestination;
  vi: { title: string; steps: string[] };
  en: { title: string; steps: string[] };
};

export const dayMateGuides: readonly DayMateGuide[] = [
  {
    id: "group-call",
    terms: ["video call", "group call", "project call", "voice chat", "call room", "video chat", "voice call", "camera button", "camera icon", "camera permission", "microphone", "mic", "gọi video", "cuộc gọi", "gọi nhóm", "gọi thoại", "phòng gọi", "nút camera", "biểu tượng camera", "quyền camera", "gọi điện", "gọi trong kênh"],
    destination: { area: "project", tab: "chat" },
    vi: { title: "Gọi video trong kênh dự án", steps: [
      "Mở Dự án → chọn dự án → Trao đổi (Chat) → chọn kênh bạn đã tham gia, ví dụ kênh Chung.",
      "Bấm biểu tượng camera ở góc trên của kênh để vào phòng gọi. Các thành viên khác mở cùng kênh và bấm nút đó để vào cùng phòng.",
      "Khi đã kết nối, bấm Bật mic hoặc Bật camera theo nhu cầu và cấp quyền Android nếu được hỏi.",
      "Nếu không thấy nút gọi, kiểm tra bạn đã tham gia kênh và kênh có cho phép trao đổi. Nếu DayMate báo bản Android chưa hỗ trợ gọi, hãy dùng bản DayMate có tích hợp LiveKit. Nếu kết nối gián đoạn, bấm Thử kết nối lại. Nếu vẫn lỗi, người vận hành cần kiểm tra máy chủ LiveKit có truy cập được từ thiết bị hay không.",
    ] },
    en: { title: "Join a project video call", steps: [
      "Open Projects → choose a project → Chat → select a channel you have joined, such as General.",
      "Tap the camera icon in the channel header to join the call room. Other participants open the same channel and tap the same button.",
      "Once connected, turn on your mic or camera as needed and grant Android permissions if prompted.",
      "If the button is missing, check that you joined the channel and that it allows conversations. If your Android build lacks calling support, use a DayMate build with LiveKit. If the connection drops, tap Retry connection. If it still fails, ask the server operator to check that LiveKit is reachable from your device.",
    ] },
  },
  {
    id: "screen-share",
    terms: ["screen share", "screen sharing", "screenshare", "share my screen", "share your screen", "share screen", "present my screen", "chia sẻ màn hình", "chiếu màn hình", "trình bày màn hình"],
    destination: { area: "project", tab: "chat" },
    vi: { title: "Chia sẻ màn hình khi gọi nhóm", steps: [
      "Vào phòng gọi bằng biểu tượng camera ở đầu kênh Trao đổi của dự án.",
      "Khi đã kết nối trên Android, bấm Chia sẻ màn hình trong thanh điều khiển và xác nhận yêu cầu của hệ điều hành.",
      "Khi trình bày xong, bấm Dừng chia sẻ.",
    ] },
    en: { title: "Share your screen in a group call", steps: [
      "Join the call room from the camera icon in the project Chat channel header.",
      "Once connected on Android, tap Share screen in the call controls and confirm the system prompt.",
      "Tap Stop sharing when you finish presenting.",
    ] },
  },
  {
    id: "google-calendar",
    terms: ["google calendar", "google tasks", "google sync", "calendar sync", "sync my calendar", "sync events", "lịch google", "đồng bộ lịch", "đồng bộ google", "gg calendar", "gg calender", "google calender", "outlook"],
    destination: { area: "account", page: "integrations" },
    vi: { title: "Kết nối và đồng bộ Google Calendar", steps: [
      "Mở Cá nhân → Cài đặt → Google Calendar, bấm Kết nối Google Calendar rồi đăng nhập và cấp quyền trên Google. Tích hợp lịch hiện có trong DayMate là Google Calendar.",
      "Sự kiện cá nhân từ DayMate được xuất sang lịch phụ DayMate trên Google. Để nhập sự kiện từ lịch Google chính, bật Cho phép xem lịch Google chính. Muốn xem cả nhiệm vụ có ngày, cấp thêm quyền Cho phép xem Google Tasks.",
      "Quay lại Lịch → Tất cả hoặc Cá nhân để xem mục đã nhập. DayMate kiểm tra thay đổi tự động khi API đang chạy. Dùng Đồng bộ ngay nếu muốn yêu cầu một lượt ngay.",
      "Nếu Google báo ứng dụng đang thử nghiệm, nhờ người quản lý cấu hình Google OAuth kiểm tra tài khoản Google của bạn có trong danh sách người dùng thử không.",
    ] },
    en: { title: "Connect and sync Google Calendar", steps: [
      "Open Account → Settings → Google Calendar, select Connect Google Calendar, sign in, and grant access on Google. DayMate currently integrates with Google Calendar.",
      "DayMate exports personal events to a secondary calendar named DayMate. Enable access to your primary Google calendar to import its events. Grant Google Tasks access to import dated tasks.",
      "Open Calendar → All or Personal to see imported items. DayMate checks for updates automatically while its API is running. Tap Sync now to request an immediate check.",
      "If Google says the app is in testing, ask the Google OAuth administrator to check whether your account is on the test user list.",
    ] },
  },
  {
    id: "personal-calendar",
    terms: ["personal calendar", "my calendar", "calendar", "calendar view", "calendar conflict", "overlapping events", "overlap", "create an event", "add an event", "add event", "edit event", "event location", "lịch cá nhân", "lịch của tôi", "tạo sự kiện", "thêm sự kiện", "sửa sự kiện", "trùng lịch", "trùng giờ", "địa điểm sự kiện"],
    destination: { area: "app", view: "calendar" },
    vi: { title: "Lập lịch cá nhân và xem trùng giờ", steps: [
      "Mở Lịch ở thanh dưới và chọn chế độ Ngày, Tuần, Tháng hoặc Năm.",
      "Bấm Sự kiện để thêm mục. Điền tiêu đề, giờ bắt đầu và kết thúc, địa điểm hoặc ghi chú nếu cần, rồi lưu. Chạm mục có sẵn để mở chi tiết hoặc chỉnh sửa nếu có quyền.",
      "Chọn một ngày để xem danh sách theo giờ. Kiểm tra dấu trùng giờ khi các mục có khung giờ chồng nhau. Nếu hai mục có vẻ trùng nhưng không được đánh dấu, kiểm tra giờ bắt đầu, giờ kết thúc và mục Cả ngày.",
    ] },
    en: { title: "Plan your calendar and check overlaps", steps: [
      "Open Calendar in the bottom bar and choose Day, Week, Month, or Year.",
      "Tap Event to add an item. Enter its title, start and end times, optional location or notes, and save. Tap an existing item to view or edit it when allowed.",
      "Select a day to see its timed agenda. Check overlap indicators for entries that intersect. If two entries look like they overlap but are not flagged, check their start and end times and whether either is marked All day.",
    ] },
  },
  {
    id: "project-calendar",
    terms: ["project calendar", "team calendar", "project event", "project milestone", "add milestone", "lịch dự án", "lịch nhóm", "sự kiện dự án", "thêm mốc", "mốc deadline", "cột mốc"],
    destination: { area: "project", tab: "calendar" },
    vi: { title: "Thêm sự kiện hoặc mốc vào lịch dự án", steps: [
      "Trong dự án, mở Menu dự án → Lịch.",
      "Nếu có quyền quản lý công việc, bấm Thêm mục, chọn loại sự kiện hoặc mốc deadline, nhập thời gian và lưu.",
      "Thành viên có quyền xem dự án có thể thấy mục này trên lịch của họ.",
    ] },
    en: { title: "Add an event or milestone to the project calendar", steps: [
      "Inside the project, open the project menu → Calendar.",
      "If your role can manage tasks, tap Add item, choose event or deadline, enter the time, and save.",
      "People with access to the project can see the item on their calendars.",
    ] },
  },
  {
    id: "notifications",
    terms: ["inbox", "notifications", "notification", "unread", "push notifications", "invitation notification", "thông báo", "chưa đọc", "chuông thông báo", "thông báo lời mời"],
    destination: { area: "app", view: "notifications" },
    vi: { title: "Xem thông báo và lời mời", steps: [
      "Bấm biểu tượng chuông để mở Thông báo. Dùng bộ lọc Chưa đọc để xem các mục mới và chạm thông báo để mở nội dung liên quan.",
      "Kiểm tra lời mời ở Dự án → Lời mời dự án. Với thông báo nhắc việc trên Android, mở Cá nhân → Cài đặt → Thông báo và lời nhắc để kiểm tra quyền thiết bị.",
    ] },
    en: { title: "Find notifications and invitations", steps: [
      "Tap the bell to open Inbox. Use the Unread filter for new items and tap a notification to open the related item.",
      "Find project invitations under Projects → Project invitations. For Android reminders, open Account → Settings → Notifications and reminders to check device permissions.",
    ] },
  },
  {
    id: "reminders",
    terms: ["reminder", "reminders", "remind me", "reminder lead time", "deadline alert", "nhắc nhở", "lời nhắc", "nhắc deadline", "nhắc hạn", "báo trước", "nhắc trước", "nhắc việc", "thời gian nhắc"],
    destination: { area: "account", page: "reminders" },
    vi: { title: "Đặt lời nhắc sự kiện và deadline", steps: [
      "Mở Cá nhân → Cài đặt → Thông báo và lời nhắc. Kiểm tra Thông báo hệ thống và cấp quyền trong Android nếu cần.",
      "Chọn thời gian báo trước cho Sự kiện lịch mới hoặc Công việc được giao, chẳng hạn 1 tuần, 1 ngày hoặc 1 giờ.",
      "Khi tạo hoặc sửa một sự kiện, bạn cũng có thể chọn thời điểm nhắc riêng cho sự kiện đó.",
    ] },
    en: { title: "Set event and deadline reminders", steps: [
      "Open Account → Settings → Notifications and reminders. Check System notifications and grant Android permission if needed.",
      "Choose a lead time for New calendar events or Assigned tasks, such as one week, one day, or one hour.",
      "When creating or editing a calendar event, you can also choose reminders specific to that event.",
    ] },
  },
  {
    id: "language",
    terms: ["app language", "language", "language settings", "switch to english", "switch to vietnamese", "change to english", "change to vietnamese", "ngôn ngữ", "tiếng anh", "tiếng việt", "anh việt"],
    destination: { area: "account", page: "settings" },
    vi: { title: "Đổi ngôn ngữ DayMate", steps: [
      "Mở Cá nhân → Cài đặt → Ngôn ngữ ứng dụng. Chọn Tiếng Việt hoặc English.",
      "Tùy chọn đổi nhãn và hướng dẫn của ứng dụng. Tên dự án, công việc và tin nhắn hiển thị theo nội dung đã nhập.",
    ] },
    en: { title: "Change the DayMate language", steps: [
      "Open Account → Settings → App language. Choose English or Tiếng Việt.",
      "This changes app labels and instructions. Project names, task titles, and messages keep their original text.",
    ] },
  },
  {
    id: "preferences",
    terms: ["default calendar view", "default calendar", "start screen", "startup screen", "default screen", "app preferences", "màn mở đầu", "màn mặc định", "kiểu xem mặc định", "lịch mặc định", "lịch và khởi động"],
    destination: { area: "account", page: "preferences" },
    vi: { title: "Chọn màn mở đầu và kiểu xem lịch mặc định", steps: [
      "Mở Cá nhân → Cài đặt → Lịch và khởi động.",
      "Chọn Lịch, Việc của tôi hoặc Dự án làm màn mở đầu. Chọn Ngày, Tuần, Tháng hoặc Năm làm kiểu xem lịch mặc định.",
    ] },
    en: { title: "Choose a start screen and default calendar view", steps: [
      "Open Account → Settings → Calendar and startup.",
      "Choose Calendar, My tasks, or Projects as your start screen. Choose Day, Week, Month, or Year as your default calendar view.",
    ] },
  },
  {
    id: "project-members",
    terms: ["invite link", "invite people", "invite members", "invite someone", "invite my", "invite users", "add members", "add colleagues", "permissions", "access matrix", "leave a project", "leave the project", "roles", "mời thành viên", "mời người", "thêm thành viên", "link mời", "liên kết mời", "phân quyền", "cấp quyền", "rời dự án", "thoát nhóm", "out nhóm", "vai trò"],
    destination: { area: "project", tab: "members" },
    vi: { title: "Mời thành viên và chỉnh quyền dự án", steps: [
      "Mở dự án → Menu dự án → Thành viên và quyền. Nếu có quyền mời, tìm người dùng DayMate theo tên hoặc email rồi chọn họ trong danh sách. Sau khi gửi lời mời, dùng Gửi link cạnh lời mời nếu muốn chia sẻ liên kết với người đó.",
      "Người được mời có thể vào Dự án → Lời mời dự án để chấp nhận. Để đưa người đã thuộc nhóm dự án vào dự án con, chủ nhóm dự án chọn họ từ danh sách thành viên của dự án cấp trên.",
      "Chủ nhóm dự án có thể mở bảng phân quyền, chọn vai trò và bật hoặc tắt từng quyền. Nếu muốn rời dự án, chọn Rời nhóm ở trang Thành viên và quyền khi tùy chọn xuất hiện.",
    ] },
    en: { title: "Invite project members and manage permissions", steps: [
      "Open a project → project menu → People & access. With invite permission, find a DayMate user by name or email and select them. After sending an invitation, use the link action beside it to share it with that person.",
      "Invitees can accept under Projects → Project invitations. To add someone already in the program to a subproject, the program owner selects them from the parent membership list.",
      "Program owners can use the permission matrix to choose a role and toggle individual permissions. To leave a project, choose Leave project in People & access if available.",
    ] },
  },
  {
    id: "project-navigation",
    terms: ["subproject", "subprojects", "child project", "create a project", "create project", "exit project", "back to projects", "project menu", "project list", "dự án con", "nhóm dự án", "tạo dự án", "thoát màn dự án", "quay lại dự án", "danh sách dự án", "menu dự án"],
    destination: { area: "app", view: "projects" },
    vi: { title: "Mở, tạo và chuyển giữa các dự án", steps: [
      "Chọn Dự án ở thanh dưới để mở danh sách. Dùng nút tạo dự án để lập dự án riêng hoặc nhóm dự án.",
      "Trong nhóm dự án, mở Dự án con để chuyển sang dự án được phép xem. Chủ nhóm dự án có thể tạo dự án con và chỉ định người phụ trách.",
      "Từ màn dự án, bấm mũi tên quay lại ở đầu màn hình để về cấp trên hoặc danh sách, hoặc chọn thẳng Lịch, Việc của tôi, Tin nhắn hay Cá nhân ở thanh dưới.",
    ] },
    en: { title: "Open, create, and switch projects", steps: [
      "Tap Projects in the bottom bar to open the list. Use the new project button to create a standalone project or program.",
      "Open Subprojects in a program to switch to a project you can access. The program owner can create a subproject and appoint its lead.",
      "From a project, tap the back arrow at the top to return to its parent or the list, or use the bottom bar to open Calendar, My tasks, Messages, or Account.",
    ] },
  },
  {
    id: "task-workflow",
    terms: ["task", "kanban", "task board", "assign a task", "create task", "add task", "task workflow", "task status", "submit for review", "approve a task", "request changes", "công việc", "bảng công việc", "giao việc", "tạo việc", "tạo task", "cần làm", "chờ duyệt", "gửi duyệt", "yêu cầu sửa", "duyệt việc", "trạng thái công việc"],
    destination: { area: "project", tab: "tasks" },
    vi: { title: "Tạo, phân công và duyệt công việc", steps: [
      "Trong nhóm dự án, vào Dự án con rồi chọn nhánh phụ trách. Mở Công việc để tạo việc, chọn người thực hiện và đặt thời gian theo quyền.",
      "Người thực hiện mở công việc, chọn Bắt đầu làm rồi Gửi duyệt và cung cấp kết quả theo yêu cầu của biểu mẫu.",
      "Người duyệt kiểm tra công việc đang Chờ duyệt, rồi chọn Hoàn thành hoặc Yêu cầu sửa và ghi lý do. Dùng bảng trạng thái hoặc danh sách để theo dõi các việc.",
    ] },
    en: { title: "Create, assign, and review tasks", steps: [
      "In a program, open Subprojects and choose the relevant branch. Open Tasks to add work, select an assignee, and set its schedule if you have permission.",
      "The assignee opens the task, chooses Start work, then submits it for review with the requested result.",
      "The reviewer opens a task In review and marks it Done or requests changes with a note. Use the board or list to follow tasks.",
    ] },
  },
  {
    id: "my-tasks",
    terms: ["my tasks", "assigned to me", "personal task list", "filter my tasks", "việc của tôi", "việc được giao", "việc cá nhân", "lọc công việc"],
    destination: { area: "app", view: "myTasks" },
    vi: { title: "Xem công việc được giao cho mình", steps: [
      "Bấm Việc của tôi ở thanh dưới để xem công việc được giao cho bạn từ các dự án có quyền truy cập.",
      "Tìm theo tên công việc hoặc tên dự án, hoặc lọc theo trạng thái. Chạm vào công việc để mở chi tiết.",
    ] },
    en: { title: "Find work assigned to you", steps: [
      "Tap My tasks in the bottom bar to see work assigned to you across projects you can access.",
      "Search by task or project name or filter by status. Tap a task to open its details.",
    ] },
  },
  {
    id: "dependencies",
    terms: ["dependencies", "dependency", "dependent tasks", "critical path", "blocking task", "cross project link", "phụ thuộc", "việc găng", "đường găng", "ràng buộc", "liên kết công việc", "việc bị chặn"],
    destination: { area: "project", tab: "tasks" },
    vi: { title: "Đặt phụ thuộc và xem việc găng", steps: [
      "Mở Công việc trong dự án rồi mở công việc cần lên lịch. Nếu có quyền chỉnh sửa, vào phần phụ thuộc để chọn công việc liên quan và kiểu ràng buộc.",
      "Ví dụ, chọn kết thúc → bắt đầu để việc sau chỉ bắt đầu sau khi việc trước kết thúc. Liên kết giữa các dự án con cần quyền tương ứng trong nhóm dự án.",
      "Mở Kế hoạch → Dòng thời gian để xem việc găng. Khi một việc găng chậm, mốc kết thúc của kế hoạch có thể bị dời.",
    ] },
    en: { title: "Set dependencies and inspect the critical path", steps: [
      "Open Tasks in the project, then open the task you want to schedule. With edit permission, use the dependencies section to select a related task and a relationship.",
      "For example, finish-to-start means the next task starts after the prerequisite finishes. Cross-subproject links require permission from the parent project.",
      "Open Plan → Timeline to see critical tasks. A delay on the critical path can move the planned completion date.",
    ] },
  },
  {
    id: "project-progress",
    terms: ["project progress", "track progress", "progress dashboard", "báo cáo tiến độ", "biểu đồ tiến độ", "xem tiến độ", "theo dõi tiến độ"],
    destination: { area: "project", tab: "progress" },
    vi: { title: "Xem tiến độ và lịch thực hiện dự án", steps: [
      "Mở Tổng quan để xem số liệu hoàn thành của dự án. Với một nhóm dự án, mở Dự án con để xem từng phần mà bạn có quyền truy cập.",
      "Mở Menu dự án → Tiến độ để xem tiến độ thành viên. Chọn Kế hoạch để xem dòng thời gian và phụ thuộc.",
    ] },
    en: { title: "View project progress and the schedule", steps: [
      "Open Overview for completion figures. In a parent project, open Subprojects to view the projects you can access.",
      "Open the project menu → Progress to see member progress. Choose Plan for the timeline and dependencies.",
    ] },
  },
  {
    id: "project-resources",
    terms: ["budget settings", "set a budget", "manage budget", "project budget", "resource management", "project resources", "ngân sách", "nguồn lực"],
    destination: { area: "project", tab: "resources" },
    vi: { title: "Theo dõi nguồn lực và ngân sách", steps: [
      "Chọn Menu dự án → Nguồn lực để xem số giờ và ngân sách dự kiến so với thực tế.",
      "Người có quyền quản lý nguồn lực có thể sửa các số liệu ở đây và lưu thay đổi.",
    ] },
    en: { title: "Track resources and budget", steps: [
      "Open the project menu → Resources to compare planned and actual hours and budget.",
      "Users with resource management permission can edit and save those figures.",
    ] },
  },
  {
    id: "project-activity",
    terms: ["project activity", "activity log", "activity feed", "nhật ký hoạt động", "lịch sử hoạt động", "xem ai đổi lịch"],
    vi: { title: "Xem nhật ký hoạt động", steps: [
      "Trong dự án có công việc, mở menu dự án → Nhật ký hoạt động. Các thay đổi được nhóm theo ngày và ghi tên người thực hiện.",
      "Chạm Tất cả hoạt động để lọc theo tạo hoặc xóa việc, trạng thái, phân công, chỉnh lịch hoặc chốt kế hoạch gốc.",
    ] },
    en: { title: "View project activity", steps: [
      "In a project with tasks, open the project menu → Project activity. Changes are grouped by day and show who made them.",
      "Tap All activity to filter by task creation, deletion, status, assignment, schedule changes or baseline capture.",
    ] },
  },
  {
    id: "task-work-log",
    terms: ["log time", "work log", "time entries", "actual time", "ghi giờ làm", "thời gian thực tế", "nhật ký giờ làm"],
    vi: { title: "Ghi giờ làm cho công việc", steps: [
      "Trong Công việc, mở chi tiết một việc → Thời gian thực tế → Ghi giờ làm. Người được giao hoặc quản lý nhập số phút và ghi chú rồi chọn Lưu giờ làm.",
      "Tổng thời gian được đối chiếu với ước tính của việc. Bạn có thể xóa mục mình đã ghi khi dự án còn hoạt động.",
    ] },
    en: { title: "Log time on a task", steps: [
      "In Tasks, expand a task → Actual time → Log time. The assignee or manager can enter minutes and an optional note, then select Save time.",
      "Compare total time logged with the task estimate. You can remove your own entries while the project is active.",
    ] },
  },
  {
    id: "schedule-baseline",
    terms: ["schedule baseline", "baseline", "project timeline", "kế hoạch gốc", "chốt kế hoạch", "mốc gốc", "dòng thời gian dự án", "đường cơ sở"],
    vi: { title: "Chốt và so sánh kế hoạch gốc", steps: [
      "Mở dự án có công việc → Kế hoạch → Dòng thời gian. Người có quyền quản lý dự án có thể chọn Chốt kế hoạch gốc sau khi đã lập lịch.",
      "Sau khi thay đổi lịch, bật So sánh mốc gốc để xem lịch hiện tại, lịch đã chốt và mức lệch mốc kết thúc.",
    ] },
    en: { title: "Save and compare a schedule baseline", steps: [
      "Open a project with tasks → Plan → Timeline. With project management permission, choose Save schedule baseline after scheduling the work.",
      "After changing the schedule, enable Compare baseline to compare the original dates, current dates, and finish milestone.",
    ] },
  },
  {
    id: "task-priority-checklist",
    terms: ["task checklist", "add a checklist", "add checklist item", "task priority", "important tasks", "mức ưu tiên", "việc quan trọng", "thêm mục checklist"],
    vi: { title: "Đặt ưu tiên và theo dõi checklist", steps: [
      "Khi tạo hoặc sửa công việc, chọn Mức ưu tiên và dùng Thêm mục checklist để ghi các bước cần làm.",
      "Mở chi tiết công việc để đánh dấu các mục. Người được giao có thể đánh dấu khi việc chưa chờ duyệt hoặc hoàn thành. Trong Việc của tôi, bộ lọc Quan trọng hiển thị việc chưa xong ở mức Cao hoặc Khẩn cấp.",
    ] },
    en: { title: "Set priority and track a checklist", steps: [
      "When creating or editing a task, choose Priority and use Add checklist item to list the steps.",
      "Expand the task to check items. Assignees can check items before review or completion. The Important filter in My tasks shows open high or urgent tasks.",
    ] },
  },
  {
    id: "global-search",
    terms: ["global search", "search daymate", "tìm trong daymate", "tìm toàn ứng dụng", "tìm kiếm toàn cục"],
    destination: { area: "app", view: "calendar" },
    vi: { title: "Tìm dự án, công việc và sự kiện", steps: [
      "Bấm biểu tượng kính lúp ở đầu màn Lịch hoặc màn chính, rồi nhập ít nhất hai ký tự của tên cần tìm.",
      "Chọn một dự án, công việc hoặc sự kiện DayMate trong kết quả để mở chi tiết. Kết quả chỉ gồm dữ liệu bạn được quyền xem.",
    ] },
    en: { title: "Find projects, tasks and events", steps: [
      "Tap the search icon at the top of Calendar or a main screen, then enter at least two characters from the name.",
      "Choose a project, task, or DayMate event from the results to open it. Results are limited to records you can access.",
    ] },
  },
  {
    id: "project-workload",
    terms: ["workload", "weekly capacity", "estimated hours", "tải việc", "tải công việc", "giờ mỗi tuần", "thời lượng ước tính"],
    vi: { title: "Xem tải việc và đặt giới hạn theo tuần", steps: [
      "Mở dự án có công việc → Kế hoạch → Tải việc. Chọn tuần cần xem. Người có quyền quản lý tải việc có thể đặt giới hạn giờ cho thành viên.",
      "Nhập thời lượng ước tính khi tạo hoặc sửa công việc. Biểu mẫu kiểm tra mọi tuần công việc đi qua trong dự án và hiển thị tuần có tải cao nhất. Bạn vẫn có thể giao việc nếu có tuần vượt giới hạn.",
    ] },
    en: { title: "Check workload and set weekly capacity", steps: [
      "Open a project with tasks → Plan → Workload and select a week. Users with workload management permission can set weekly capacity for members.",
      "Enter estimated hours when creating or editing a task. The assignment form checks every affected week in the project and highlights the busiest one. You can still assign a task after a capacity warning.",
    ] },
  },
  {
    id: "project-archive",
    terms: ["archive a project", "archive project", "archived project", "restore a project", "restore project", "delete a project", "delete project", "project trash", "lưu trữ dự án", "dự án đã lưu trữ", "khôi phục dự án", "xóa dự án", "thùng rác dự án"],
    destination: { area: "project", tab: "management" },
    vi: { title: "Lưu trữ, xóa và khôi phục dự án", steps: [
      "Mở Menu dự án → Quản lý. Nếu có quyền quản lý, chọn Lưu trữ để chuyển dự án sang chế độ chỉ xem. Tại đây cũng có nút Khôi phục cho dự án đã lưu trữ.",
      "Khi lưu trữ cả nhóm dự án, các dự án con cũng được lưu trữ. Khi khôi phục, bạn có thể chọn khôi phục cả các dự án con.",
      "Nếu chủ dự án đã chuyển dự án vào Thùng rác, mở danh sách Dự án → Thùng rác rồi chọn Khôi phục.",
    ] },
    en: { title: "Archive, remove, and restore a project", steps: [
      "Open the project menu → Management. With management permission, choose Archive to make the project read-only. Archived projects can also be restored from this screen.",
      "Archiving a program archives its subprojects. When restoring the program, you can choose whether to restore its subprojects.",
      "If the owner moved the project to Trash, open the project list → Trash and choose Restore.",
    ] },
  },
  {
    id: "project-chat",
    terms: ["channel", "project chat", "group chat", "pin a message", "pinned message", "message thread", "reply in thread", "thread", "make a task from a message", "kênh chat", "chat nhóm", "trao đổi", "ghim tin nhắn", "luồng trả lời", "trả lời tin nhắn", "đổi kênh", "tạo việc từ tin nhắn"],
    destination: { area: "project", tab: "chat" },
    vi: { title: "Trao đổi và tìm tin nhắn trong kênh dự án", steps: [
      "Mở Trao đổi trong dự án. Bấm tên kênh ở đầu màn để đổi kênh. Dùng biểu tượng kính lúp để tìm trong lịch sử đã đồng bộ.",
      "Mở tùy chọn của tin nhắn để trả lời theo luồng, ghim nếu có quyền hoặc chuẩn bị công việc từ nội dung trao đổi.",
      "Dùng biểu tượng đính kèm cạnh ô soạn tin để gửi ảnh hoặc tệp vào kênh đang mở.",
    ] },
    en: { title: "Chat and find messages in a project channel", steps: [
      "Open Chat in the project. Tap the channel name in the header to switch channels. Use the search icon to find messages in synced history.",
      "Open a message's actions to reply in a thread, pin it when permitted, or prepare a task from the conversation.",
      "Use the attachment button near the composer to send an image or file to the current channel.",
    ] },
  },
  {
    id: "direct-messages",
    terms: ["direct message", "private chat", "direct chat", "dm", "message someone", "block a user", "tin nhắn riêng", "nhắn riêng", "chat riêng", "nhắn tin trực tiếp", "chặn người dùng", "chặn tài khoản"],
    destination: { area: "app", view: "messages" },
    vi: { title: "Gửi tin nhắn riêng", steps: [
      "Mở Tin nhắn ở thanh dưới rồi chuyển sang Trực tiếp. Chọn một hội thoại hoặc tìm tài khoản DayMate để bắt đầu trò chuyện.",
      "Dùng màn thông tin của hội thoại để mở các tùy chọn như chặn người dùng hoặc xóa hội thoại phía bạn.",
    ] },
    en: { title: "Send a direct message", steps: [
      "Open Messages in the bottom bar and select Direct. Choose a conversation or find a DayMate account to start chatting.",
      "Open the conversation info for options such as blocking the user or removing the conversation from your list.",
    ] },
  },
  {
    id: "documents",
    terms: ["attachment", "attachments", "download a file", "download file", "download photos", "save a file", "preview a file", "preview file", "project files", "file", "files", "tệp đính kèm", "xem tệp", "tải tệp", "tải file", "tải ảnh", "tải xuống", "tài liệu", "mở tệp"],
    destination: { area: "project", tab: "documents" },
    vi: { title: "Mở, xem trước và tải tệp", steps: [
      "Mở Tài liệu trong dự án, hoặc chạm tệp đính kèm trong tin nhắn hay bài viết nơi tệp được gửi.",
      "App mở màn xem tệp. Với ảnh được hỗ trợ, bạn có thể xem trước ngay. Từ đó chọn Tải xuống trên Android hoặc dùng các tùy chọn Mở và Chia sẻ.",
    ] },
    en: { title: "Open, preview, and download files", steps: [
      "Open Files in the project, or tap an attachment in the message or post where it was shared.",
      "DayMate opens the file viewer. Supported images can be previewed there. Choose Download on Android or use the Open and Share actions.",
    ] },
  },
  {
    id: "discussions",
    terms: ["write a post", "create a post", "make a post", "publish a post", "discussion board", "discussions", "discussion", "comment on", "post", "bài viết", "đăng bài", "viết bài", "thảo luận", "bình luận"],
    destination: { area: "project", tab: "discussion" },
    vi: { title: "Đăng bài và bình luận trong dự án", steps: [
      "Mở dự án → Menu dự án → Thảo luận. Bấm nút viết bài, nhập nội dung và đính kèm ảnh hoặc tệp nếu cần, rồi đăng.",
      "Chạm vào bài viết để đọc nội dung và tham gia bình luận khi có quyền.",
    ] },
    en: { title: "Publish a post and join discussions", steps: [
      "Open a project → project menu → Discussions. Open the post editor, write your post and attach images or files if needed, then publish.",
      "Tap a post to read it and add a comment when you have permission.",
    ] },
  },
  {
    id: "app-overview",
    terms: ["daymate features", "what does daymate do", "what can daymate do", "how to use daymate", "use the app", "getting started", "app features", "daymate là gì", "daymate làm được gì", "tính năng của daymate", "app có tính năng gì", "ứng dụng có tính năng gì", "sử dụng daymate", "dùng daymate", "bắt đầu dùng app"],
    vi: { title: "Bắt đầu với DayMate", steps: [
      "Dùng Lịch để lên kế hoạch, kiểm tra trùng giờ và xem sự kiện đã đồng bộ với Google Calendar. Dùng Việc của tôi để tìm việc được giao.",
      "Trong Dự án, nhóm có thể phân công và duyệt việc, quản lý quyền, xem tiến độ và nguồn lực, thảo luận, chia sẻ tệp và gọi video trong kênh Trao đổi.",
      "Mở Tin nhắn để trò chuyện riêng hoặc mở kênh dự án. Vào Cá nhân → Cài đặt để đổi ngôn ngữ, chỉnh lời nhắc và quản lý kết nối lịch.",
      "Bấm biểu tượng Trợ lý DayMate ở đầu màn hình chính để hỏi cách dùng app, xem lịch hoặc công việc được giao. Chọn phạm vi dự án để tra cứu riêng từng nhóm.",
    ] },
    en: { title: "Get started with DayMate", steps: [
      "Use Calendar to plan your time, check overlaps, and see events synced from Google Calendar. Open My tasks to find work assigned to you.",
      "Inside Projects, your team can assign and review tasks, manage permissions, track progress and resources, start discussions, share files, and join video calls in Chat.",
      "Open Messages for direct chats or project channels. Use Account → Settings to change the language, reminders, and calendar connections.",
      "Open DayMate Assistant from the main screen header to get app help, see your calendar, or check assignments. Choose a project scope to look up an individual team.",
    ] },
  },
];
