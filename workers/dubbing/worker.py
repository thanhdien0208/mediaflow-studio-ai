"""MediaFlow batch adapter for pinned VideoDubber workers. Input and events use stdio."""
from html import unescape
import contextlib
import json
import os
from pathlib import Path
import re
import sys
import wave

RATE = 48000
MAX_SUBTITLE_BYTES = 1024 * 1024
MAX_DURATION_MS = 30 * 60_000
TIMING = re.compile(r"^((?:\d{2}:)?\d{2}:\d{2}[,.]\d{3})\s+-->\s+"
                    r"((?:\d{2}:)?\d{2}:\d{2}[,.]\d{3})(?:\s+.*)?$")


def ms(value):
    clock, fraction = value.replace(",", ".").split(".")
    parts = [int(part) for part in clock.split(":")]
    if any(number >= 60 for number in parts[-2:]):
        raise ValueError("Mốc phút hoặc giây trong phụ đề không hợp lệ.")
    seconds = 0
    for number in parts:
        seconds = seconds * 60 + number
    return seconds * 1000 + int(fraction)


def timestamp(value):
    return f"{value // 3600000:02}:{value // 60000 % 60:02}:{value // 1000 % 60:02},{value % 1000:03}"


def parse(path):
    with path.open("rb") as source:
        raw = source.read(MAX_SUBTITLE_BYTES + 1)
    if len(raw) > MAX_SUBTITLE_BYTES:
        raise ValueError("Phụ đề vượt giới hạn 1 MB.")
    text = raw.decode("utf-8-sig").replace("\r\n", "\n").replace("\r", "\n")
    if not text.strip():
        raise ValueError("Phụ đề rỗng.")
    cues = []
    for block in re.split(r"\n[ \t]*\n", text.strip()):
        if not block.strip():
            continue
        lines = block.strip().splitlines()
        if lines[0].split(maxsplit=1)[0] in ("WEBVTT", "NOTE", "STYLE", "REGION"):
            if not any("-->" in line for line in lines) or not lines[0].startswith("WEBVTT"):
                continue
            lines = lines[1:]
        time_index = 0 if "-->" in lines[0] else 1
        match = TIMING.fullmatch(lines[time_index].strip()) if time_index < len(lines) else None
        if not match:
            raise ValueError(f"Mốc thời gian không hợp lệ ở đoạn {len(cues) + 1}.")
        start, end = map(ms, match.groups())
        words = " ".join(unescape(re.sub(r"<[^>]*>", "", line)) for line in lines[time_index + 1:])
        words = " ".join(words.split())
        if not words:
            continue
        if len(words) > 320 or end <= start or end > MAX_DURATION_MS:
            raise ValueError(f"Đoạn {len(cues) + 1} vượt giới hạn độ dài hoặc sai mốc thời gian.")
        if cues and start < cues[-1][1]:
            raise ValueError(f"Đoạn {len(cues) + 1} chồng mốc thời gian. Hãy chỉnh phụ đề nguồn và chạy lại.")
        cues.append((start, end, words))
    if not 0 < len(cues) <= 1000:
        raise ValueError("Cần phụ đề có từ 1 đến 1.000 đoạn thoại.")
    return cues


def silent(output, frames):
    while frames:
        count = min(frames, RATE)
        output.writeframesraw(bytes(count * 2))
        frames -= count


def offline(event, _args):
    if event in ("socket.connect", "socket.getaddrinfo", "socket.gethostbyname", "socket.sendto"):
        raise RuntimeError("Chặn truy cập mạng trong tác vụ dubbing local.")


def run(runtime, work, subtitles, language, emit, voice_id=None):
    cues = parse(subtitles)
    os.environ["XDG_DATA_HOME"] = str(runtime / "local-data")
    os.environ["XDG_CONFIG_HOME"] = str(runtime / "local-config")
    os.environ["XDG_CACHE_HOME"] = str(runtime / "local-cache")
    os.environ["ARGOS_PACKAGES_DIR"] = str(runtime / "argos")
    os.environ["ARGOS_CHUNK_TYPE"] = "MINISBD"
    os.environ["HF_HUB_CACHE"] = str(runtime / "hub")
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["HF_HUB_DISABLE_SHARED_BLOBS"] = "1"
    os.environ["VIENEU_DEVICE"] = "cpu"
    os.environ["VIENEU_VARIANT"] = "v3"
    sys.path[:0] = [str(runtime / "upstream" / "workers" / name) for name in
                    ("translation-worker", "tts-engine-neural")]
    sys.addaudithook(offline)
    from app.providers import ArgosBackend
    from vd_tts_engine.engine import VieNeuEngine
    from vd_tts_engine.voices import V3_VOICES
    from array import array
    from tempfile import TemporaryDirectory

    emit(stage="translating", progress=0)
    translator = ArgosBackend() if language == "en" else None
    texts = []
    for index, (_, _, source) in enumerate(cues):
        result = translator.translate(source, "en", "vi").strip() if translator else source
        if not result:
            raise ValueError(f"Đoạn {index + 1} có bản dịch rỗng.")
        texts.append(result)
        emit(stage="translating", progress=int(25 * (index + 1) / len(cues)))
    work.mkdir(parents=True, exist_ok=True)
    if voice_id is not None and not any(voice.id == voice_id for voice in V3_VOICES):
        raise ValueError("Giọng VieNeu không khả dụng.")

    class StrictVoiceEngine(VieNeuEngine):
        def _infer(self, text, voice):
            # The pinned upstream engine retries with the default voice.
            # A failed explicit preset must fail the job instead.
            return self._backend.infer(text, voice=voice.sdk_name)

    engine = StrictVoiceEngine() if voice_id is not None else VieNeuEngine()
    emit(stage="synthesizing", progress=25)
    engine.warmup()
    warnings = 0
    with TemporaryDirectory(dir=work) as scratch, wave.open(str(work / "dub.wav"), "wb") as output:
        output.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        cursor = 0
        for index, (start, end, _) in enumerate(cues):
            clip = Path(scratch) / "clip.wav"
            engine.synth(texts[index], str(clip), voice_id, 1.0)
            with wave.open(str(clip), "rb") as source:
                if (source.getnchannels(), source.getsampwidth(), source.getframerate()) != (1, 2, RATE):
                    raise ValueError("VieNeu trả WAV không đúng định dạng PCM mono 48 kHz.")
                if source.getnframes() > RATE * 90:
                    raise ValueError(f"Đoạn {index + 1} trả audio dài bất thường.")
                audio = source.readframes(source.getnframes())
            samples = array("h", audio)
            if not samples or not any(abs(value) >= 32 for value in samples):
                raise ValueError(f"VieNeu trả audio rỗng hoặc im lặng tại đoạn {index + 1}.")
            frame = start * 48
            if frame < cursor:
                warnings += 1
                frame = cursor
            if frame + len(samples) > end * 48 and frame == start * 48:
                warnings += 1
            silent(output, frame - cursor)
            output.writeframesraw(audio)
            cursor = frame + len(samples)
            if cursor > RATE * MAX_DURATION_MS // 1000:
                raise ValueError("Bản lồng tiếng vượt giới hạn 30 phút.")
            emit(stage="synthesizing", progress=25 + int(70 * (index + 1) / len(cues)))
        silent(output, max(0, cues[-1][1] * 48 - cursor))
    parts = [
        f"{index + 1}\n{timestamp(start)} --> {timestamp(end)}\n{text}\n"
        for index, ((start, end, _), text) in enumerate(zip(cues, texts))
    ]
    (work / "dub.vi.srt").write_text("\n".join(parts), encoding="utf-8")
    emit(stage="completed", progress=100, warnings=warnings)


if __name__ == "__main__":
    stream = sys.stdout

    def emit(**event):
        stream.write(json.dumps(event, ensure_ascii=True) + "\n")
        stream.flush()

    try:
        request = json.loads(sys.stdin.readline(65536))
        with contextlib.redirect_stdout(sys.stderr):
            run(Path(request["runtime"]), Path(request["work"]), Path(request["subtitles"]),
                request["language"], emit, request.get("voiceId"))
    except Exception as error:
        emit(stage="failed", error=str(error)[:400])
        raise SystemExit(1)
