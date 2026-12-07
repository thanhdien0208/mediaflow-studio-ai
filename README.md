# MediaFlow Studio AI

Ứng dụng desktop local-first để phát và quản lý video/âm thanh trên máy, đồng thời mở liên kết YouTube bằng trình phát chính thức. Giao diện hỗ trợ sáng/tối/system, thư viện bền vững bằng SQLite, hàng đợi, yêu thích, lịch sử và cài đặt.

> Phần mềm được phát triển bởi ĐiềnNT | 0933934123

## Trạng thái hiện tại

- Có thể mở nhiều file video/audio local, lưu vào thư viện và phát bằng HTML5 media.
- Trang chủ mở danh sách video công khai trên YouTube theo chủ đề “giải trí Việt Nam”. Thanh tìm kiếm mở kết quả YouTube hoặc điều hướng tới video, kênh và playlist khi dán liên kết. Mục **Tìm thư viện** dành cho nội dung đã lưu.
- Trang YouTube chạy trong vùng hiển thị và phiên duyệt riêng. Các mục YouTube đã lưu trong thư viện vẫn có thể mở bằng trình phát nhúng.
- Có thư viện, lọc âm nhạc, yêu thích, lịch sử, hàng đợi, theme và volume mặc định.
- Dữ liệu lưu trong SQLite tại thư mục `userData` của ứng dụng.
- Mục **Thư mục & playlist** tạo, đổi tên, chuyển cấp và xóa thư mục hoặc playlist. Mở playlist để thêm media trong thư viện, nhập tệp local, dán liên kết YouTube, đổi tên hiển thị, gỡ mục và đổi thứ tự.
- Mục **Tải xuống** lưu tệp video/audio từ URL HTTP(S) trực tiếp được phép. Chọn loại tệp và thư mục lưu. Tiến độ, kết quả và hủy tải có trong phiên hiện tại.
- **AI Studio** xử lý trước từ phụ đề SRT/VTT tiếng Anh hoặc tiếng Việt trên Windows x64. Kết quả xuất WAV, SRT tiếng Việt và MP4 nếu chọn nguồn MP4 và có FFmpeg/FFprobe. Sau khi mô hình đã được chuẩn bị, tác vụ chạy local.

## Chuẩn bị AI Dubbing trên Windows x64

Trong thư mục dự án, chạy `./scripts/setup-dubbing.ps1`. Bước này cần Git, Internet để tải gói đã khóa và `uv` (hoặc Python có pip để cài `uv`). Script xác minh mô hình, tạo môi trường Python 3.12 và tự chạy thử EN→VI trước khi báo sẵn sàng. FFmpeg và FFprobe trong PATH chỉ cần khi muốn ghép MP4.

Trong app, chọn **AI Studio → Chọn phụ đề**. Chọn thêm MP4 nếu muốn ghép tiếng Việt vào video, sau đó bấm **Bắt đầu lồng tiếng**. Tác vụ hỗ trợ tối đa 30 phút và 1.000 đoạn. Với đoạn thoại vượt mốc gốc, app ghi cảnh báo và giữ câu nói đầy đủ trong WAV. Xem [kiểm tra upstream](docs/UPSTREAM_AUDIT.md) để biết phiên bản, giấy phép và giới hạn.

Ứng dụng không chặn quảng cáo hoặc trích xuất stream YouTube, không đọc cookie trình duyệt và không dùng API YouTube không chính thức.

## Yêu cầu phát triển

- Node.js 22.12 trở lên
- Corepack (để dùng pnpm 10.24.0)
- Windows 10/11 hoặc macOS phù hợp với Electron 45

## Chạy dự án

```powershell
corepack pnpm install
corepack pnpm run dev
```

## Kiểm tra và đóng gói

```powershell
corepack pnpm run typecheck
corepack pnpm run test
corepack pnpm run build
corepack pnpm run package:dir
```

Bộ cài đầy đủ:

```powershell
corepack pnpm run package
```

Kết quả được ghi vào `release/`. macOS phải được build trên máy/runner macOS; Windows được build trên Windows. **Không thể build bản macOS từ Windows** — đây là giới hạn của Apple/electron-builder.

## Build qua GitHub Actions (tạo bản macOS)

Vì không build được `.dmg` trên Windows, repo có workflow `.github/workflows/build.yml` dùng runner macOS + Windows của GitHub:

- **Build thử:** vào tab *Actions* > *Build desktop apps* > *Run workflow*. Khi xong, tải file ở mục *Artifacts* (`mediaflow-mac`, `mediaflow-win`).
- **Tạo bản phát hành:** đẩy 1 tag `v*`, workflow sẽ build cả hai nền tảng và tự tạo GitHub Release đính kèm `.dmg` (x64 + arm64) và `.exe`:

  ```powershell
  git tag v0.2.5
  git push origin v0.2.5
  ```

### Cài trên macOS (bản chưa ký)

Workflow build **không ký app** (chưa có chứng chỉ Apple Developer), nên lần đầu macOS sẽ cảnh báo "ứng dụng chưa xác thực". Người dùng mở bằng: chuột phải vào app trong Applications > **Open** > xác nhận **Open** một lần. Nếu vẫn bị chặn, chạy:

```bash
xattr -dr com.apple.quarantine "/Applications/MediaFlow Studio AI.app"
```

> Lưu ý: tính năng AI Dubbing hiện mới có bản chuẩn bị môi trường cho Windows x64 (`requirements-win-x64.lock`, `setup-dubbing.ps1`). Trên macOS phần phát/quản lý media và mở YouTube chạy bình thường; phần dubbing cần lock file + script setup riêng cho macOS (chưa có).

## Bảo mật

Renderer chạy với `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`. Preload chỉ lộ API định kiểu; main process xác minh sender và validate dữ liệu IPC bằng Zod. Remote content không được điều hướng cửa sổ ứng dụng và yêu cầu quyền bị từ chối mặc định.

## Cấu trúc

```text
src/main/       Electron main, SQLite, IPC và chính sách cửa sổ
src/preload/    typed context bridge
src/renderer/   React UI, Zustand state và design system
src/shared/     types, parser dùng chung và unit test
public/brand/   tài sản logo dùng trong UI
resources/      icon đóng gói Windows/macOS
docs/           ADR và tiến độ triển khai
```
