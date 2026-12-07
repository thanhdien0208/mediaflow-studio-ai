# Implementation Status

Cập nhật: 03/12/2026

### Bản 0.2.0

AI Studio có luồng xử lý trước từ SRT/VTT tiếng Anh hoặc tiếng Việt trên Windows x64. Tận dụng VideoDubber v0.28.1, Argos EN→VI và VieNeu CPU. Có nghe thử, xuất WAV/SRT và tùy chọn ghép MP4. Đã tạo WAV/SRT thật từ fixture EN→VI khi worker chặn kết nối mạng, và xác minh đầu ra MP4 ghép thử với FFprobe. Runtime cài riêng. Xem [kiểm tra upstream](UPSTREAM_AUDIT.md).

### Bản 0.1.5

Năm mục trong Cài đặt có nội dung riêng và đánh dấu mục đang chọn. Mục Phát media áp dụng âm lượng mặc định cho tệp local và dùng tùy chọn lưu lịch sử để quyết định có ghi lượt phát mới. Đã kiểm tra điều hướng và nút mở trình tải trên Windows.

### Bản 0.1.4

- Thư mục nhiều cấp và playlist lưu trong SQLite. Có tạo, sửa tên, chuyển cấp và xóa. Xóa thư mục chuyển nội dung lên cấp cha. Mục playlist nhận media từ thư viện hoặc liên kết YouTube, hỗ trợ đổi tên hiển thị, gỡ và đổi thứ tự bằng nút lên/xuống.
- Trình tải HTTP(S) nhận URL tệp video/audio được phép. Có chọn thư mục, kiểm tra MIME và địa chỉ đích, hiển thị tiến độ, hủy và mở vị trí tệp. Tệp tải lại được lưu với tên riêng.
- Đã chạy 9 bài kiểm thử, thử tải MP4 và MP3 công khai, thử tải lại cùng tên, kiểm tra tạo playlist, thêm hai video và đổi thứ tự qua giao diện Windows.
- Tác vụ tải hiện chỉ hiển thị trong phiên. Các phần còn lại của đặc tả gồm tải tiếp sau gián đoạn, FFmpeg/chuyển định dạng, và công cụ nhập/xuất playlist nâng cao.

### Bản 0.1.3

Nút thu gọn và mở rộng nằm cạnh tiêu đề trang trên thanh trên cùng. Khi sidebar thu gọn, logo 48 px được căn giữa. Đã kiểm tra hai trạng thái trên Windows với trang YouTube đang mở.

### Bản 0.1.2

Nút cạnh logo thu gọn sidebar từ 238 xuống 72 px và mở rộng trở lại. Các biểu tượng điều hướng vẫn hoạt động ở chế độ thu gọn. Ứng dụng lưu lựa chọn tại máy. Đã kiểm tra trên Windows rằng vùng YouTube đổi kích thước ngay và giữ trang đang mở, đồng thời xác nhận lựa chọn được khôi phục sau khi mở lại ứng dụng.

### Bản 0.1.1

Trang chủ mở danh sách kết quả YouTube thật theo chủ đề “giải trí Việt Nam”. Trong phiên mới, trang Home của YouTube có thể yêu cầu tìm kiếm trước khi hiện đề xuất. Thanh tìm kiếm MediaFlow nhận từ khóa và liên kết video, kênh hoặc playlist. Các mục trong thư viện tiếp tục dùng trình phát đã có.

Đã kiểm tra trên Windows với YouTube trực tuyến: mở app thấy danh sách video, tìm từ khóa hiện kết quả mới, dán liên kết `youtu.be` mở đúng trang xem và chuyển sang thư viện đóng vùng YouTube. Lint, typecheck, production build và 6 kiểm thử tự động đạt.

## Tổng quan

| Phase | Trạng thái | Evidence | Ghi chú |
|---|---|---|---|
| 0 — Feasibility | Đang thực hiện | ADR-0001, version pin, policy UX | Chưa benchmark AI/codec trên macOS |
| 1 — Foundation | Hoàn thành nền tảng | Electron main/preload/renderer, typed API, SQLite migration, theme; production build đạt | i18n mới có type, UI hiện ưu tiên vi-VN |
| 2 — Player | Có luồng cơ bản | local HTML5 player, official YouTube embed, queue | Mini/PiP và track selector chưa làm |
| 3 — Library | Đã có thư mục và playlist | SQLite, thư mục đa cấp, CRUD, yêu thích, lịch sử, đổi thứ tự | Còn quy trình nhập/xuất và kiểm thử thư viện lớn |
| 4 — Downloads | Tải HTTP(S) trực tiếp | MP4/MP3, tiến độ, hủy, tránh ghi đè | Còn tải tiếp, phục hồi và chuyển định dạng |
| 5–6 — AI | Hoãn theo yêu cầu | Feature flag bằng UX “Sắp có” | Không có mock AI hoặc trạng thái Ready giả |
| 7 — Pro UX | Một phần | responsive 1024px, reduced motion, settings | Backup, hotkeys, EQ chưa làm |
| 8 — Release | Windows dev artifact đạt | NSIS + portable x64, icon riêng, smoke test `win-unpacked` | Chưa code-sign/notarize, chưa smoke test macOS |

## Hoàn thành có thể kiểm chứng

- Logo riêng MediaFlow (play + sóng âm cyan/indigo) xuất hiện ở splash, sidebar, hero, About và icon cửa sổ/bộ cài.
- Không còn dùng icon/màn hình/chuỗi thương hiệu mặc định của runtime desktop.
- Bản quyền `Phần mềm được phát triển bởi ĐiềnNT | 0933934123` có trong metadata bộ cài, sidebar, footer và trang Cài đặt.
- IPC không cho renderer gọi channel tùy ý; URL bên ngoài chỉ mở qua `http/https`.
- Parser YouTube từ chối tên miền giả và dùng privacy-enhanced embed.
- Xóa item chỉ xóa metadata khỏi thư viện, không xóa file gốc.
- `typecheck`, `lint`, `build` đạt; Vitest 3/3 đạt.
- Smoke test UI bản packaged đạt: cửa sổ mở, logo/layout/copyright hiển thị, điều hướng AI Dubbing đúng trạng thái trì hoãn.

## Blocker trước V1 thương mại

- Cần kiểm thử codec/seek/fullscreen trên fixture sở hữu hợp pháp ở Windows và macOS.
- Cần hoàn thiện backup/restore, quy trình tải tiếp sau gián đoạn và chuyển định dạng.
- Cần POC riêng cho ASR/MT/VieNeu-TTS, xác minh model/voice license và benchmark trước khi bật AI Dubbing.
- Cần code signing Windows và signing/notarization macOS.
