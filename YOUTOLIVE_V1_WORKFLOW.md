# YOUTOLIVE — V1.0
## Workflow & đặc tả phát triển sản phẩm desktop Windows/macOS

**Phiên bản:** 1.0 | **Ngày:** 03/12/2026 | **Ngôn ngữ UI:** vi-VN, en-US | **Kiến trúc:** Local-first, modular monolith + VideoDubber sidecar + Progressive Dubbing

> Tài liệu triển khai dành cho lập trình viên và AI coding agent trong VS Code. Đây là đặc tả mục tiêu, không phải tuyên bố rằng ứng dụng hoặc các engine đã được xây dựng, kiểm thử hay cấp phép.

## 0. Quyết định kiến trúc và nhận diện thương hiệu

- Tên sản phẩm: **Youtolive**; tên phân phối: Youtolive Desktop; slogan: **Watch. Listen. Live.**; package ID đề xuất `com.youtolive.desktop`; repository `youtolive-desktop`.
- Giữ nguyên Electron + React + TypeScript + SQLite, thiết kế Cyan/Indigo/Slate, toàn bộ module multimedia và thư viện từ đặc tả gốc.
- Thay AI engine tự viết từ đầu bằng phương án B: tái sử dụng backend của [VideoDubber](https://github.com/codertapsu/multilingual-dubbed-video), không fork frontend Angular hoặc desktop shell Tauri. Youtolive sở hữu adapter, playback scheduler, cache, model/resource manager và UI riêng.
- Tạo icon Play + waveform độc lập, SVG/ICO/ICNS, splash screen, About, installer, tên tiến trình và thư mục dữ liệu nhất quán. Không dùng logo YouTube. Kiểm tra nhãn hiệu và domain trước phát hành; package ID chưa phải xác nhận quyền sở hữu tên miền.
- Đây là thiết kế tích hợp, chưa clone/build/benchmark upstream trong lần cập nhật tài liệu này. Tên package, endpoint, khả năng engine và giấy phép phải xác minh tại commit được pin trong Phase 0. Không coi các contract nội bộ bên dưới là API thực tế của upstream.

## 1. Mục tiêu và phạm vi

Xây dựng ứng dụng multimedia độc lập, chuyên nghiệp, dùng chung codebase Windows/macOS: xem YouTube bằng tích hợp được hỗ trợ, phát video/audio local, quản lý thư viện và thư mục đa cấp, tải/chuyển đổi media được phép, tự động dịch và lồng tiếng tiếng Việt bằng AI local. Không bắt buộc tài khoản, cloud server, API AI trả phí hay thuê bao AI.

- P0 (bắt buộc): UI sáng/tối/system, tìm kiếm hoặc mở URL YouTube, player chính thức, local player, playlist đa cấp, favorites, lịch sử, queue, download được phép, backup/restore, Smart Dubbing với phụ đề hợp lệ hoặc media local, model manager, bộ cài hai OS.
- P1 (hoàn thiện chuyên nghiệp): AI nhận diện lời nói, dubbing có buffer, xử lý trước, song ngữ, chỉnh bản dịch, glossary, xuất SRT/VTT/audio/video được phép, hotkeys, PiP cho nguồn hỗ trợ, EQ local, smart playlists, multi-monitor.
- P2 (experimental, feature flag): phân biệt người nói, tự phân giọng theo lựa chọn người dùng, tách nền, voice cloning có đồng ý, ARM Windows, plugin bên thứ ba. Không đánh dấu hoàn thành nếu chưa benchmark và kiểm tra license.
- Không triển khai DRM bypass, lấy cookie đăng nhập từ trình duyệt, API YouTube không chính thức làm dependency bắt buộc, can thiệp quảng cáo/trình phát trái chính sách, thu âm lén hoặc tải nội dung không được phép. Không hứa mọi video YouTube đều lồng tiếng được, hoặc realtime không trễ.

## 2. Ma trận capability và ràng buộc nguồn

| Chức năng | YouTube chính thức | Media local | URL/file feed cho phép |
|---|---|---|---|
| Phát video | IFrame/official surface | Có | Có nếu codec/nguồn hỗ trợ |
| Tìm kiếm | Data API nếu cấu hình; fallback mở YouTube | Index local | Theo provider |
| Lưu playlist/URL | Có, metadata theo điều khoản | Có | Có |
| Chặn quảng cáo | Không can thiệp quảng cáo YouTube | Không có quảng cáo chèn bởi app | Lọc nội dung web ngoài YouTube nếu hợp lệ |
| Không quảng cáo | YouTube Premium trong môi trường chính thức hỗ trợ; không đảm bảo phiên embed | Có | Tùy nguồn |
| Tải video/audio | Chỉ cơ chế được YouTube cho phép; không tự trích stream | Import/copy theo quyền | Khi quyền và điều khoản cho phép |
| TTS/dubbing | Chỉ khi có giao diện/tài sản được phép xử lý, không sửa player trái chính sách | Có | Có nếu được phép |
| Phát nền/audio-only, EQ, PiP | Chỉ capability chính thức cho phép | Có | Theo nguồn |
| Xuất file đã dub | Không mặc định | Có nếu có quyền | Có nếu có quyền |

Provider phải trả về capability theo từng media; UI ẩn hoặc disable hành động không khả dụng và giải thích lý do. Quyền của chủ nội dung không tự động thay thế điều khoản của nền tảng. Người dùng có thể nhập file video/subtitle do họ sở hữu hoặc được cấp quyền để dùng AI đầy đủ. Không dùng cờ xác nhận của người dùng để vượt giới hạn provider. Chặn quảng cáo YouTube không nằm trong tiêu chí nghiệm thu V1 thương mại; ghi rõ đây là thay đổi so với mong muốn ban đầu. Ứng dụng không chèn quảng cáo riêng vào media local.

## 3. Stack và quyết định kỹ thuật

| Lớp | Đề xuất |
|---|---|
| Desktop | Electron, Electron Builder, electron-updater |
| UI | React, TypeScript strict, Vite, Tailwind, shadcn/ui, Lucide, Motion |
| State | Zustand cho UI; TanStack Query hoặc query cache cho dữ liệu IPC |
| Dữ liệu | SQLite, better-sqlite3, Drizzle ORM, migration có version |
| Player | HTML5 media, adapter libmpv tùy nhu cầu codec; YouTube IFrame API độc lập |
| AI | VideoDubber backend sidecar (Node orchestrator + Python workers sau xác minh), Youtolive Dubbing Adapter, Progressive Dubbing Engine |
| Dịch | Ưu tiên provider offline có sẵn của VideoDubber (Argos/Local LLM nếu xác minh hỗ trợ); EnViT5/HY-MT chỉ là adapter bổ sung sau POC |
| Media | FFmpeg/FFprobe build đã kiểm tra license; HTTP downloader; yt-dlp tùy chọn cho provider hợp lệ, không mặc định dùng cho YouTube |
| Test | Vitest, Playwright Electron, pytest; fixture media do dự án sở hữu |
| Toolchain | pnpm, Python virtual environment trong dev; worker runtime đóng gói theo OS/arch |

Không hardcode phiên bản mới nhất chưa xác minh. Phase 0 phải chốt ma trận phiên bản Electron/Node/Python/native ABI/model, lockfile, SPDX/license manifest. Windows/macOS được build trên runner tương ứng. Không yêu cầu người dùng cuối cài Python, Node hoặc FFmpeg riêng. Model tải theo nhu cầu; base installer không chứa tất cả weights.

## 4. Design system (bắt buộc giữ nhất quán)

| Token | Dark | Light |
|---|---|---|
| background | #0B1120 | #F4F7FC |
| sidebar | #111827 | #FFFFFF |
| surface | #1E293B | #FFFFFF |
| surface-muted | #172235 | #E2E8F0 |
| primary | #22D3EE | #0891B2 |
| secondary | #6366F1 | #4F46E5 |
| text | #F8FAFC | #0F172A |
| muted | #94A3B8 | #475569 |
| border | #29354A | #DCE3ED |
| success | #34D399 | #047857 |
| warning | #FBBF24 | #92400E |
| danger | #FB7185 | #BE123C |

- Inter (fallback system font); body 14px, caption 12px, title 20–28px. Không dùng gradient quá nhiều; chỉ logo/hero cyan–indigo. Primary button dark dùng chữ #0B1120; light dùng nền đủ tối cho chữ trắng, kiểm tra contrast WCAG AA.
- Radius 8/12/16px; spacing 4/8/12/16/24/32; icon 18–24px. Animation 120–220ms, hỗ trợ reduced motion. Focus ring rõ, keyboard navigation, screen reader labels, tooltip.
- Logo: biểu tượng play kết hợp sóng âm, cyan/indigo; chuẩn bị SVG, ICO, ICNS theo thiết kế này. Không dùng logo YouTube làm logo app.
- UI vi/en, không hardcode strings; định dạng ngày, số, dung lượng theo locale.

### 4.1 Layout chính

```text
┌─ Native title bar / window controls ────────────────────────────────────┐
│ Youtolive       [Tìm video / bài hát / dán URL]       [AI] [Theme]  │
├─────────────────┬───────────────────────────────────┬─────────────────┤
│ Sidebar 240px   │ Main content / player             │ Queue 300px     │
│ Trang chủ       │ ┌──── Video 16:9 ───────────────┐ │ Grip / thumbnail│
│ Tìm kiếm        │ │ Player hoặc artwork           │ │ Tên / thời lượng│
│ Âm nhạc         │ └───────────────────────────────┘ │ ↑ ↓ ⋯ x         │
│ Lịch sử         │ Tiêu đề / nguồn / thông tin       │ Shuffle / repeat│
│ Tải xuống       │ [Thích] [Lưu] [Tải] [Mini] [AI]  │                 │
│ AI Dubbing      │ AI panel / phụ đề / đề xuất       │                 │
│ Thư viện [+]    │ Cards hoặc bảng danh sách         │                 │
│  > Âm nhạc      │                                   │                 │
│  > Công việc    │                                   │                 │
│ Cài đặt         │                                   │                 │
├─────────────────┴───────────────────────────────────┴─────────────────┤
│ Artwork | Title | Prev Play Next | Seek | Volume | Mini | Fullscreen  │
└────────────────────────────────────────────────────────────────────────┘
```

Thiết kế chuẩn 1440x900, hỗ trợ 1024x640; dưới 1200px thu gọn sidebar thành icon, queue thành drawer; splitter resize sidebar/queue, nhớ kích thước. Native traffic lights macOS và window buttons Windows; Retina/High DPI. Không render thanh điều khiển đè lên player YouTube hoặc mô phỏng nút chính thức trái quy định. Thanh player chung chỉ gọi action mà provider cho phép.

### 4.2 Danh sách màn hình

Home: tiếp tục xem, thư viện gần đây, local media mới, khám phá nếu API cho phép. Search: tab video/channel/playlist/local, filter nguồn, skeleton, empty/error, API quota fallback. Watch: title, nguồn, capability actions, player, queue, dubbing panel nếu khả dụng. Library: tree folders, list/grid, sort, filter, multi-select. Downloads: active/completed/failed, tốc độ, ETA ước tính, dung lượng, pause/resume khi hỗ trợ, retry. AI Studio: job list, timeline, editor song ngữ, preview, export. Models: tải, checksum, license, size, RAM dự kiến, chọn thiết bị. Settings: theme, locale, keyboard, playback, downloads, AI, backup, privacy, update, licenses.

### 4.3 Chế độ cửa sổ

Normal, Theater (ẩn panel), Fullscreen, Mini/PiP (local hoặc provider hỗ trợ), Audio Mini local (artwork + controls), Always on Top tùy chọn, multi-monitor. Tất cả mode sử dụng cùng playback session; chuyển mode không restart video, không nhân đôi âm thanh. ESC thoát fullscreen; restore bounds khi đóng màn hình phụ. Minimize và close có hành vi rõ ràng; không phát YouTube ẩn dưới nền trái chính sách.

## 5. Kiến trúc hệ thống

```mermaid
flowchart TD
 UI[React Renderer] --> PRE[Typed Preload Bridge]
 PRE --> IPC[Validated IPC Router]
 IPC --> MAIN[Electron Main / Services]
 MAIN --> PROVIDERS[Provider Registry]
 PROVIDERS --> YT[Official YouTube adapter]
 PROVIDERS --> LOCAL[Local player / authorized URL]
 MAIN --> DB[(SQLite)]
 MAIN --> DL[Download and conversion workers]
 MAIN --> AI[Youtolive Dubbing Adapter / Supervisor]
 AI --> PY[VideoDubber sidecar / orchestrator + workers]
 AI --> PROG[Progressive Dubbing Scheduler]
 PROG --> PY
 PROG --> PLAY[Authorized local playback clock]
 MAIN --> RES[Model and Resource Manager]
 RES --> PY
 PY --> ASR[ASR / VAD]
 PY --> MT[Translation]
 PY --> TTS[VieNeu-TTS]
 PY --> MIX[FFmpeg / alignment]
 MIX --> CACHE[Managed media cache]
 MAIN --> BACKUP[Backup / Restore]
```

Renderer không truy cập Node/DB/FS trực tiếp. Main là single writer SQLite, xử lý lifecycle, window, services, policy. Tiến trình worker cho công việc CPU/GPU; UI không block. Provider registry tách metadata, search, playback, download và dubbing capabilities. Remote content nằm trong sandbox riêng, không có preload API ứng dụng. Không mở localhost server công khai; adapter nội bộ có thể dùng stdio hoặc HTTP/SSE loopback được xác thực tùy contract upstream đã kiểm chứng. Không để renderer gọi sidecar trực tiếp.

## 6. Cấu trúc repository

```text
youtolive-desktop/
  apps/desktop/
    src/main/
      bootstrap.ts
      windows/{main,mini,fullscreen}.ts
      ipc/{router,validators,channels}.ts
      providers/{registry,youtube,local,http}.ts
      services/{library,playlist,queue,history,downloads,conversion,ai,models,backup,settings,update,policy}.ts
      db/{schema,migrations,repositories}.ts
      security/{paths,permissions,navigation}.ts
    src/preload/index.ts
    src/renderer/
      app/  routes/  components/  layouts/  features/
      features/{player,library,playlist,downloads,dubbing,models,settings}/
      stores/  hooks/  styles/  i18n/
    resources/  electron-builder.yml
  packages/contracts/       # types, schemas, IPC DTOs
  packages/ui/              # tokens, components
  packages/provider-sdk/    # interfaces; built-in providers only V1
  packages/dubbing-adapter/    # stable contracts, upstream mapping, error mapping
  packages/progressive-dubbing/ # scheduler, buffer, seek generation, sync
  packages/ai-resource-manager/ # model registry, CPU/GPU/RAM budgets
  services/videodubber/        # sidecar launcher, runtime manifest, health checks
  vendor/videodubber/          # pinned upstream backend subset or submodule
  patches/videodubber/        # auditable minimal upstream patches
  workers/ai-extensions/      # optional missing capabilities only, not duplicate engine
  workers/media/            # subprocess wrappers for FFmpeg/FFprobe/HTTP
  configs/{models,licenses,capabilities}/
  tests/{unit,integration,e2e,fixtures,benchmarks}/
  scripts/{dev,build,package,verify-models}/
  docs/{architecture,adr,security,licenses,user-guide}/
  .github/workflows/  pnpm-workspace.yaml  README.md
```

## 7. Data model SQLite

PK UUID hoặc integer nhất quán; timestamp UTC ISO8601; duration/position milliseconds; foreign_keys ON, WAL, busy_timeout, transaction cho mutation. Không đồng bộ trực tiếp DB đang mở lên cloud. `media_items` lưu metadata, không chứa blob video/audio.

| Bảng | Trường chính / constraint |
|---|---|
| folders | id, parent_id FK self nullable, name, color, icon, sort_order, created_at, updated_at; chống cycle |
| media_items | id, provider, external_id, canonical_url, title, channel, thumbnail_ref, duration_ms, availability, metadata_expires_at; unique(provider, external_id) |
| local_media | id, media_id FK, path, size_bytes, mtime, fingerprint, codec, missing_at |
| playlists | id, folder_id FK nullable, name, description, cover_ref, sort_order, kind, smart_rule_json, version |
| playlist_items | id, playlist_id FK, media_id FK, sort_order, added_at, note; index(playlist_id, sort_order) |
| favorites | media_id PK/FK, added_at |
| playback_history | id, media_id FK, started_at, ended_at, watched_ms |
| playback_progress | media_id PK/FK, position_ms, completed, updated_at |
| play_queue | id, session_id, media_id FK, sort_order, state |
| bookmarks | id, media_id FK, position_ms, title, note |
| downloads | id, media_id FK nullable, source_url, profile_id, state, bytes_done, bytes_total, temp_path, output_path, error_code, retries, updated_at |
| download_profiles | id, name, container, resolution, audio_codec, bitrate, output_dir |
| ai_jobs | id, media_id FK, engine_id, engine_revision, upstream_job_id nullable, checkpoint_ref, mode, source_lang, target_lang, voice_id, state, stage, progress, model_versions_json, config_hash, error_code |
| ai_segments | id, job_id FK, generation, cache_key, ordinal, start_ms, end_ms, source_text, translated_text, speaker_id, audio_ref, state, revision |
| ai_cache | key PK, file_path, size_bytes, checksum, last_access, ref_count, model_version |
| ai_engine_installations | id, upstream_commit, runtime_version, platform, arch, manifest_hash, state, last_health_at |
| ai_models | id, version, engine, platform, local_path, checksum, license_id, state, size_bytes |
| voices | id, engine, name, locale, region, consent_ref nullable, license_id |
| glossaries | id, name, source_lang, target_lang |
| glossary_entries | id, glossary_id FK, source_term, target_term, preserve_case |
| settings | key PK, value_json, updated_at |
| backup_logs | id, path, checksum, state, created_at |
| schema_migrations | version PK, applied_at |

Xóa playlist không xóa media/file nguồn. Xóa folder có confirmation và lựa chọn chuyển nội dung hoặc xóa danh sách; không cascade xóa file thật. Sắp xếp dùng gap integers (1024, 2048...) hoặc reindex transaction; optimistic version tránh ghi đè. Duplicate: mặc định cảnh báo, cho phép thêm nếu user chủ động chọn. Metadata provider hết hạn phải refresh/delete theo policy; lịch sử có opt-out và clear. Secrets nằm trong OS Keychain/DPAPI, không trong DB. Migration phải có backup trước, rollback hoặc fail-safe recovery; kiểm tra integrity khi startup sau crash.

## 8. Provider contract và IPC

```ts
interface Capabilities {
  playback: boolean; search: boolean; download: boolean;
  captions: boolean; dubbing: boolean; exportMedia: boolean;
  backgroundAudio: boolean; pip: boolean; equalizer: boolean;
  reason?: string;
}
interface MediaProvider {
  id: string;
  resolve(input: string): Promise<MediaDescriptor>;
  capabilities(media: MediaDescriptor): Promise<Capabilities>;
  search?(query: SearchQuery): Promise<SearchPage>;
  getPlayback(media: MediaDescriptor): Promise<PlaybackSource>;
}
```

`MediaDescriptor`, `SearchQuery`, `SearchPage`, `PlaybackSource` định nghĩa trong contracts; không đưa cookie/raw credentials qua renderer. Main xác minh capability tại thời điểm thực hiện, không tin boolean do UI gửi.

| IPC channel | Request | Response/event |
|---|---|---|
| media:resolve/search | URL/query, cursor | descriptor/page + capabilities |
| player:command | sessionId, action, value | state; player:state event |
| library:list | folderId/filter/cursor | paginated items |
| folder:create/update/move/delete | validated DTO | entity/version |
| playlist:create/add/remove/reorder/move | ids, orderedIds, expectedVersion | updated version |
| queue:command | operation, items | queue state |
| download:create/control/list | sourceId, profile, action | job; download:progress |
| ai:create/control/list | mediaId, config, action | job; ai:progress |
| ai:segments/edit/export | jobId, segmentId, revision | updated segment/export job |
| model:list/install/remove | modelId/version | state; model:progress |
| settings:get/set | whitelisted key/value | settings |
| backup:create/restore/list | approved target/file | job/result |
| dialog:openMedia/selectFolder | purpose enum | approved path/opaque handle |

Response envelope `{ok:true,data}` or `{ok:false,error:{code,message,retryable}}`; requestId, protocolVersion. Validate Zod in main; limit payload, event throttling 4–10Hz, subscription cleanup, no arbitrary channel invocation. IPC sender/frame/origin verified. Never use shell=true with input.

## 9. Player và quản lý thư viện

Playback state machine: idle → resolving → loading → playing/paused/buffering → ended/error. Session ID + generation token ngăn callback cũ phát nhầm sau seek/next. Local: seek, 0.25–2x speed, volume, captions, audio tracks, hardware acceleration nếu hỗ trợ; unsupported codec báo rõ và fallback converter/libmpv có license. Lưu progress định kỳ và on pause/close; không ghi DB mỗi frame. Queue: play now/play next/append, shuffle seed, repeat off/one/all, giữ item đang phát khi reorder. Video lỗi không loop vô hạn; skip theo tùy chọn.

Library: folder lồng nhau, đổi tên/màu/cover, drag/drop reorder, nút ↑↓, move/copy giữa playlist, multi-select, tìm kiếm, sort title/date/duration, undo delete ngắn hạn, context menu, shortcut. Import JSON/M3U/CSV có preview, schema version, dedup, mapping đường dẫn; export chỉ dữ liệu được phép. File local mất đường dẫn cho phép relink. Smart playlists: mới thêm, chưa xem hết, thường xem, theo tag. History và favorites có privacy controls. Bookmarks jump tới timestamp khi nguồn hỗ trợ. Không cache nội dung YouTube vượt policy; thumbnail/metadata chỉ giữ theo giới hạn áp dụng.

## 10. Download Manager & Converter

Nguồn: HTTP/HTTPS file trực tiếp được phép, feed hợp lệ, import local, adapter tùy chọn cho nguồn có quyền tải. Không trích stream YouTube bị hạn chế. Validate URL, redirect, MIME, giới hạn kích thước, timeout; chặn loopback/private/link-local/metadata endpoints mặc định cho URL tùy ý (chế độ LAN riêng phải có cấu hình). Sanitize filename, chống path traversal, không overwrite silent. Lưu `.part` trong workspace, verify, atomic rename; resume HTTP Range + ETag/Last-Modified khi server hỗ trợ, nếu không hỏi restart. Queue concurrency mặc định 2; speed cap; retry exponential backoff có giới hạn.

States: queued, resolving, downloading, paused, converting, verifying, completed, failed, canceled. Sau crash recover trạng thái, không đánh dấu completed khi file thiếu. Cancel kill process tree; stderr có giới hạn. FFprobe đọc codec/duration; FFmpeg args dạng array, không ghép shell. Profile video MP4/MKV/WebM/MOV và 360p–4K/8K tùy nguồn; audio MP3/AAC/M4A/FLAC/WAV/OPUS. Không upscale hoặc quảng cáo chất lượng giả; hiển thị source bitrate/resolution. Hỗ trợ subtitle hợp lệ, metadata, output directory, reveal in Explorer/Finder. Khi chuyển đổi local, giữ file nguồn nguyên vẹn.

## 11. AI Auto Dubbing — VideoDubber integration

### 11.0 Phạm vi tái sử dụng và kiểm tra upstream

Nguồn: https://github.com/codertapsu/multilingual-dubbed-video ; releases: https://github.com/codertapsu/multilingual-dubbed-video/releases .

| Thành phần ứng viên upstream (tên cần xác minh) | Quyết định |
|---|---|
| packages/shared, packages/node-orchestrator | Tận dụng DTO và điều phối batch, map qua adapter |
| packages/media-worker | Tận dụng xử lý media, alignment, FFmpeg |
| workers/stt-worker | Tận dụng ASR offline |
| workers/translation-worker | Tận dụng dịch offline, đánh giá cặp ngôn ngữ VI |
| workers/tts-worker, workers/tts-engine-neural | Tận dụng TTS thật, ưu tiên VieNeu |
| Frontend Angular / shell Tauri | Không tích hợp vào Youtolive |
| Progressive playback, seek sync, buffer, cache | Youtolive phát triển mới |
| Demucs, diarization, voice selection | Adapter bổ sung nếu upstream thiếu; feature flag |

Phase 0: clone upstream vào workspace riêng, ghi `git rev-parse HEAD`, đọc README/LICENSE/manifests, scripts, API routes, event schema, worker protocol, job storage, fallback behavior; thử các script bootstrap/doctor/services chỉ nếu được khai báo. Kiểm tra Windows x64, macOS arm64 và Intel nếu muốn hỗ trợ. Lưu bằng chứng vào `docs/UPSTREAM_AUDIT.md`: commit, đường dẫn source thực, capability, license của source/model/voice, runtime, kết quả test, patch cần thiết. Chỉ tái sử dụng thành phần có quyền phân phối. MIT là giả định từ đánh giá trước, cần xác minh LICENSE tại commit thực; giữ copyright và notices. Không tự tạo bản sao toàn repository nếu chỉ cần backend. Nếu phụ thuộc shell Tauri, cô lập logic và viết bridge nhỏ; nếu không khả thi, ghi ADR và thay provider riêng lẻ, không âm thầm đổi stack.

Quy trình cập nhật upstream: pin SHA + lockfiles, kiểm tra diff/security/license, chạy contract tests và fixtures trước khi nâng version, giữ rollback runtime. Không tải hoặc chạy code từ branch main động trong bản production.

### 11.0.1 Sidecar lifecycle và ranh giới dữ liệu

Electron Main sở hữu lifecycle: discover runtime → verify manifest → allocate endpoint → spawn → health/handshake → ready → drain/cancel → shutdown. Chạy dưới user hiện tại, không admin. Nếu HTTP/SSE: bind 127.0.0.1, port động hoặc cấu hình riêng, session token ngẫu nhiên, auth mọi endpoint/event stream, không CORS wildcard, kiểm tra Origin/Host; nếu upstream không hỗ trợ thì đặt secure wrapper hoặc patch trước release. Không đưa token sang renderer. Dừng cây tiến trình khi thoát app, timeout và exponential backoff có giới hạn; log đã redact, rotation; không kill process ngoài cây sở hữu. Có single instance lock. Sidecar chỉ được nhận path được main cấp phép, workspace riêng theo job; không arbitrary command hoặc URL. SQLite Youtolive là nguồn dữ liệu UI; upstream job state được map và reconcile, không cho hai service ghi chung DB. Nếu upstream giữ DB riêng, checkpoint/export qua adapter; recovery không tạo job trùng.

### 11.0.2 Contract nội bộ của Youtolive (không phải endpoint upstream)

```ts
interface DubbingEngineAdapter {
  health(): Promise<EngineHealth>;
  capabilities(): Promise<EngineCapabilities>;
  startBatch(input: AuthorizedJobInput): Promise<JobHandle>;
  prepareSegments(input: AuthorizedSegmentRequest): Promise<SegmentResult[]>;
  cancel(jobId: string): Promise<void>;
  resume(jobId: string): Promise<JobHandle>;
  events(jobId: string): AsyncIterable<DubbingEvent>;
  shutdown(): Promise<void>;
}
```

Các type định nghĩa trong `packages/contracts`, validate request/response theo schema. `prepareSegments` chỉ được expose nếu upstream hỗ trợ segment-level hoặc đã bổ sung wrapper thực; không gọi batch toàn video mỗi lần tua. Event có jobId, requestId, sequence, stage, progress, generation, errorCode; bỏ event cũ/trùng. Cancellation phải cooperative hoặc terminate đúng process sở hữu. Adapter map lỗi MODEL_MISSING, UNSUPPORTED_LANGUAGE, ENGINE_UNAVAILABLE, RESOURCE_EXHAUSTED, POLICY_DENIED, SEGMENT_FAILED, CANCELLED. Không tự động sử dụng cloud khi offline engine lỗi. Không đánh dấu hoàn thành nếu output rỗng/âm thanh giả, sai codec hoặc thiếu đoạn speech; phân biệt khoảng lặng hợp lệ với TTS thất bại.


### 11.1 Ba chế độ

- Smart (default): phụ đề được cấp quyền → normalize → dịch theo context → TTS → buffer phát. Nếu không có phụ đề hợp lệ và có audio được phép, chuyển ASR. Không tự truy cập transcript YouTube qua endpoint không hỗ trợ.
- Near-realtime: xử lý trước các segment kế tiếp; video local/nguồn hợp lệ có audio khả dụng. Không đồng nghĩa zero latency. Khi không theo kịp, cho chọn tạm dừng để buffer hoặc tiếp tục audio gốc.
- Pre-processing: xử lý cả video, lưu job/segment, preview và edit, render bản dub. Ưu tiên chất lượng và độ ổn định; hỗ trợ resume sau lỗi.

### 11.2 Pipeline

```text
Policy/capability check → acquire authorized input
 → subtitle parser SRT/VTT OR FFmpeg PCM extraction + VAD + Whisper
 → normalize/timestamp segmentation → language detection
 → local translation with context/glossary → editable segment records
 → VieNeu-TTS per segment → duration measurement
 → alignment / time stretch with pitch preservation
 → mix original track + dubbed speech (optional stems)
 → playback scheduler / cache / export
```

ASR dùng 16kHz mono PCM; Whisper.cpp CPU/Metal hoặc faster-whisper CPU/CUDA nếu môi trường hỗ trợ. Whisper dịch mặc định không phải engine dịch sang tiếng Việt tùy ý; dùng MT riêng. Giữ tên riêng, số, đơn vị, technical acronyms; thuật ngữ BGP/OSPF/MPLS/Cisco/Fortinet không dịch tùy tiện. Batch theo ngữ cảnh, không nối các speaker bất hợp lý. Timestamp monotonic, non-negative; xử lý overlap theo rule, không cắt lời tùy tiện. Không chạy ASR nếu subtitle đáng tin cậy; cho user đổi language thủ công.

TTS: VieNeu-TTS là lựa chọn ưu tiên, tải voice manifest từ bản phân phối đã xác minh, không hứa sẵn đúng 25 giọng hoặc đầy đủ vùng miền nếu checkpoint chưa có. UI preset nữ miền Nam/nữ miền Bắc/nam miền Nam/nam miền Bắc chỉ hiện voice thực có license phù hợp. Preview giọng, chọn speed; lưu `voice_id` + model version. Giọng mặc định nữ tiếng Việt tự nhiên nếu có. Fallback offline voice được cấp phép, không âm thầm chuyển sang dịch vụ online. Không dùng clone giọng người thật khi thiếu đồng ý.

### 11.3 Đồng bộ audio

- Media clock là nguồn thời gian duy nhất. Scheduler dùng vị trí player thực tế, không dùng wall clock để cộng dồn drift. Pause/seek/speed change/next/stop hủy lịch audio cũ bằng generation token. Sau seek tạo buffer tại vị trí mới.
- Mục tiêu buffer 30–60s, low-water 10s; adaptive theo benchmark. Chunk ASR ~10–30s có overlap nhỏ, dedup dựa timestamp. TTS segment theo câu/cụm từ. Không chạy toàn bộ video đồng thời.
- Nếu TTS dài hơn slot: thử dịch cô đọng vẫn đúng nghĩa; time-stretch giữ pitch trong ngưỡng thử nghiệm 0.85–1.20x; nếu vẫn không vừa, đánh dấu segment cần edit hoặc mở rộng vào khoảng im lặng. Không tự cắt câu. Fade 10–30ms chống click.
- Mixer local dùng audio gốc 15–30% và dub 100% mặc định, user chỉnh độc lập; ducking khi có lời dub, limiter chống clipping, loudness normalize tùy chọn. Giữ nền bằng Demucs/stem separation chỉ P2, không đảm bảo tách lời hoàn hảo. Không can thiệp audio YouTube chính thức.
- Subtitles song ngữ: source + translated, font 14–32px, màu, nền, vị trí; local video overlay có safe area; nguồn official không overlay player trái policy. Export SRT/VTT UTF-8, timestamps chuẩn, không overlap ngoài trường hợp chủ ý. Export audio MP3/WAV/FLAC hoặc MP4 mux nếu hợp lệ, giữ original track tùy chọn.

### 11.4 Giao diện AI Dubbing

```text
[AI Dubbing] [Bật/Tắt]     [Local AI · Ready]
Nguồn: Auto / EN / ZH / JA / KO / ...    Đích: Tiếng Việt
Giọng: Nữ miền Nam (nếu có) [Preview]
Mode: Smart / Near-realtime / Pre-process
Audio gốc [----15%]     Audio dub [----------100%]
[x] Phụ đề song ngữ    [x] Từ điển kỹ thuật
Buffer: 32s    Stage: TTS    Device: CPU/GPU
[Chuẩn bị] [Tạm dừng] [Hủy] [Chỉnh sửa] [Xuất]
```

Timeline editor: cột start/end, original, translation, speaker, voice, status, preview/regenerate. Sửa một segment chỉ invalidate segment đó và phụ thuộc context/mix liên quan. Thống kê đoạn chưa dịch, lỗi, quá dài. Hiện trạng thiếu model, đang tải, thiếu RAM/VRAM, không hỗ trợ nguồn; không hiển thị trạng thái Ready giả. Tùy chọn glossary import CSV; không gửi nội dung sang cloud.

### 11.5 Worker protocol và job state

Main khởi chạy VideoDubber sidecar theo OS/arch qua Dubbing Adapter, handshake version, ping/heartbeat, timeout, restart có giới hạn. Ví dụ JSON Lines dưới đây là envelope nội bộ đề xuất; transport HTTP/SSE hoặc stdio được map theo upstream đã xác minh; logs tách riêng; file nặng truyền qua path handle trong workspace. Không deserialize pickle/model code tùy ý. Ví dụ:

```json
{"id":"r1","method":"job.start","params":{"jobId":"j1","mode":"smart","mediaHandle":"m1","targetLang":"vi","voiceId":"verified-voice"}}
{"event":"job.progress","jobId":"j1","stage":"tts","done":12,"total":40,"bufferMs":32000}
```

Methods: health, devices.list, models.inspect, job.start, job.pause (cooperative), job.resume, job.cancel, segment.regenerate, export.start, shutdown. State: queued → preparing → asr/subtitle → translating → synthesizing → aligning → ready/playing/exporting → completed; paused/failed/canceled theo stage. Persist checkpoint atomically; resume idempotent. Heartbeat failure trả lỗi có hướng xử lý; fallback CPU chỉ khi người dùng bật. Worker idle unload model, không chiếm GPU khi không dùng AI.

### 11.6 Cache và model manager

Cache key SHA256(source fingerprint + segment timestamps/text + language + glossary revision + ASR/MT/TTS version + voice + speed + pipeline version). Cache audio/segments lưu theo job và content hash; checksum, ref_count, LRU eviction, quota 1/5/10/20GB hoặc custom. Không xóa file đang phát hoặc job active. Cache được phép lưu mới thực hiện, user clear all, private session không persist. Quota disk kiểm tra trước job.

Model manifest: id/version, engine, platform/arch, URL nguồn chính thức, SHA256, size, license URL/SPDX, minimum RAM, supported languages/voices, commercialAllowed status đã review. Tải HTTPS, resume, verify checksum và signature nếu có, atomic install; không chạy code tải từ model repo (`trust_remote_code` mặc định false). Model update pin version, không tự thay đổi job đang chạy; xóa có cảnh báo dependencies. Mọi AI xử lý local sau khi model có sẵn; không yêu cầu API key AI. Chi phí điện/ổ đĩa/phần cứng vẫn tồn tại.

### 11.7 Progressive Dubbing Engine — phần phát triển riêng

Chỉ bật cho media local hoặc nguồn có quyền truy cập audio/subtitle và hỗ trợ playback tùy chỉnh. Batch engine không mặc nhiên có realtime API. POC phải chứng minh chạy được ASR/MT/TTS theo segment nhỏ hoặc bổ sung wrapper sử dụng worker upstream trước khi bật feature.

- State machine: OFF → PREPARING → BUFFERING → PLAYING → STARVED/SEEKING → BUFFERING; FAILED/CANCELLED là trạng thái rõ ràng. Mỗi playback session chỉ có một scheduler và một audio output; generation tăng khi seek, đổi media/voice/rate hoặc disable.
- Window planner: lấy đoạn theo timestamp/câu nói, ưu tiên vùng ngay sau playhead, duy trì high-water 60s, low-water 10s; start khi đủ 15–30s theo profile. Giới hạn số task pending, ưu tiên playback hơn export batch; backpressure không tạo task vô hạn. Với subtitle, dịch theo context window rồi synthesize từng câu; với ASR, chunk có overlap và dedup. Chỉ commit đoạn có checksum, duration, revision và generation hợp lệ.
- Audio scheduler đọc media clock, schedule theo timestamp; pause cả hai, seek hủy output cũ và reset queue, rate change replan/resample theo giới hạn. Không phát chồng hai voice track. Kiểm soát drift bằng resync tại segment boundary, không cộng dồn sai lệch wall clock.
- Underrun: user chọn pause để đệm hoặc fallback audio gốc, hiển thị lý do; không phát lời cũ lệch hình. Nếu RTF liên tục không đạt hoặc model lỗi, chuyển Pre-processing theo lựa chọn người dùng. Không quảng cáo là lồng tiếng tức thì.
- Batch và progressive dùng cùng adapter/model/cache key; ưu tiên cache hit, tránh chạy TTS lặp. Segment edit chỉ invalidate đoạn và dependency liên quan. Cache có lease/ref_count chống xóa trong playback.
- Resource manager: probe CPU/GPU/RAM/VRAM và backend thực tế; giới hạn concurrency theo profile, serialize model nặng trên GPU 4GB, ưu tiên render video, unload khi idle, giảm model hoặc pre-process nếu nhiệt/tài nguyên cao; không ép CUDA trên Mac. Job pause/cancel phải giải phóng semaphore và temp files.

### 11.8 Lộ trình AI theo deliverable

A: batch offline upstream chạy thật; B: adapter + model manager + edit/export; C: segment-level wrapper và cache; D: progressive playback + sync/seek; E: optional diarization/stems. Mỗi bước có fixture EN→VI và test offline, không trả output giả để qua gate. Chỉ C/D cần code mới đáng kể; không viết lại ASR/MT/TTS nếu upstream đã đạt yêu cầu.

## 12. Performance profiles

| Profile | ASR | Translation/TTS | Scheduling |
|---|---|---|---|
| Lite CPU 8GB | tiny/base phù hợp ngôn ngữ, quantized | model nhỏ CPU | 1 job; pre-process hoặc captions |
| Balanced 16GB, GTX1650 4GB | base/small INT8 nếu tương thích | lightweight MT, VieNeu ONNX/CPU nếu hỗ trợ | không nạp nhiều model nặng đồng thời |
| Performance RTX 6GB+ | small/medium theo benchmark | GPU/CPU adaptive | buffer động, giới hạn VRAM |
| Apple Silicon 8/16GB+ | whisper.cpp Metal nếu tương thích | native arm64 hoặc CPU fallback | quản lý unified memory |

Intel Mac CPU fallback; không hứa MPS/CUDA hỗ trợ tất cả engine. Tối thiểu 5GB trống cho profile nhẹ, khuyến nghị 15–30GB tùy model/cache. Startup target ≤3s warm trên máy tham chiếu, idle RAM UI target ≤500MB (không gồm web/player/AI), measured chứ không cam kết. Benchmark RTF = thời gian xử lý / thời lượng audio; near-realtime chỉ bật mặc định nếu RTF tổng <0.7 trên fixture đại diện và buffer không underrun. Đo p50/p95 delay, peak RAM/VRAM, CPU, dropped frames, sync error; báo kết quả theo OS/device. Target sync local p95 ≤250ms cho segment đã chuẩn bị, đánh giá bằng fixture timestamp; không coi đây là kết quả đã đạt. Nếu không đạt, tự đề xuất pre-process. Giới hạn concurrent downloads/AI, virtualized lists 10k items, lazy thumbnail, DB index, worker priority thấp khi playback bị giật.

## 13. Backup, privacy, security

- Local-first, không telemetry mặc định; opt-in crash logs redact đường dẫn, URL/token/nội dung transcript. Không chứa API key trong renderer/installer; YouTube API quota và key distribution cần quyết định riêng; có thể cho user cấu hình key hợp lệ và không yêu cầu để mở URL trực tiếp.
- Electron: nodeIntegration false, contextIsolation true, sandbox true, CSP restrictive, remote session isolated, deny permission mặc định, navigation/new-window allowlist, external links qua kiểm tra scheme, không disable webSecurity/certificate checks. Không cho remote content gọi privileged IPC.
- File access chỉ trong thư mục được user cấp quyền hoặc workspace; kiểm tra realpath/symlink, không xóa ngoài root. Chống command injection, zip traversal, oversized subtitle, SSRF, unsafe plugin. Không cung cấp generic execute/shell IPC.
- Backup SQLite Online Backup API hoặc snapshot nhất quán, kèm manifest version/checksum; archive playlist/settings/glossary, optional permitted cache; không lưu secrets mặc định. Backup local theo lịch daily/weekly/on exit khi phù hợp, retention 7/14/30 bản tùy chọn. Cloud bằng thư mục OneDrive/Google Drive Desktop do user chọn, không cần cloud API; ghi temp rồi rename, không đồng bộ DB live. Không coi sync là backup nếu thiếu retention.
- Restore preview, validate checksum/schema, backup trước restore, close DB/stop workers, restore atomic, rollback nếu lỗi. Không tải hoặc chạy executable từ backup.
- Update ký số, HTTPS, verify publisher/signature, release channels stable/beta; thông báo và cho user chọn; không restart khi AI job đang chạy. SBOM và vulnerability review trước release.

## 14. Đóng gói, license, phát hành

| OS | Artifact |
|---|---|
| Windows 10/11 x64 (phiên bản OS tối thiểu xác minh theo Electron) | NSIS .exe, portable tùy chọn |
| Windows ARM64 (P2) | .exe sau khi native deps pass |
| macOS Intel | .dmg x64 nếu runtime hỗ trợ |
| macOS Apple Silicon | .dmg arm64 |
| macOS Universal | Chỉ nếu toàn bộ native binary/model runtime tương thích |

CI build native per arch, rebuild better-sqlite3, worker/Python binary, FFmpeg resources, unpack native files khỏi ASAR. Test trên máy sạch không có dev tool. macOS signing/notarization/hardened runtime; không hướng dẫn disable Gatekeeper. Windows signing nếu phân phối chính thức. Model assets riêng để giảm kích thước installer; app kiểm tra compatibility trước tải. Offline installer hoặc model bundle tùy chọn sau khi kiểm tra quyền phân phối.

Miễn phí AI inference không đồng nghĩa toàn bộ dự án không có chi phí: chứng chỉ/ký ứng dụng, Apple Developer, API YouTube quota/tuân thủ, phát hành binary, điện/ổ đĩa. Review giấy phép Electron/React/SQLite/FFmpeg (LGPL/GPL tùy build và codec)/yt-dlp/ASR/MT/TTS/Demucs riêng cho code, weights, voice assets và dữ liệu. Không coi model non-commercial là hợp lệ cho bản thương mại. Ghi LICENSES, THIRD_PARTY_NOTICES, SBOM. Optional license module cho tính năng riêng của app, không thu phí bán quyền truy cập trái chính sách YouTube. V1 không cần server license mặc định.

## 15. Workflow triển khai theo giai đoạn

| Phase | Công việc | Exit gate |
|---|---|---|
| 0 — Feasibility | ADR stack, kiểm tra terms/licensing, POC IFrame/local, audit và chạy VideoDubber upstream batch offline trên Windows + Mac, chốt checkpoint & toolchain | Playback và AI local fixture chạy thật; capability matrix signed off; benchmark baseline |
| 1 — Foundation | Monorepo, IPC, DB migration, i18n, design tokens, native windows, error handling | Build/dev chạy hai OS; IPC validation test; theme/resize pass |
| 2 — Player | Local playback, official YouTube adapter, URL resolver, search/API fallback, normal/theater/fullscreen/mini | Playback/seek/pause/resize tests; không duplicate audio; unsupported capability rõ |
| 3 — Library | Folder/playlist CRUD, reorder drag/drop, queue, favorite/history, import/export, bookmarks | 10k items test, persist order/restart, no file deletion, undo |
| 4 — Downloads | Authorized HTTP engine, resume, profiles, FFmpeg, jobs, crash recovery | Download hash match, pause/resume/abort, converter sample pass |
| 5 — AI Core | Pin upstream backend, sidecar supervisor, adapter, model manager, batch/Smart captions, edit/export, cache | Offline fixture dubbed thật; contract tests; no paid API; license checks; segment edit/cache pass |
| 6 — AI Advanced | Progressive segment wrapper, buffer scheduler, seek generation, resource manager, glossary, optional stems/speaker | Seek/pause/speed sync pass; benchmark RTF <0.7 trước khi bật mặc định; fallback on slow hardware |
| 7 — Pro UX | EQ local, sleep timer, shortcuts, smart playlists, backup/restore, multi-monitor | Accessibility, restore integrity, privacy tests |
| 8 — Release | Packaging, signing, CI, security review, docs, update channel | Clean machine smoke tests, SBOM, license review, no blocker P0/P1 |

P0/P1/P2 được quản lý backlog. P2 không được trì hoãn core release. Không tự triển khai phase sau khi exit gate trước còn lỗi bảo mật hoặc dữ liệu. Mỗi phase tạo commit nhỏ, changelog, test log, cập nhật ADR. Không đưa mock UI hoặc hardcoded demo thành chức năng hoàn thành.

## 16. Tiêu chí nghiệm thu (acceptance test matrix)

| ID | Test | Kỳ vọng |
|---|---|---|
| UI-01 | Sáng/tối/system; restart; 1024x640/Retina | Theme lưu, layout không tràn, contrast đạt AA |
| UI-02 | Keyboard/tab, drag/drop thay thế bằng nút | Tất cả thao tác core không cần chuột |
| PL-01 | Folder lồng 3 cấp, move, cycle | Chặn cycle, persist đúng |
| PL-02 | Reorder 100 items, restart, concurrent update | Đúng thứ tự, conflict xử lý, không mất item |
| PL-03 | Xóa playlist chứa local file | File thật còn nguyên |
| PL-04 | Import malformed/duplicate/10k rows | Preview, validate, không freeze |
| PLAY-01 | Local MP4/audio, seek/pause/rate/fullscreen | State chính xác, không phát đúp |
| PLAY-02 | Mini/monitor disconnect, restore bounds | Không mất session hoặc cửa sổ |
| YT-01 | URL hợp lệ, embed blocked, quota exhausted | Chính thức hoặc fallback mở website; lỗi rõ |
| YT-02 | Ad/download/dub capability bị cấm | Không thực hiện hành động trái policy cả qua IPC |
| DL-01 | HTTP Range + ETag resume, crash, retry | Hash khớp; state recovery đúng |
| DL-02 | URL private, traversal filename, overwrite | Chặn hoặc xin quyền đúng flow |
| DL-03 | FFmpeg cancel/invalid codec | Không orphan process, file nguồn nguyên |
| AI-01 | File local có SRT hợp lệ, mạng ngắt sau tải model | Dịch và TTS offline; ASR không chạy thừa |
| AI-02 | File local không subtitle | ASR → MT → TTS; segment monotonic |
| AI-03 | Seek/pause/rate/next lúc dub | Hủy audio cũ; không drift tích lũy |
| AI-04 | Slow CPU/low VRAM/missing model | Báo rõ và fallback pre-process; UI không treo |
| AI-05 | Edit glossary/segment/voice/version | Cache invalidation đúng, không stale audio |
| AI-06 | Export SRT/VTT/WAV/MP4 fixture | File đọc được, timestamp/duration hợp lệ |
| AI-07 | Checksum model sai, cancel, restart | Không cài model lỗi; resume an toàn |
| AI-08 | Cache quota/clear active job | Không xóa file đang sử dụng |
| AI-09 | Upstream sidecar crash/restart mid-job | Reconcile checkpoint, không job trùng; không orphan process |
| AI-10 | TTS trả audio rỗng/giả lập | Failed rõ ràng, không báo thành công |
| AI-11 | Segment API thiếu hoặc contract thay đổi | Adapter từ chối capability; batch vẫn hoạt động nếu tương thích |
| AI-12 | Progressive underrun, seek liên tục, stale events | Không phát audio cũ; buffer recovery/fallback đúng |
| AI-13 | GPU 4GB, nhiều job song song | Budget/concurrency hoạt động, UI không freeze |
| SEC-03 | Local process không có token gọi sidecar | Từ chối; sidecar không bind LAN |
| REL-03 | Upgrade/rollback upstream runtime | Manifest, contract tests, cache version, license notices đúng |
| BK-01 | Backup khi DB có ghi; restore máy sạch | Integrity check, playlist đúng, secrets không lộ |
| SEC-01 | Malicious remote page gọi IPC | Bị từ chối; Node/FS không truy cập được |
| SEC-02 | Malformed DTO/subprocess arguments | Validate/reject, không shell injection |
| REL-01 | Cài trên Windows/Mac sạch, không Python | Player và worker chạy đúng kiến trúc |
| REL-02 | Update signed/invalid signature | Chấp nhận bản hợp lệ, từ chối bản giả |

Benchmark test dùng ít nhất video hội thoại EN 5–10 phút, video kỹ thuật có thuật ngữ, audio nhiều speaker, subtitle có overlap và media silent; các fixture do dự án sở hữu/cấp quyền. Human review bản dịch tiếng Việt và giọng tự nhiên; lưu score và lỗi, không chỉ dựa vào ASR WER. Unit/integration/E2E chạy CI; manual test macOS native fullscreen, GPU/CPU, hotkeys, file dialogs. Release chỉ khi không còn bug critical/high về bảo mật, crash, mất dữ liệu; các lỗi còn lại ghi known issues.

## 17. Quy tắc cho AI coding agent trong VS Code

1. Đọc toàn bộ tài liệu, tạo `docs/IMPLEMENTATION_STATUS.md` với phase, tasks, trạng thái, evidence, blocker. Tạo ADR cho các quyết định có thể thay đổi stack.
2. Bắt đầu Phase 0, xác minh docs chính thức, phiên bản, license, compatibility. Không tự bịa API hoặc gọi endpoint YouTube private. Nếu engine không chạy trên OS, tạo adapter fallback và báo blocker, không giả lập thành thành công.
3. Tạo repo, lockfiles, README, scripts `dev`, `lint`, `typecheck`, `test`, `build`, `package`; chỉ dùng command thực tế đã khai báo. Tách fixture/demo khỏi production.
4. Mỗi task phải có code, validation, error state, tests và docs. Không hardcode token/key; không dùng dữ liệu cá nhân thật làm test.
5. Giữ nguyên layout/tokens; mọi màn hình có loading/empty/error/disabled states; không tự thay đổi theme theo ý thích.
6. Không thay đổi database phá dữ liệu; migration test với bản cũ. Không xóa hoặc overwrite file user không xác nhận. Chạy test trước commit; ghi command và output tóm tắt.
7. Ưu tiên core chạy được end-to-end trước khi tối ưu. Feature flag cho P2, không bán tính năng chưa kiểm thử. Khi có blocker, ghi rõ mức độ và giải pháp thay thế, không hứa hoàn thành trong nền.
8. Trước mỗi release, xuất installer đúng OS/arch, checksums, release notes, license notices, user guide và test report. Không đánh dấu V1 Done nếu thiếu P0 hoặc chưa xác minh các ràng buộc nguồn.

### Prompt khởi động có thể đưa vào VS Code

```text
Bạn là senior desktop engineer + AI multimedia engineer. Đọc file
YOUTOLIVE_V1_WORKFLOW.md như đặc tả duy nhất của dự án.
Hãy triển khai theo phase, bắt đầu Phase 0: kiểm tra compatibility, license,
chính sách provider, clone/pin/audit VideoDubber backend và POC local media + offline Vietnamese dubbing. Không sử dụng frontend Angular/Tauri. Tích hợp backend qua adapter trước khi phát triển Progressive Dubbing; không tự viết lại toàn bộ AI engine.
Tạo ADR, implementation status, repo structure, toolchain lockfile và tests.
Giữ đúng design system, local-first, typed IPC và security constraints.
Không dùng mock để tuyên bố chức năng hoàn thành. Không tự bypass hạn chế
YouTube. Không đưa API AI trả phí vào luồng mặc định. Báo rõ test thực tế,
blocker và quyết định chưa được xác minh trước khi sang phase tiếp theo.
```

## 18. Tài liệu tham chiếu cần xác minh ở Phase 0

Các URL dưới đây là điểm bắt đầu tra cứu, không phải chứng nhận đã kiểm tra bản mới nhất hoặc quyền thương mại tại thời điểm viết.

- VideoDubber upstream: https://github.com/codertapsu/multilingual-dubbed-video
- VideoDubber releases: https://github.com/codertapsu/multilingual-dubbed-video/releases
- Electron: https://www.electronjs.org/docs/latest/tutorial/security
- Electron WebContentsView: https://www.electronjs.org/docs/latest/api/web-contents-view
- YouTube developer policies: https://developers.google.com/youtube/terms/developer-policies
- YouTube IFrame API: https://developers.google.com/youtube/iframe_api_reference
- YouTube Terms: https://www.youtube.com/t/terms
- SQLite backup: https://www.sqlite.org/backup.html
- Whisper.cpp: https://github.com/ggml-org/whisper.cpp
- Faster Whisper: https://github.com/SYSTRAN/faster-whisper
- VieNeu-TTS: https://github.com/pnnbao97/VieNeu-TTS
- FFmpeg legal: https://ffmpeg.org/legal.html
- ONNX Runtime: https://onnxruntime.ai/
- yt-dlp: https://github.com/yt-dlp/yt-dlp (chỉ adapter nguồn hợp lệ)
- Electron Builder: https://www.electron.build/

## 19. Definition of Done — V1.0

Bản phát hành thực tế có bộ cài Windows/macOS tương thích, source sạch, dữ liệu lưu bền vững, UI sáng/tối, player và playlist hoạt động, download hợp lệ, offline AI dubbing tiếng Việt cho media được phép qua VideoDubber adapter đã kiểm thử, progressive playback trên profile đạt benchmark hoặc fallback rõ ràng, model manager, backup/restore, security validation, test report và license review. Không cam kết YouTube ad-block, download hoặc dubbing trực tiếp trên mọi video; không cam kết realtime với mọi cấu hình. Tên sản phẩm, stack, màu sắc, phân phase và các target benchmark là đề xuất thiết kế có thể điều chỉnh bằng ADR; chưa phải kết quả đo thực tế.
