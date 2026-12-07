import tempfile
from pathlib import Path
import unittest

from worker import parse, timestamp


class SubtitleTests(unittest.TestCase):
    def read(self, content):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / "input"
            source.write_text(content, encoding="utf-8")
            return parse(source)

    def test_srt_normalizes_markup(self):
        self.assertEqual(self.read("\ufeff1\n00:00:01,250 --> 00:00:03,050\n<i>Hello &amp; welcome</i>\n"),
                         [(1250, 3050, "Hello & welcome")])
        self.assertEqual(timestamp(3050), "00:00:03,050")

    def test_vtt_handles_cue_settings_and_note(self):
        self.assertEqual(self.read("WEBVTT\n\nNOTE ignored\n\nclip-1\n00:01.000 --> 00:02.000 align:start\nXin chào"),
                         [(1000, 2000, "Xin chào")])

    def test_rejects_overlap_and_invalid_time(self):
        with self.assertRaisesRegex(ValueError, "chồng"):
            self.read("00:00.000 --> 00:02.000\nFirst\n\n00:01.000 --> 00:03.000\nSecond")
        with self.assertRaisesRegex(ValueError, "mốc thời gian"):
            self.read("00:01.000 --> 00:00.000\nBackwards")
