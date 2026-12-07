# Test Report — 03/12/2026

## Automated

| Command | Kết quả |
|---|---|
| `corepack pnpm run typecheck` | Pass |
| `corepack pnpm run lint` | Pass, 0 warning/error |
| `corepack pnpm run test` | Pass, 1 file / 3 tests |
| `corepack pnpm run build` | Pass, 1695 modules transformed |
| `corepack pnpm run package` | Pass, Windows x64 Setup + Portable |

Unit test hiện kiểm tra URL YouTube `watch`, `youtu.be`, `shorts`, từ chối lookalike domain/ID sai và xác nhận privacy-enhanced embed.

## Windows packaged smoke test

Mở trực tiếp `release/win-unpacked/MediaFlow Studio AI.exe` trên Windows 10 x64 và quan sát:

- Cửa sổ khởi động thành công, không hiện logo/tên mặc định của runtime.
- Logo MediaFlow hiển thị tại sidebar và hero.
- Layout 1440×900 không tràn; điều hướng, header và footer hiển thị đúng.
- Chuỗi `Phần mềm được phát triển bởi ĐiềnNT | 0933934123` hiển thị trong ứng dụng.
- Trang AI Dubbing mở được và thể hiện rõ tính năng đang nghiên cứu, không tạo trạng thái Ready giả.
- Theme setting được lưu qua IPC/SQLite.

## Artifact

| Tệp | Kích thước | SHA-256 |
|---|---:|---|
| `MediaFlow-Studio-AI-0.1.0-x64-Setup.exe` | 129,845,908 bytes | `6D028DC1345D2ECDC41F67C872093AB680ACDCB87BF4321C16E6A44D7B4E6471` |
| `MediaFlow-Studio-AI-0.1.0-x64-Portable.exe` | 116,822,610 bytes | `F5FFC4B267B2D669AD3D203CF200A818F5E0FCDE718849B61072B11E19F2EEAA` |

Hai binary hiện chưa code-sign nên Windows có thể hiện cảnh báo nhà phát hành không xác định. macOS chưa được build/test vì cần runner macOS để ký và notarize đúng quy trình.
