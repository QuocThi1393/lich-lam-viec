# Lịch làm việc

Web app (PWA) cho iPhone: xếp lịch làm việc theo tháng, mẫu công việc kèm mức thù lao, nhắc lịch qua Lịch iPhone, báo cáo thu nhập theo tháng, tuần, khoảng ngày và theo từng công việc, xuất ảnh báo cáo.

Chạy hoàn toàn miễn phí: giao diện trên GitHub Pages, dữ liệu trên Firebase (gói Spark miễn phí, không cần thẻ).

## Cấu trúc

| File | Nội dung |
|---|---|
| `index.html`, `style.css` | Khung trang và giao diện (màu chủ đạo xanh lá) |
| `app.js` | Toàn bộ màn hình: Lịch, Công việc, Báo cáo, xuất ảnh, file Lịch iPhone |
| `util.js` | Hàm tính tiền, kiểm tra trùng giờ, tạo file .ics |
| `config.js` | **Cấu hình Firebase** (cần điền) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Cài lên màn hình chính, chạy được khi mất mạng |
| `firestore.rules` | Luật bảo mật: mỗi tài khoản chỉ thấy dữ liệu của mình |

## Dữ liệu

`users/{uid}/jobs` (mẫu công việc) và `users/{uid}/shifts` (các ca: ngày, giờ, thù lao, ghi chú, nhắc lịch, đã nhận tiền).
Vợ chồng dùng chung một tài khoản email để cùng xem.

## Cài trên iPhone

1. Mở link GitHub Pages bằng **Safari**.
2. Bấm nút Chia sẻ › **Thêm vào MH chính**.
3. Mở app từ biểu tượng mới, tạo tài khoản bằng email + mật khẩu.

## Nhắc lịch

Khi lưu ca, bấm **Lưu + Lịch iPhone**: iPhone hiện màn hình thêm sự kiện, chạm **Thêm**. Lịch iPhone sẽ nhắc theo các mốc đã chọn (5:00 sáng ngày đó, trước 4 tiếng, trước 1 tiếng).
Sửa hoặc xoá ca trong app thì cần sửa hoặc xoá sự kiện trong Lịch iPhone bằng tay.
