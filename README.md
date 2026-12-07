# Năng lực số – Phường Ô Chợ Dừa

Ứng dụng web (PWA) để cán bộ, công chức, viên chức, người lao động phường Ô Chợ Dừa tự học, tự ôn tập, nâng cao kỹ năng số. Cấu trúc nội dung theo Khung năng lực số của Hà Nội: 8 nhóm năng lực, 20 chuyên đề (Bộ học liệu số 2.0, QĐ 2597/QĐ-SKHCN), câu hỏi chia Mức 1 đến Mức 4.

**Tính năng**
- Học liệu lấy từ Google Drive: bài đọc Google Docs, video, giáo trình PDF, bài trình chiếu, lối tắt tới tệp của Sở, liên kết YouTube.
- Ôn luyện theo nhóm và theo mức, xem đáp án và giải thích ngay. Có ôn ngẫu nhiên và ôn lại câu đã làm sai.
- Thi thử có tính giờ: đề chuẩn 40 câu (15 Mức 1, 25 Mức 2) trong 30 phút, đạt khi được từ 60% ở mỗi phần, có thể làm thêm Phần Mức 3 tự chọn; đề nâng cao Mức 3, Mức 4. Trong khi thi có thể đánh dấu câu để xem lại. Kết quả chia theo từng nhóm năng lực, kèm gợi ý nhóm nên ôn thêm.
- Phạm vi hiện tại: cán bộ, công chức, viên chức, người lao động. Lộ trình cho lãnh đạo chủ chốt sẽ bổ sung sau khi được phê duyệt.
- Thống kê người sử dụng qua Google Apps Script: số người tham gia, truy cập theo ngày, theo đơn vị, theo đối tượng, lượt ôn và thi, điểm trung bình, tỷ lệ đạt.
- Cài được lên điện thoại và máy tính; dùng ngoại tuyến những nội dung đã mở.

> Đây là công cụ ôn tập. Ngưỡng đạt trong `js/config.js` cần đối chiếu QĐ 3775/QĐ-UBND trước khi dùng làm căn cứ chính thức.

## Chạy thử trên máy

Không cần Node hay cài đặt thư viện:

```bash
python -m http.server 8080
# mở http://localhost:8080
```

Giao diện dùng Tailwind CSS. `css/app.css` là file sinh ra từ `css/input.css` và đã có sẵn. Khi sửa class trong `index.html` hoặc `js/`, chạy lại:

```powershell
powershell -File tools/tailwind.ps1          # lần đầu tự tải Tailwind CLI vào tools/bin/
powershell -File tools/tailwind.ps1 -Watch   # tự build lại khi sửa
```

Khi `API_URL` trong `js/config.js` còn trống, ứng dụng chạy **chế độ demo** với dữ liệu mẫu `data/demo.json`.

## Triển khai

### 1. Google Sheet và Apps Script (máy chủ dữ liệu)

1. Tạo một Google Sheet mới, ví dụ "Năng lực số – Dữ liệu".
2. Chọn **Tiện ích mở rộng > Apps Script**. Dán nội dung `apps-script/Code.gs` vào `Code.gs`. Trong **Cài đặt dự án**, bật "Hiển thị tệp kê khai appsscript.json" rồi dán nội dung `apps-script/appsscript.json`.
3. Chọn hàm `caiDatBanDau` rồi bấm **Chạy**, cấp quyền khi được hỏi. Hàm này tạo các tab `CauHoi`, `HocLieu`, `NguoiDung`, `NhatKy`.
4. Chạy `taoThuMucMau` để tạo sẵn cây thư mục 8 nhóm, 20 chuyên đề trên Drive. Nếu đã có thư mục riêng, vào **Cài đặt dự án > Thuộc tính tập lệnh** và thêm `ROOT_FOLDER_ID` = ID thư mục.
5. (Tùy chọn) Thêm thuộc tính `ADMIN_KEY`, là một chuỗi bí mật dùng để xóa cache qua `?action=clearcache&key=...`.
6. **Triển khai > Tùy chọn triển khai mới > Ứng dụng web**: *Thực thi với tư cách*: Tôi; *Người có quyền truy cập*: Bất kỳ ai. Sao chép URL kết thúc bằng `/exec`.

Khi sửa `Code.gs`, vào **Triển khai > Quản lý triển khai > Chỉnh sửa > Phiên bản mới** để giữ nguyên URL.

### 2. Học liệu trên Google Drive

```
Năng lực số – Học liệu/                       (ROOT_FOLDER_ID)
├── 1. Nhận thức số và tư duy chuyển đổi số/  -> nhóm "1"
│   ├── 1.1 Nhận thức về chuyển đổi số.../    -> chuyên đề "1.1"
│   │   ├── 01 Bài giảng (Google Docs)        -> hiển thị trực tiếp trong ứng dụng
│   │   ├── 02 Video bài giảng.mp4            -> trình phát của Drive
│   │   └── 03 Giáo trình.pdf / Slide.pptx    -> trình xem của Drive
│   └── (tệp đặt ngay trong thư mục nhóm = học liệu chung của nhóm)
└── 2. Khai thác dữ liệu và thông tin/ ...
```

- Số ở đầu tên thư mục là mã nhóm hoặc mã chuyên đề, dùng để sắp xếp và để khớp với câu hỏi.
- Tệp và thư mục có tên bắt đầu bằng `_` sẽ bị ẩn, dùng cho bản nháp.
- **Mô tả** của tệp hoặc thư mục trên Drive được dùng làm dòng tóm tắt.
- Video, PDF và slide hiển thị qua trình xem của Drive, nên phải chia sẻ **"Bất kỳ ai có đường liên kết đều có thể xem"**. Google Docs không cần chia sẻ vì Apps Script đọc thay.
- Có thể tạo **lối tắt** (shortcut) tới học liệu của Sở thay vì sao chép tệp.
- Để thêm học liệu chỉ có đường liên kết (Drive, Docs, YouTube), nhập vào tab `HocLieu` với các cột `nhom | chuyen_de | tieu_de | loai | lien_ket | mo_ta`. Cột `loai` nhận các giá trị video, giáo trình, slide.

### 3. Ngân hàng câu hỏi (tab `CauHoi`)

| ma_cau | nhom | chuyen_de | muc | cau_hoi | A | B | C | D | dap_an | giai_thich | can_cu |
|---|---|---|---|---|---|---|---|---|---|---|---|
| D101 | 1 | 1.1 | 1 | Số hóa là gì? | … | … | … | … | A | … | QĐ … |

- `nhom` hoặc `chuyen_de` phải khớp mã thư mục, ví dụ `5` hoặc `5.3`. `muc` nhận giá trị 1–4. `dap_an` nhận A/B/C/D.
- Câu thiếu nội dung hoặc đáp án không hợp lệ sẽ bị bỏ qua.
- `ma_cau` nên cố định để danh sách "câu đã sai" của người dùng không bị lệch.
- Dữ liệu mẫu (42 câu): nhập `apps-script/cau-hoi-mau.csv` bằng **Tệp > Nhập > Tải lên > Thay thế trang tính hiện tại**, khi đang mở tab `CauHoi`.

Dữ liệu được cache khoảng 10 phút. Chạy hàm `xoaCache` để thấy thay đổi ngay.

### 4. Trang web

1. Dán URL `/exec` vào `API_URL` trong `js/config.js`. Chỉnh `UNITS` (danh sách đơn vị), `GROUPS` và `EXAMS` nếu cần.
2. Tăng `VERSION` trong `sw.js`.
3. Tải toàn bộ thư mục (trừ `apps-script/`, `tools/`, `mockup/`) lên một dịch vụ có HTTPS: GitHub Pages, Netlify, Cloudflare Pages, Firebase Hosting… PWA bắt buộc HTTPS.

Mỗi lần sửa tệp giao diện (`index.html`, `css/`, `js/`, `data/`), cần build lại CSS nếu có sửa class, và tăng `VERSION` trong `sw.js` để máy đã cài nhận bản mới.

## Thống kê và quyền riêng tư

- Ứng dụng gửi về Sheet: mã thiết bị ngẫu nhiên, đơn vị, đối tượng, lượt truy cập (tối đa 1 lần/ngày), học liệu đã mở, điểm các lượt ôn và thi.
- **Không gửi** họ tên (chỉ lưu trên máy để chào hỏi) và không gửi chi tiết câu trả lời.
- Trang Thống kê chỉ hiển thị số liệu tổng hợp. Mỗi thiết bị được tính là một người; một người dùng nhiều máy sẽ được đếm nhiều lần.
- Với đơn vị ít người, số liệu theo đơn vị vẫn có thể suy ra cá nhân. Hạn chế quyền xem Sheet.
- Endpoint ghi thống kê là công khai. Số liệu dùng để tham khảo, không dùng làm căn cứ đánh giá cá nhân.

## Công cụ

- `python tools/gen_icons.py`: tạo lại biểu tượng trong `icons/` (cần Pillow).
- `python tools/demo_to_csv.py`: xuất câu hỏi mẫu từ `data/demo.json` ra `apps-script/cau-hoi-mau.csv`.
