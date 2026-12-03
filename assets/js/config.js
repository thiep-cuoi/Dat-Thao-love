/* ==========================================================================
   NỘI DUNG THIỆP CƯỚI
   Muốn đổi chữ, giờ, địa điểm, ảnh hay nhạc thì sửa file này.
   (Lưu file bằng UTF-8 để giữ dấu tiếng Việt.)
   ========================================================================== */
window.WEDDING = {
  groom: 'Tiến Đạt',
  bride: 'Phương Thảo',
  monogram: { groom: 'Đ', bride: 'T' },   // chữ lồng trên con dấu sáp & đĩa nhạc

  defaultSide: 'trai',          // thiệp mở ra khi link không ghi rõ nhà trai / nhà gái
  defaultGuest: 'Quý khách',    // tên hiển thị khi thiệp chưa có tên khách
  defaultPronoun: 'quý khách',  // xưng hô mặc định trong lời cảm ơn

  families: {
    trai: { title: 'Nhà Trai', father: 'Nguyễn Long Biên', mother: 'Nguyễn Thị Hảo' },
    gai:  { title: 'Nhà Gái',  father: 'Hà Tuấn Anh',      mother: 'Phạm Thị Duyên' }
  },

  /* Hai mẫu thiệp: nhà trai và nhà gái (theo thiệp in) */
  sides: {
    trai: {
      label: 'Nhà trai',
      ceremony: 'Lễ Thành Hôn',
      inviteLine: 'Đến dự bữa cơm thân mật chung vui cùng gia đình',
      nameOrder: ['groom', 'bride'],
      joiner: 'hearts',                         // 'hearts' = hai trái tim như thiệp in, hoặc chữ (vd: 'và')
      start: '2026-12-12T11:00:00+07:00',
      end:   '2026-12-12T13:30:00+07:00',       // giờ kết thúc ước tính (dùng cho nút "Lưu vào lịch")
      time: '11:00',
      weekday: 'Thứ Bảy',
      weekdayShort: 'Thứ 7',
      lunar: 'Tức ngày 04 tháng 11 năm Bính Ngọ',
      venue: 'Tư gia nhà trai',
      address: ['Số nhà 486, đường Nguyễn Văn Linh', 'TDP Trưng Vương, phường Việt Trì, tỉnh Phú Thọ'],
      mapQuery: '486 Nguyễn Văn Linh, Việt Trì, Phú Thọ',
      mapLink: '',                              // dán link Google Maps chính xác (nếu có) để chỉ đường đúng nhà
      parentTitles: ['Bố', 'Mẹ'],
      familyOrder: ['trai', 'gai']
    },
    gai: {
      label: 'Nhà gái',
      ceremony: 'Lễ Vu Quy',
      inviteLine: 'Tới dự bữa tiệc chung vui mừng Lễ Vu Quy cùng gia đình chúng tôi',
      nameOrder: ['bride', 'groom'],
      joiner: 'và',
      start: '2026-12-11T11:00:00+07:00',
      end:   '2026-12-11T13:30:00+07:00',
      time: '11:00',
      weekday: 'Thứ Sáu',
      weekdayShort: 'Thứ 6',
      lunar: 'Tức ngày 03 tháng 11 năm Bính Ngọ',
      venue: 'Nhà khách Quân khu 2',
      address: ['3162 Đại lộ Hùng Vương', 'phường Vân Phú, tỉnh Phú Thọ'],
      mapQuery: 'Nhà khách Quân khu 2, Đại lộ Hùng Vương, Việt Trì, Phú Thọ',
      mapLink: '',
      parentTitles: ['Ông', 'Bà'],
      familyOrder: ['gai', 'trai']
    }
  },

  /* Album ảnh (theo đúng thứ tự trình chiếu).
     focus = vùng ảnh được giữ lại khi cắt khung dọc (ngang% dọc%). */
  gallery: [
    { id: '105', orientation: 'portrait',  focus: '50% 40%', alt: 'Chú rể và cô dâu khoác tay nhau, cô dâu cầm bó hoa rum đỏ' },
    { id: '309', orientation: 'portrait',  focus: '50% 50%', alt: 'Cô dâu chú rể nắm tay nhau dưới vòm hoa cẩm tú cầu' },
    { id: '448', orientation: 'portrait',  focus: '50% 40%', alt: 'Cô dâu chú rể nhìn nhau dưới tấm voan' },
    { id: '737', orientation: 'portrait',  focus: '50% 60%', alt: 'Cô dâu chú rể nắm tay trước bức tường hoa trắng' },
    { id: '722', orientation: 'landscape', focus: '65% 50%', alt: 'Chú rể hôn lên trán cô dâu bên lan can đá' },
    { id: '792', orientation: 'portrait',  focus: '50% 70%', alt: 'Cô dâu chú rể đứng dưới giàn hoa trắng' },
    { id: '120', orientation: 'portrait',  focus: '50% 40%', alt: 'Cô dâu chú rể tựa mũi vào nhau, cô dâu cầm hoa rum đỏ' }
  ],

  music: {
    src: 'assets/audio/50-nam-ve-sau.mp3',
    title: '50 Năm Về Sau',
    volume: 0.85,   // âm lượng tối đa (0 → 1)
    fadeIn: 6,      // số giây để nhạc to dần sau khi mở thiệp
    startAt: 0      // phát từ giây thứ… của bài
  },

  /* Sổ lời chúc: khách gửi lời chúc ngay trong thiệp, lưu vào Google Sheets của bạn.
     Cách lấy endpoint: xem HUONG-DAN.md, mục 7.
     Khi endpoint còn trống, lời chúc chỉ lưu trên máy người gửi (chế độ thử). */
  wishes: {
    enabled: true,
    endpoint: 'https://script.google.com/macros/s/AKfycbz8M5UsJVW4ehQAOXnUsUtPyag3no4H2z3Ny5bVBINQIeL7kd6bdb8CKEJO-AheSe07/exec',   // link Web App của Apps Script, dạng https://script.google.com/macros/s/…/exec
    sheetUrl: 'https://docs.google.com/spreadsheets/d/1-PygbFt3lx7jpn9CQ1LLgbHnVQCh9cFTGuWQdST4A8I/edit?gid=1160326493#gid=1160326493',   // (không bắt buộc) link Google Sheet, để mở nhanh từ trang quản lý
    pageSize: 6,    // số lời chúc hiện trước khi bấm "Xem thêm"
    // gợi ý bấm nhanh: [chữ trên nút, câu được điền vào ô lời chúc]
    suggestions: [
      ['Trăm năm hạnh phúc', 'Chúc hai bạn trăm năm hạnh phúc, mãi yêu thương nhau như ngày đầu!'],
      ['Bách niên giai lão', 'Chúc cô dâu chú rể bách niên giai lão, đầu bạc răng long.'],
      ['Sớm có tin vui', 'Chúc hai bạn sớm có tin vui, gia đình nhỏ luôn đầy ắp tiếng cười.'],
      ['Chúc mừng hạnh phúc', 'Chúc mừng hạnh phúc Tiến Đạt & Phương Thảo! 💐']
    ]
  }
};
