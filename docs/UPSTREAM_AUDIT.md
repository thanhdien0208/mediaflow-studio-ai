# VideoDubber backend cho AI Dubbing

Ngày kiểm tra 03/12/2026. Phiên bản thử nghiệm MediaFlow 0.2.0.

## Quyết định

Dùng `v0.28.1` tại commit `5e4b520355a5540b3516a5e219af4607fafde54b`. Bước cài đặt chỉ checkout hai worker cùng tài liệu gốc. Mã UI, Tauri, orchestrator mạng và bộ cài upstream nằm ngoài adapter. Nguồn chính thức: [commit VideoDubber](https://github.com/codertapsu/multilingual-dubbed-video/tree/5e4b520355a5540b3516a5e219af4607fafde54b), [license MIT](https://github.com/codertapsu/multilingual-dubbed-video/blob/5e4b520355a5540b3516a5e219af4607fafde54b/LICENSE), [NOTICE](https://github.com/codertapsu/multilingual-dubbed-video/blob/5e4b520355a5540b3516a5e219af4607fafde54b/NOTICE.md).

| Upstream | Cách dùng |
|---|---|
| `workers/translation-worker/app/providers.py` | Gọi trực tiếp `ArgosBackend.translate` cho EN→VI. MiniSBD đã seed trước. |
| `workers/tts-engine-neural/vd_tts_engine/engine.py` | Gọi `VieNeuEngine.synth` trên CPU. Gọi trực tiếp tránh cơ chế silent WAV fallback của route upstream trong `app.py`. |
| `packages/node-orchestrator/src/engines/uvRequirements.ts` | Pin VieNeu CPU 3.0.5, ORT 1.31.1, HF Hub 2.4.0. Toàn bộ môi trường Windows x64 đã chạy được được lưu trong lock. |
| `workers/stt-worker` và `workers/media-worker` | Ứng viên tiếp theo cho nhận giọng và xử lý media. Giai đoạn này dùng phụ đề do người dùng chọn và FFmpeg hệ thống khi xuất MP4. |

App truyền đường dẫn được cấp bởi hộp thoại và tùy chọn ngôn ngữ qua JSON-lines trên stdio. Worker không mở cổng. Khi chạy job, HF sử dụng cache offline và Python từ chối các thao tác kết nối/DNS của socket. Bước tải model chạy riêng, kiểm tra digest và chỉ lấy các tệp đã liệt kê. Gói Argos loại bỏ checkpoint pickle của bộ tách câu Stanza và dùng MiniSBD ONNX thay thế.

## Tài sản và phân phối

- VieNeu-TTS v3 Turbo ONNX và MOSS Nano ONNX dùng snapshot cố định trong `provision.py`; model cards ghi Apache-2.0. [VieNeu](https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Turbo) · [MOSS](https://huggingface.co/OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX).
- Argos EN→VI 1.9 được tải từ [Argos Package Index](https://github.com/argosopentech/argospm-index). README trong gói ghi model OPUS gốc CC BY 4.0 và attribution Jörg Tiedemann, Santhosh Thottingal. MiniSBD English lấy từ [release 0.0.1](https://github.com/LibreTranslate/MiniSBD/releases/tag/v0.0.1). Installer MediaFlow chỉ mang adapter. Các model và thành phần phụ thuộc cài riêng.
- FFmpeg/FFprobe thử nghiệm lấy từ môi trường Windows đang có. Trước khi đóng gói runtime cần kiểm tra license theo build tương ứng và nghĩa vụ phân phối. [FFmpeg](https://ffmpeg.org/legal.html).

## Bằng chứng và giới hạn

- Python 3.12.16, Windows x64. Fixture EN→VI 2 đoạn hoàn tất với WAV PCM mono 48 kHz dài 11 giây và SRT UTF-8 hai câu tiếng Việt. Ghép với video H.264 thử nghiệm 12 giây ra MP4 H.264/AAC dài 12 giây. Chạy trên cửa sổ bản đóng gói từ Chọn phụ đề đến Xuất MP4. Xác minh tệp xuất bằng FFprobe.
- Mỗi lần một job. Tiến độ, hủy, nghe thử và xuất tệp có trong AI Studio. Kết quả được tạo trong dữ liệu app và có thể lưu ra đường dẫn do người dùng chọn. Danh sách tác vụ hiện thuộc phiên đang chạy.
- Bản thử nghiệm giữ MediaFlow Studio AI và đường dẫn dữ liệu hiện có. Chưa có ASR, lập lịch progressive, timeline chỉnh từng câu, cache/recovery cấp job hoặc nhà quản lý model tích hợp vào bộ cài. Chưa đo RTF trên mẫu dài, thử trên macOS hoặc chứng nhận bản V1.
