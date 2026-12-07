"""Download and verify the assets used by the pinned CPU adapter."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha1, sha256
from pathlib import Path
from shutil import copyfileobj
from urllib.request import urlopen
from zipfile import ZipFile
import os
import sys

V3 = ("pnnbao-ump/VieNeu-TTS-v3-Turbo", "61b85e3d937fbbacb387714180e8182823512523", {
    "config.json": (1553, "aa9c4e4550e8b9cf06ee47ad16009ef9609c8928"),
    "tokenizer.json": (22412, "cb6b8a77f8b1e767356fc5926b5d6d89f757ef90"),
    "onnx/vieneu_acoustic_cached.onnx": (14305779, "df1995fea3831125e68f36491f0011e8975477446b3901a5d05b2d0bbf502132"),
    "onnx/vieneu_backbone_shared.data": (415319040, "6f28d66062bbd7a0b2c321cff7556baf416922de2b86400e8d1ef863dc91206f"),
    "onnx/vieneu_decode_step.onnx": (306134, "bedc379cea61ea5d616312750d95ad3924e055856662d19187a889a5edc24ceb"),
    "onnx/vieneu_prefill.onnx": (324499, "27f8b064f6b57b5448e95d095f1959588c005d614678045c2b97ecccf3b7a0f7"),
    "onnx/vieneu_v3_heads.npz": (25809928, "37c416aecea3880908812a2504f37487f0bc17bd31d67ce58e904ff89c269965"),
})
CODEC = ("OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX", "ceff0d0749bfb3fa2d61149794ec6feef0d1e1ae", {
    "moss_audio_tokenizer_decode_full.onnx": (681902, "0fbbafe3fd4afa2a019af5c5ced204af6e2d1db044fa40f021525d2aee95b4ac"),
    "moss_audio_tokenizer_decode_shared.data": (44198912, "e69d52e0f4e84ca27850557ee54face46632d3a5a16c89bd246c7c408466dcad"),
    "moss_audio_tokenizer_encode.data": (44507136, "aa751265b2bab2887eac224484546b194875aa7494b607115439b3dc6b228a2c"),
    "moss_audio_tokenizer_encode.onnx": (815775, "eadea4a645abdcf98714c7aead122ee2ce7da6e080f9f80b977cd1ca8e19473a"),
})
ARGOS = "86957101aa4099aa9a1a7492e41987d938d3cf0fdaf4fb684c0797a9d567dd16"
MINISBD = "6fa9f3a3b201687bd43e329b2b0736789efc97b37883b5b759b31988dca9f353"


def verified(path, digest, size=None):
    if not path.is_file() or (size is not None and path.stat().st_size != size):
        return False
    checksum = sha256()
    if len(digest) == 40:
        checksum = sha1(f"blob {size}\0".encode())
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            checksum.update(chunk)
    return checksum.hexdigest() == digest


def download(path, url, digest, size=None):
    if verified(path, digest, size):
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + ".part")
    for attempt in range(3):
        try:
            with urlopen(url, timeout=90) as source, part.open("wb") as output:
                copyfileobj(source, output, 1024 * 1024)
            if not verified(part, digest, size):
                raise ValueError(f"Checksum mismatch: {path.name}")
            os.replace(part, path)
            print(f"Verified {path.name}", flush=True)
            return
        except OSError:
            if attempt == 2:
                raise
        finally:
            part.unlink(missing_ok=True)


def install(runtime):
    with ThreadPoolExecutor(max_workers=4) as pool:
        pending = []
        for repo, revision, files in (V3, CODEC):
            root = runtime / "hub" / f"models--{repo.replace('/', '--')}"
            for name, (size, digest) in files.items():
                pending.append(pool.submit(download, root / "snapshots" / revision / name,
                                           f"https://huggingface.co/{repo}/resolve/{revision}/{name}", digest, size))
        archive = runtime / "translate-en_vi-1_9.argosmodel"
        pending.append(pool.submit(download, archive, "https://argos-net.com/v1/translate-en_vi-1_9.argosmodel", ARGOS))
        argos = runtime / "argos"
        model_dir = argos / "translate-en_vi-1_9"
        pending.append(pool.submit(download, model_dir / "minisbd/en.onnx",
                                   "https://github.com/LibreTranslate/MiniSBD/releases/download/v0.0.1/en.onnx", MINISBD))
        for task in pending:
            task.result()
    for repo, revision, _ in (V3, CODEC):
        refs = runtime / "hub" / f"models--{repo.replace('/', '--')}" / "refs"
        refs.mkdir(parents=True, exist_ok=True)
        (refs / "main").write_text(revision, encoding="ascii")
    with ZipFile(archive) as archive_file:
        for name in ("README.md", "metadata.json", "sentencepiece.model", "model/config.json",
                     "model/model.bin", "model/shared_vocabulary.json"):
            target = model_dir / name
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive_file.open(f"translate-en_vi-1_9/{name}") as source, target.open("wb") as output:
                copyfileobj(source, output)


if __name__ == "__main__":
    install(Path(sys.argv[1]).resolve())
