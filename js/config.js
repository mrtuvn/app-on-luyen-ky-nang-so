// Cấu hình ứng dụng.
// LƯU Ý: file này được service worker lưu đệm. Sau khi sửa, tăng VERSION trong sw.js
// để các máy đã cài ứng dụng nhận cấu hình mới.
export const CONFIG = {
  // URL Web App của Google Apps Script (dạng https://script.google.com/macros/s/.../exec).
  // Để trống => chế độ demo, dùng dữ liệu mẫu trong data/demo.json và chỉ thống kê trên máy.
  API_URL: 'https://script.google.com/macros/s/AKfycbyorIdktWL_rqnf4X8DphCuQTGsEO6vHW4PSeEOy9G3ViK9aFNoTMERRNeH15sBEafc/exec',

  APP_NAME: 'Năng lực số',
  ORG_NAME: 'Phường Ô Chợ Dừa',

  // Ghi chú lộ trình hiển thị ở trang chủ.
  TRACK_NOTE:
    'Lộ trình chuẩn cho cán bộ, công chức, viên chức, người lao động: chuẩn tối thiểu Mức 2 (QĐ 3775/QĐ-UBND). ' +
    'Học bắt buộc Mức 1, Mức 2; vị trí tham mưu, tổng hợp, CNTT, chuyển đổi số học thêm Mức 3.',

  // Số câu mỗi lượt ôn luyện.
  PRACTICE_SIZE: 10,

  // Đề thi thử. Mỗi phần bốc ngẫu nhiên `count` câu có mức thuộc `levels`, rải đều các nhóm năng lực.
  // passRule 'each': đạt khi MỌI phần bắt buộc đạt từ passPct trở lên; 'total': tính trên tổng điểm.
  // optionalParts: phần tự chọn (người dùng tick khi bắt đầu), cộng thêm `minutes`, không tính vào điều kiện đạt.
  // Ngưỡng đề chuẩn theo QĐ 3775/QĐ-UBND (đạt từ 60% ở Phần Mức 1 và Phần Mức 2) — đối chiếu văn bản trước khi dùng chính thức.
  // Khi mở rộng cho lãnh đạo chủ chốt: thêm bộ đề riêng tại đây và cột đối tượng cho câu hỏi.
  EXAMS: [
    {
      id: 'chuan',
      title: 'Đề chuẩn',
      desc: 'Phần Mức 1: 15 câu · Phần Mức 2: 25 câu. Tổng 40 câu, 30 phút.',
      minutes: 30,
      passPct: 60,
      passRule: 'each',
      parts: [
        { label: 'Phần Mức 1', levels: [1], count: 15 },
        { label: 'Phần Mức 2', levels: [2], count: 25 },
      ],
      optionalParts: [
        { label: 'Phần Mức 3', levels: [3], count: 10, minutes: 10, note: 'dành cho vị trí tham mưu, tổng hợp, CNTT, chuyển đổi số' },
      ],
    },
    {
      id: 'muc3',
      title: 'Đề nâng cao Mức 3',
      desc: '20 câu Mức 3',
      minutes: 20,
      passPct: 60,
      passRule: 'total',
      parts: [{ label: 'Mức 3', levels: [3], count: 20 }],
    },
    {
      id: 'muc4',
      title: 'Đề nâng cao Mức 4',
      desc: '20 câu Mức 4',
      minutes: 20,
      passPct: 60,
      passRule: 'total',
      parts: [{ label: 'Mức 4', levels: [4], count: 20 }],
    },
  ],

  GROUPS: ['Cán bộ, công chức', 'Viên chức', 'Người lao động'],

  UNITS: [
    'Đảng ủy phường',
    'Thường trực HĐND phường',
    'Văn phòng HĐND và UBND phường',
    'Ủy ban MTTQ Việt Nam phường và các đoàn thể',
    'Phòng Kinh tế',
    'Phòng Văn hóa – Xã hội',
    'Phòng Nội vụ - Tư pháp',
    'Phòng Hạ tầng - Đô thị và Môi trường',
    'Trung tâm Văn hóa - Thông tin và Thể thao',
    'Ban Quản lý Dự án Đầu tư - Hạ tầng',
    'Trung tâm Phục vụ hành chính công',
    'Trạm Y tế phường',
    'Trường học trên địa bàn',
    'Đơn vị sự nghiệp khác',
    'Tổ dân phố',
    'Đơn vị khác',
  ],
};
