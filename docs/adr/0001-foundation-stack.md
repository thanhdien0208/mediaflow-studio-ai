# ADR-0001: Foundation stack và ranh giới provider

- Trạng thái: Accepted
- Ngày: 03/12/2026

## Quyết định

Khóa Electron 45.6.0, React 19.3.1, Vite 7.3.8, TypeScript 5.9.3 và Electron Builder 26.18.0. Dùng `node:sqlite` có trong Node runtime của Electron 45 để tránh native ABI của `better-sqlite3` trong giai đoạn nền tảng. Renderer dùng React + Zustand; mọi file/dialog/database nằm ở main process và được gọi qua preload bridge tối thiểu. Vite/TypeScript được giữ ở cặp phiên bản mà plugin React và bộ lint hỗ trợ chính thức, thay vì chọn major mới nhưng peer dependency chưa tương thích.

YouTube chỉ dùng URL parser có allowlist và IFrame privacy-enhanced chính thức. Ứng dụng không trích stream, chặn quảng cáo, lấy cookie hoặc gắn renderer đặc quyền vào remote content. Media local dùng HTML5 media ở giai đoạn này; codec ngoài Chromium được báo là giới hạn thay vì âm thầm tải binary chưa review license.

## Lý do

- Electron 45 là stable hiện hành theo release index tại thời điểm quyết định, dùng Node 24 runtime.
- Vite yêu cầu Node 20.19+ hoặc 22.12+; toolchain dự án đặt mức tối thiểu 22.12.
- `node:sqlite` giảm rủi ro rebuild native dependency giữa Node dev và Electron.
- Ranh giới provider giữ đúng capability matrix và chính sách nguồn trong đặc tả.

## Hệ quả

`node:sqlite` gắn bản build với runtime Electron đã khóa. Khi nâng major Electron phải chạy migration/integrity và regression test. Các chức năng tìm kiếm YouTube cần API key hợp lệ hoặc mở website bên ngoài; không có fallback private API.
