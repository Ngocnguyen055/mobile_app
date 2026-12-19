export const demoPeople = {
  an: "Nguyễn Minh Anh",
  binh: "Khánh Linh",
  chi: "Lê Tuấn Kiệt",
  dung: "Hoàng Phúc",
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
  name: "Tạp chí Góc Sân",
  description: "Chuẩn bị số tháng này về những góc đọc sách trong trường. Bài viết và ảnh do câu lạc bộ thực hiện.",
  lead: "an", members: ["chi", "dung"], resources: [32, 17, 700_000, 265_000],
  tasks: [
    { title: "Chốt chủ đề số tháng này", description: "Chọn ba góc đọc sách và người phụ trách mỗi bài.", assignee: "an", status: "done", start: -50, due: -28 },
    { title: "Biên tập bài Phòng đọc tầng ba", description: "Giữ trích dẫn của cô thủ thư. Thư viện vừa đổi giờ mở cửa thứ Bảy.", assignee: "chi", status: "doing", start: -4, due: 16 },
    { title: "Chụp ảnh góc đọc cạnh sân", description: "Chụp một ảnh ngang cho bìa và hai ảnh chi tiết. Nhớ tránh chụp rõ mặt các bạn đang đọc.", assignee: "dung", status: "todo", start: 5, due: 27 },
    { title: "Dàn trang bản in thử", description: "Kiểm tra khổ A5, lề gáy và ảnh bìa ở bản in đầu tiên.", assignee: "an", status: "todo", start: 32, due: 60, after: "Chụp ảnh góc đọc cạnh sân" },
  ],
  events: [["Duyệt bản in thử", 54, true, "Mang bản A5 và bảng kiểm trích dẫn."], ["Trao đổi với thủ thư", 10, false, "Gặp ở bàn trực tầng một."]],
  discussion: {
    title: "Ảnh bìa chụp lại được không Phúc?",
    body: "Tấm cạnh cửa sổ đẹp nhưng đặt tên tạp chí lên thì che mất mặt bạn ngồi đọc. Còn tấm nào chừa trống góc trên bên trái không?",
    review: "dung", comment: "Có một tấm chụp rộng hơn, để mình tìm trong thẻ nhớ. Đừng cắt vội nhé.",
  },
  channels: [{ name: "Chung", messages: [
    ["an", "Bên in nhận file đến 4 giờ chiều thứ Hai. Mình cần bản dàn trang trước giờ ăn trưa nhé."],
    ["chi", "Bài phòng đọc còn thiếu giờ mở cửa thứ Bảy. Trên web với tờ dán ở cửa ghi khác nhau."],
    ["dung", "Tớ đang ở thư viện đây, để hỏi cô trực luôn."],
    ["dung", "8 giờ nhé. Cô bảo tuần thi mới mở từ 7 giờ."],
    ["an", "May mà hỏi lại. Kiệt sửa giúp mình cả chú thích dưới ảnh với."],
  ], file: { name: "Ghi-chu-ban-in.txt", body: "Trang 2: sửa giờ thứ Bảy thành 8 giờ.\nBìa: chờ ảnh gốc từ Phúc.\n" } }],
};

export const hierarchyDemo: DemoSpace = {
  name: "Trạm Đổi Sách",
  description: "Ngày hội đổi sách của sinh viên. Ba nhóm phụ trách trải nghiệm đăng ký, dữ liệu kiểm kê và điểm tiếp nhận tại sân trường.",
  lead: "an", members: ["binh", "chi", "dung"], resources: [112, 61, 3_800_000, 1_920_000],
  tasks: [],
  events: [["Thử máy quét ở B204", 3, false, "Phòng B204. Phúc mang máy quét với mấy phiếu in thử qua nhé."], ["Chốt danh sách đăng ký đổi sách", 50, true, "Gửi bản tổng hợp cho bàn tiếp nhận."], ["Ngày hội Trạm Đổi Sách", 119, false, "Có mặt tại sảnh A trước giờ mở cửa 30 phút."]],
  discussion: {
    title: "Sách trùng tên thì nhận mấy cuốn?",
    body: "Sáng nay có ba bạn cùng đăng ký mang Giải tích 1. Nếu đều là bản mới và còn sạch thì mình nhận cả ba nhé? Khóa dưới đang hỏi cuốn này khá nhiều.",
    review: "chi", comment: "Nhận cả ba được đấy. Mỗi cuốn dán một mã riêng để cuối buổi mình còn đếm được số sách dư.",
  },
  channels: [
    { name: "Chung", messages: [
      ["an", "Đổi chỗ tập trung sang cửa thư viện nhé, sảnh chính có lịch thi."],
      ["dung", "Thế có cần bê cả hai bàn sang không? Bên đó hơi hẹp."],
      ["an", "Một bàn thôi Phúc ạ. Bàn phát phiếu để sát cầu thang như cũ."],
      ["binh", "Ủa vậy cái biển chỉ sang phải mình in hôm qua ngược rồi 😅"],
      ["dung", "Khoan in lại, lật mặt sau dán mũi tên là được."],
      ["an", "Mình đánh dấu lại vị trí từng bàn đây."],
    ], file: { name: "So-do-sanh-A.txt", body: "Cửa thư viện: nhận sách.\nCạnh cầu thang: phát phiếu.\nKhu đổi sách ở cuối sảnh.\n" } },
    { name: "Điều phối", messages: [
      ["an", "Ca 8 giờ còn thiếu một người đứng bàn nhận sách."],
      ["chi", "Mình đứng tới 9 rưỡi được, sau đấy có tiết."],
      ["dung", "Vừa kịp, 9h15 mình tan. Để mình ra thay Kiệt."],
    ] },
  ],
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
    discussion: {
      title: "Nếu máy quét không đọc được mã?",
      body: "Lúc thử ở sảnh, màn hình của Phúc bị lóa nên quét ba lần mới được. Linh tính để số phiếu ngay dưới mã QR. Bàn nhận sách nhập tay sáu số đó có tiện hơn không?",
      review: "dung", comment: "Tiện đấy. Cho số to lên chút nhé, đứng bên kia bàn mình đọc luôn, khỏi cầm máy của bạn ấy.",
    },
    channels: [
      { name: "Chung", messages: [
        ["binh", "Chiều nay thử lại ngoài sảnh A nhé. Phúc mang giúp mình cái máy quét hôm qua với."],
        ["dung", "Máy quét vẫn để chỗ cô thủ thư à?"],
        ["an", "Ừ, ngăn kéo bên trái. Cô dặn lấy xong ghi tên vào sổ."],
        ["dung", "Lấy được rồi. Lúc nãy mình thử trong nhà thì quét phát ăn ngay."],
        ["binh", "Ra chỗ nắng mới khó đấy. Thử giảm độ sáng màn hình xem sao."],
        ["dung", "Đúng rồi Linh ơi, để sáng một nửa là nó không đọc được nữa."],
        ["an", "Vậy giữ cả dãy số dưới mã nhé. Mình qua sảnh sau tiết 3."],
      ] },
      { name: "Kiểm thử", messages: [
        ["dung", "Phiếu 008213 quét lần hai vẫn rung, mình tưởng nhận sách hai lần rồi."],
        ["binh", "Để mình đổi tiếng báo. Kiệt vừa xem lại, trong danh sách vẫn chỉ có một lượt thôi."],
      ] },
    ],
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
    discussion: {
      title: "Hai cuốn cùng mã 0247",
      body: "Trong bảng nhập sáng nay, cả Đại số và Vật lý đều mang mã 0247. Phúc còn giữ ảnh chụp chồng sách lúc vừa dán tem không?",
      review: "dung", comment: "Có đây. Cuốn Vật lý là 0274, mình gõ đảo hai số cuối. Sửa xong rồi nhé.",
    },
    channels: [{ name: "Chung", messages: [
      ["chi", "Bảng cuối buổi tách riêng số sách nhận và số sách đã đổi nhé."],
      ["dung", "Thế 12 cuốn bên CLB tặng tính vào đâu? Mấy cuốn đó không phát phiếu."],
      ["chi", "À còn chỗ đó nữa. Để mình thêm cột Sách tặng, không thì lệch mất 12 phiếu."],
    ] }],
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
    discussion: {
      title: "Đổi ca trực sáng thứ Bảy",
      body: "Mình vừa có lịch học bù đến 9 giờ. Có ai đổi ca đầu cho mình được không? Mình nhận luôn ca dọn sảnh cuối buổi.",
      review: "binh", comment: "Để Linh ra sớm mở bàn với Kiệt. Phúc nhớ gửi mình số cô giữ chìa khóa nhé.",
    },
    channels: [{ name: "Chung", messages: [
      ["dung", "Ổ điện ở cột ngay bên cầu thang, cách bàn phát phiếu gần 4 mét."],
      ["binh", "Dây mình mượn dài có 3 mét thôi."],
      ["dung", "Vậy để mình mang cuộn 5 mét ở phòng trọ. Linh cầm thêm băng dính dán dây xuống sàn nhé."],
    ] }],
  },
];
