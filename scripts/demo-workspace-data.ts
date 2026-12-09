export const demoPeople = {
  an: "An Trần",
  binh: "Bình Mai",
  chi: "Chi Võ",
  dung: "Dũng Nguyễn",
} as const;

export type DemoPerson = keyof typeof demoPeople;

export function demoLogin(person: DemoPerson) {
  return { email: `${person}.demo@example.test`, password: "DayMateDemo123!" };
}

type DemoTask = {
  title: string;
  description: string;
  assignee: DemoPerson;
  status: "todo" | "doing" | "done";
  start: number;
  due: number;
  after?: string;
};

type Conversation = {
  name: string;
  messages: ReadonlyArray<readonly [DemoPerson, string]>;
  file?: { name: string; body: string };
};

export type DemoSpace = {
  name: string;
  description: string;
  lead: DemoPerson;
  members: readonly DemoPerson[];
  resources: readonly [number, number, number, number];
  tasks: readonly DemoTask[];
  events: ReadonlyArray<readonly [string, number, boolean, string]>;
  discussion: { title: string; body: string; review: DemoPerson; comment: string };
  channels: readonly Conversation[];
};

export const independentDemo: DemoSpace = {
  name: "Demo · Tạp chí Góc Sân",
  description: "Chuẩn bị số tháng này về những góc đọc sách trong trường. Bài viết và ảnh do câu lạc bộ thực hiện.",
  lead: "an", members: ["chi", "dung"], resources: [32, 17, 700_000, 265_000],
  tasks: [
    { title: "Chốt chủ đề số tháng này", description: "Chọn ba góc đọc sách và người phụ trách mỗi bài.", assignee: "an", status: "done", start: -50, due: -28 },
    { title: "Biên tập bài Phòng đọc tầng ba", description: "Giữ trích dẫn của cô thủ thư. Kiểm tra lại giờ mở cửa trong tờ cuối.", assignee: "chi", status: "doing", start: -4, due: 16 },
    { title: "Chụp ảnh góc đọc cạnh sân", description: "Chụp một ảnh ngang cho bìa và hai ảnh chi tiết. Hẹn mượn sách đạo cụ.", assignee: "dung", status: "todo", start: 5, due: 27 },
    { title: "Dàn trang bản in thử", description: "Kiểm tra khổ A5, lề gáy và ảnh bìa ở bản in đầu tiên.", assignee: "an", status: "todo", start: 32, due: 60, after: "Chụp ảnh góc đọc cạnh sân" },
  ],
  events: [["Duyệt bản in thử", 54, true, "Mang bản A5 và bảng kiểm trích dẫn."], ["Trao đổi với thủ thư", 10, false, "Gặp ở bàn trực tầng một."]],
  discussion: { title: "Quy ước gửi ảnh và trích dẫn", body: "Đặt tên ảnh theo góc chụp. Ghi tác giả và xin phép trước khi dùng chân dung bạn đọc.", review: "chi", comment: "Mình sẽ để phần nguồn ảnh và trích dẫn ở cuối bản thảo." },
  channels: [{ name: "Chung", messages: [["an", "Chốt chủ đề Góc đọc trong trường nhé. Mỗi bài khoảng 350 chữ."], ["chi", "Bản bài tầng ba đã có đoạn mở. Mình đang xác nhận giờ thư viện."], ["dung", "Mai mình chụp sau 15 giờ. Ánh nắng cạnh cửa sổ lúc đó đẹp hơn."], ["an", "Mình gửi bảng kiểm bản in để mọi người dùng chung."]], file: { name: "Bang-kiem-ban-in.txt", body: "Khổ A5\nKiểm tra tên tác giả và nguồn ảnh\nIn thử một bản trước khi gửi in chính thức\n" } }],
};

export const hierarchyDemo: DemoSpace = {
  name: "Demo · Trạm Đổi Sách",
  description: "Ngày hội đổi sách của sinh viên. Ba nhóm phụ trách trải nghiệm đăng ký, dữ liệu kiểm kê và điểm tiếp nhận tại sân trường.",
  lead: "an", members: ["binh", "chi", "dung"], resources: [112, 61, 3_800_000, 1_920_000],
  tasks: [],
  events: [["Họp điều phối các nhóm", 9, false, "Mỗi nhóm mang một vướng mắc cần xử lý. Phòng B204."], ["Chốt danh sách đăng ký đổi sách", 50, true, "Gửi bản tổng hợp cho bàn tiếp nhận."], ["Ngày hội Trạm Đổi Sách", 119, false, "Có mặt tại sảnh A trước giờ mở cửa 30 phút."]],
  discussion: { title: "Quy trình nhận và đổi sách", body: "Mỗi sách đạt yêu cầu nhận một phiếu đổi. Bàn tiếp nhận kiểm tra tình trạng, cập nhật mã sách và chỉ sang khu trưng bày.", review: "dung", comment: "Mình sẽ in sơ đồ đường đi ở khổ A3 và dán cạnh bàn tiếp nhận." },
  channels: [{ name: "Chung", messages: [["an", "Chào cả nhóm! Mình gom lịch họp và hạn đăng ký vào Lịch của dự án tổng."], ["binh", "Nhóm Mobile sẽ gửi bản đăng ký thử để mọi người bấm từ đầu đến cuối."], ["chi", "Hệ thống đã chốt các trường mã sách, tình trạng và nhóm thể loại."], ["dung", "Sảnh A có hai lối vào. Mình bố trí hàng chờ ở lối phía thư viện."], ["an", "Mọi người xem sơ đồ tiếp nhận trước buổi điều phối nhé."]], file: { name: "So-do-tiep-nhan.txt", body: "Sảnh A\nLối vào: phía thư viện\nBàn 1: kiểm tra sách\nBàn 2: cập nhật mã và phát phiếu đổi\nBàn 3: trưng bày theo thể loại\n" } },
  { name: "Điều phối", messages: [["an", "Mỗi nhóm cập nhật một việc đã xong và một việc đang vướng trước buổi họp."], ["dung", "Mình cần chốt danh sách thể loại để in biển chỉ dẫn."], ["chi", "Có 5 nhóm thể loại. Mình gửi danh sách sau khi rà lại mẫu dữ liệu."]] }],
};

export const demoBranches: readonly DemoSpace[] = [
  {
    name: "Trải nghiệm Mobile", description: "Luồng đăng ký đổi sách và tra cứu phiếu của người tham gia.",
    lead: "binh", members: ["dung"], resources: [42, 24, 950_000, 510_000],
    tasks: [
      { title: "Phác thảo luồng đăng ký", description: "Vẽ ba màn chính và lối quay lại khi nhập thiếu.", assignee: "binh", status: "done", start: -48, due: -25 },
      { title: "Chốt bộ thành phần giao diện", description: "Thống nhất màu cho trạng thái phiếu và kiểm tra bộ icon.", assignee: "binh", status: "done", start: -30, due: -8 },
      { title: "Làm màn xác nhận phiếu đổi", description: "Hiển thị mã phiếu, giờ nhận và hướng dẫn khi mất mạng.", assignee: "dung", status: "doing", start: -1, due: 14 },
      { title: "Kiểm thử luồng nhận phiếu", description: "Chạy hai tài khoản thử trên Android và ghi lỗi theo màn hình.", assignee: "dung", status: "todo", start: 15, due: 42, after: "Làm màn xác nhận phiếu đổi" },
      { title: "Chuẩn bị bản Android bàn giao", description: "Đóng gói bản đã qua kiểm thử, đính kèm danh sách các lỗi đã xử lý.", assignee: "binh", status: "todo", start: 43, due: 47, after: "Kiểm thử luồng nhận phiếu" },
      { title: "Soát thông báo khi nhập sai mã", description: "Kiểm tra định dạng và nội dung thông báo trên màn hình nhỏ.", assignee: "binh", status: "todo", start: -32, due: -5 },
    ],
    events: [["Rà soát màn xác nhận", 12, false, "Thử cả trường hợp mã phiếu quá hạn."], ["Bàn giao bản Android thử", 47, true, "Kiểm tra lại tài khoản demo và quyền truy cập."]],
    discussion: { title: "Quyết định về màn xác nhận", body: "Mã phiếu đặt ở đầu màn. Cho phép sao chép mã khi máy quét ở bàn tiếp nhận cần nhập thủ công.", review: "dung", comment: "Mình đã thêm nút sao chép và đang thử thông báo trên Android." },
    channels: [{ name: "Chung", messages: [
      ["binh", "Mình đã chốt thứ tự ở màn xác nhận. Mã phiếu lên đầu để người dùng đọc nhanh."],
      ["dung", "Đã rõ. Mình thêm nút sao chép trước rồi thử trên máy nhỏ."],
      ["binh", "Nhớ kiểm tra cả trạng thái mạng chậm. Mình sẽ duyệt bản thử sau buổi họp."],
      ["an", "Bên bàn nhận sách hỏi có thể nhập mã thủ công được không. Mình sẽ mang một phiếu giấy để kiểm tra cùng nhóm."],
      ["dung", "Được nhé. Mình vừa thử phóng to chữ. Mã phiếu vẫn đủ dòng và nút sao chép vẫn nhìn rõ."],
      ["binh", "Vậy sau khi hoàn tất màn xác nhận, mình chạy kiểm thử cùng An. Mình đã đặt hai việc theo thứ tự trong bảng."],
      ["an", "Ổn rồi 📚 Mình sẽ mở kênh này khi ráp thử ở sảnh để ghi lại các lỗi phát sinh."],
    ] }, { name: "Kiểm thử", messages: [["dung", "Đã thử máy ảo. Mã hợp lệ nhận được đúng phiếu đổi."], ["binh", "Bạn ghi thêm trường hợp mã hết hạn giúp mình nhé."]] }],
  },
  {
    name: "Dữ liệu & Backend", description: "Danh mục sách, phiếu đổi và báo cáo số lượng cho bàn tiếp nhận.",
    lead: "chi", members: ["dung"], resources: [37, 21, 800_000, 320_000],
    tasks: [
      { title: "Chốt mô hình phiếu đổi", description: "Một phiếu có mã riêng và chỉ dùng một lần.", assignee: "chi", status: "done", start: -48, due: -18 },
      { title: "Rà soát danh mục sách nhập thử", description: "Rà soát tên thể loại và loại các mã sách bị trùng.", assignee: "dung", status: "doing", start: 0, due: 20 },
      { title: "Xuất báo cáo kiểm kê", description: "Xuất số lượng vào và ra theo thể loại để giao cho ban tổ chức.", assignee: "chi", status: "todo", start: 22, due: 48, after: "Rà soát danh mục sách nhập thử" },
    ],
    events: [["Bàn giao mẫu dữ liệu kiểm kê", 48, true, "Gửi bản tổng hợp cho ban điều phối."]],
    discussion: { title: "Các trường trong bản kiểm kê", body: "Mã sách, thể loại, tình trạng và giờ tiếp nhận. Báo cáo tổng hợp bỏ thông tin người đổi.", review: "dung", comment: "Mình đã rà lại mã trùng trong bộ dữ liệu nhập thử." },
    channels: [{ name: "Chung", messages: [["chi", "Phiếu đổi chỉ dùng một lần. Mình sẽ thêm trường hợp quét lại vào bộ kiểm thử."], ["dung", "Bộ dữ liệu thử còn hai mã trùng. Mình đang đối chiếu lại tên sách."], ["chi", "Sau khi lọc xong mình sẽ chốt mẫu báo cáo kiểm kê."]] }],
  },
  {
    name: "Vận hành ngày hội", description: "Sơ đồ sảnh, tình nguyện viên và vật tư cho các bàn đổi sách.",
    lead: "dung", members: ["binh"], resources: [33, 16, 2_050_000, 1_090_000],
    tasks: [
      { title: "Khảo sát mặt bằng sảnh A", description: "Đo khu xếp hàng, điểm đặt bàn và vị trí ổ điện.", assignee: "dung", status: "done", start: -72, due: -46 },
      { title: "In bảng chỉ dẫn và tem loại sách", description: "In thử một bộ để kiểm tra cỡ chữ ở khoảng cách hai mét.", assignee: "binh", status: "doing", start: -2, due: 30 },
      { title: "Diễn tập quy trình tiếp nhận", description: "Cho tình nguyện viên thực hành ba tình huống tiếp nhận tại sảnh.", assignee: "dung", status: "todo", start: 34, due: 70, after: "In bảng chỉ dẫn và tem loại sách" },
    ],
    events: [["Chạy thử tại sảnh A", 70, false, "Mang bảng chỉ dẫn, tem, danh sách ca và hai thùng sách mẫu."]],
    discussion: { title: "Sơ đồ bàn và ca trực", body: "Bố trí bàn kiểm tra ngay lối vào. Mỗi ca có hai người kiểm tra sách và một người hướng dẫn hàng chờ.", review: "binh", comment: "Mình sẽ mang bản in thử bảng chỉ dẫn lúc chạy thử tại sảnh." },
    channels: [{ name: "Chung", messages: [["dung", "Bàn 1 kiểm sách, bàn 2 phát phiếu. Để biển lớn ở phía lối thư viện."], ["binh", "In thử A3 trước nhé. Mình mang qua sảnh để nhìn từ xa."], ["dung", "Được, mình đặt lịch chạy thử cùng nhóm hỗ trợ."]] }],
  },
];
