"""Offline tests. Requires Python 3, FFmpeg and ffprobe."""
import http.client
import json
import shutil
import threading
import time
import unittest
from unittest.mock import patch

import app


class TestWorker(unittest.TestCase):
    def setUp(self):
        app.SECRET = "test" * 12
        app.JOBS.clear()

    def test_url_and_quality(self):
        url = "https://www.youtube.com/watch?v=abcdefghijk"
        cmd = app.arguments(url, 360)
        self.assertEqual(cmd[-1], url)
        self.assertIn("availability=public", cmd[cmd.index("--match-filters") + 1])
        for other in ["http://localhost/", "https://www.youtube.com.invalid/watch?v=abcdefghijk",
                      "https://www.youtube.com@host/watch?v=abcdefghijk", url + "&list=x", url + "\n"]:
            self.assertFalse(app.valid(other, 360))
        self.assertFalse(app.valid(url, 4000))

    def test_quality_and_budget(self):
        for cap in app.CAPS:
            cmd = app.arguments("https://www.youtube.com/watch?v=abcdefghijk", cap)
            self.assertEqual(cmd[cmd.index("--max-filesize") + 1], "50000000")
            fmt = cmd[cmd.index("--format") + 1]
            self.assertIn(f"[width<={cap}]", fmt)
            self.assertIn(f"[height<={cap}]", fmt)
            self.assertIn("filesize<=44500000", fmt)
            self.assertIn("filesize<=?50000000", fmt)
            self.assertTrue(fmt.startswith("b[" if cap == 360 else "bv["))

    def test_private_job(self):
        srv = app.ThreadingHTTPServer(("127.0.0.1", 0), app.Handler)
        thread = threading.Thread(target=srv.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(srv.server_close)
        self.addCleanup(srv.shutdown)

        def call(path, body=None, headers=None):
            c = http.client.HTTPConnection("127.0.0.1", srv.server_port, timeout=5)
            c.request("GET" if body is None else "POST", path,
                      None if body is None else json.dumps(body), headers or {})
            r = c.getresponse()
            data = r.read()
            c.close()
            return r.status, data

        payload = {"url": "https://www.youtube.com/watch?v=abcdefghijk", "cap": 360}
        auth = {"Authorization": "Bearer " + app.SECRET}
        self.assertEqual(call("/jobs", payload)[0], 401)
        self.assertEqual(call("/jobs", {"url": "http://localhost", "cap": 360}, auth)[0], 400)
        self.assertEqual(call("/health")[0], 200)

        execute = app.execute

        def fixture(cmd, folder):
            # Generate two separate streams and mux into an MP4. No network traffic.
            return execute(["ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                                "color=c=blue:s=320x180:d=0.5", "-f", "lavfi", "-i",
                                "anullsrc=d=0.5", "-c:v", "libx264", "-c:a", "aac", "clip.mp4"], folder)

        with patch.object(app, "execute", fixture):
            code, response = call("/jobs", payload, auth)
            self.assertEqual(code, 202)
            key = json.loads(response)["job"]
            for _ in range(80):
                status = json.loads(call("/status", {"job": key}, auth)[1])
                if status.get("ready") or status.get("error"):
                    break
                time.sleep(0.1)
        self.assertTrue(status.get("ready"), status)
        self.assertEqual(status["quality"], 180)
        path = "/m/" + key + ".mp4"
        code, body = call(path)
        self.assertEqual(code, 200)
        self.assertEqual(len(body), status["bytes"])
        self.assertEqual(call(path, headers={"Range": "bytes=4-7"}), (206, b"ftyp"))
        self.assertEqual(call(path, headers={"Range": "bytes=8-7"})[0], 416)
        self.assertEqual(call(path, headers={"Range": f"bytes={len(body)}-"})[0], 416)
        # Pad with a legal MP4 free box to test the exact boundary without
        # storing a large fixture or contacting a video site.
        movie = app.ROOT / key / "clip.mp4"
        with movie.open("ab") as f:
            f.write((app.MAX - len(body)).to_bytes(4, "big") + b"free")
            f.truncate(app.MAX)
        result = app.inspect_media(movie, 360)
        self.assertEqual(result.get("bytes"), 50_000_000)
        app.JOBS[key] = (time.monotonic() + 10, result)
        self.assertEqual(call(path, headers={"Range": "bytes=49999996-"}), (206, bytes(4)))
        app.JOBS[key] = (0, status)
        app.sweep()
        self.assertEqual(call(path)[0], 404)
        self.assertFalse((app.ROOT / key).exists())

    def test_size_guard(self):
        path = app.ROOT / "big.mp4"
        with path.open("wb") as f:
            f.truncate(app.MAX + 1)
        self.assertEqual(app.inspect_media(path, 720), {"error": "big"})
        path.unlink()


def tearDownModule():
    shutil.rmtree(app.ROOT, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
