"""Optional private video service. It never receives a Telegram token or chat ID."""
import hmac
import json
import os
import re
import secrets
import shutil
import signal
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

SECRET = os.getenv("MEDIA_SECRET", "")
ROOT = Path(tempfile.mkdtemp(prefix="media-"))
LOCK = threading.Lock()
JOBS = {}
MAX = 50_000_000  # Larger videos use validated byte ranges and a Bot API upload.
CAPS = (360, 480, 720, 1080)
TTL = 600
URL = re.compile(
    r"https://www\.(?:youtube\.com/watch\?v=[a-zA-Z0-9_-]{11}"
    r"|instagram\.com/(?:p|reel|tv)/[a-zA-Z0-9_-]{4,32}/"
    r"|facebook\.com/(?:watch/\?v=[0-9]{4,25}|(?:reel|[a-zA-Z0-9_.]+/videos)/[0-9]{4,25}/))"
)
MEDIA = re.compile(r"/m/([a-f0-9]{48})\.mp4")


def valid(url, cap):
    return (isinstance(url, str) and len(url) < 180 and URL.fullmatch(url)
            and type(cap) is int and cap in CAPS)


def arguments(url, cap):
    if not valid(url, cap):
        raise ValueError("Invalid public post URL or quality")
    # The short edge sets the quality for vertical and horizontal clips.
    # A combined file has the full budget. Reserve space for up to 5 MB
    # of AAC plus MP4 overhead when merging separate tracks.
    combined = "b[ext=mp4][protocol=https]"
    video = "bv[ext=mp4][vcodec^=avc1][protocol=https]"
    audio = "+ba[ext=m4a][acodec^=mp4a][protocol=https][filesize<=?5000000]"
    choices = []
    for unknown in ("", "?"):
        for axis in ("height", "width"):
            dimensions = f"[{axis}<={cap}]"
            single = combined + dimensions + f"[filesize<={unknown}{MAX}]"
            tracks = video + dimensions + f"[filesize<={unknown}{MAX - 5_500_000}]" + audio
            choices.extend([tracks, single] if cap > 360 else [single, tracks])
    filters = "!is_live & !has_drm & age_limit<=?0 & availability=?public"
    if "youtube.com/" in url:
        filters = "!is_live & !has_drm & age_limit=0 & availability=public"
    return [
        "yt-dlp", "--ignore-config", "--no-cache-dir", "--no-playlist", "--playlist-items", "1",
        "--no-progress", "--no-warnings", "--quiet", "--socket-timeout", "12",
        "--retries", "1", "--fragment-retries", "1", "--extractor-retries", "1",
        "--js-runtimes", "node", "--match-filters", filters, "--max-filesize", str(MAX),
        "--merge-output-format", "mp4", "--format", "/".join(choices),
        "--output", "clip.%(ext)s", "--", url
    ]


def execute(args, folder):
    # Do not pass service credentials to subprocesses. Bound total time & scratch use.
    env = {"PATH": os.environ["PATH"], "HOME": str(folder), "LANG": "C.UTF-8"}
    proc = subprocess.Popen(args, cwd=folder, env=env, start_new_session=True,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
    end = time.monotonic() + 115
    try:
        while proc.poll() is None:
            if time.monotonic() > end:
                return "service"
            files = list(folder.glob("*"))
            for file in files:
                try:
                    if file.stat().st_size > MAX:
                        return "big"
                except FileNotFoundError:  # FFmpeg or yt-dlp renamed a completed part.
                    continue
            time.sleep(0.25)
        return None if proc.returncode == 0 else "missing"
    finally:
        if proc.poll() is None:
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        proc.wait()


def inspect_media(path, cap):
    if not path.is_file():
        return {"error": "missing"}
    length = path.stat().st_size
    if not 0 < length <= MAX:
        return {"error": "big"}
    raw = subprocess.check_output(
        ["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-show_entries",
         "stream=codec_type,width,height", "-of", "json", str(path)], timeout=10,
        stderr=subprocess.DEVNULL)
    streams = json.loads(raw)["streams"]
    video = next((s for s in streams if s["codec_type"] == "video"), None)
    if not video or not any(s["codec_type"] == "audio" for s in streams):
        return {"error": "missing"}
    quality = min(video["width"], video["height"])
    if not 0 < quality <= cap:
        return {"error": "missing"}
    return {"ready": True, "quality": quality, "bytes": length}


def run(key, url, cap):
    path = ROOT / key
    try:
        path.mkdir(mode=0o700)
        err = execute(arguments(url, cap), path)
        result = {"error": err} if err else inspect_media(path / "clip.mp4", cap)
    except Exception:
        result = {"error": "service"}
    if not result.get("ready"):
        shutil.rmtree(path, ignore_errors=True)
    with LOCK:
        JOBS[key] = (time.monotonic() + TTL, result)


def sweep():
    with LOCK:
        expired = [k for k, (end, _) in JOBS.items() if end < time.monotonic()]
        for k in expired:
            del JOBS[k]
    for k in expired:
        shutil.rmtree(ROOT / k, ignore_errors=True)


def cleanup():
    while True:
        time.sleep(25)
        sweep()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # The file URL is a short-lived bearer capability.

    def reply(self, data, status=200):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_POST(self):
        if not SECRET or not hmac.compare_digest(self.headers.get("Authorization", "").encode(),
                                                  ("Bearer " + SECRET).encode()):
            return self.reply({}, 401)
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if not 1 <= n <= 1024:
                raise ValueError()
            body = json.loads(self.rfile.read(n))
            if not isinstance(body, dict):
                raise ValueError()
        except ValueError:
            return self.reply({}, 400)
        sweep()
        if self.path == "/status":
            key = body.get("job")
            if not isinstance(key, str) or not re.fullmatch(r"[a-f0-9]{48}", key):
                return self.reply({}, 400)
            with LOCK:
                job = JOBS.get(key)
            return self.reply({"job": key, **job[1]} if job else {"error": "gone"})
        if self.path != "/jobs":
            return self.reply({}, 404)
        url, cap = body.get("url"), body.get("cap")
        if not valid(url, cap):
            return self.reply({}, 400)
        with LOCK:
            busy = len(JOBS) >= 8 or any(not j for _, j in JOBS.values())
            if not busy:
                key = secrets.token_hex(24)
                JOBS[key] = (time.monotonic() + TTL, {})
        if busy:
            return self.reply({"error": "slow"}, 429)
        threading.Thread(target=run, args=(key, url, cap), daemon=True).start()
        self.reply({"job": key, "ready": False}, 202)

    def do_GET(self):
        if self.path == "/health":
            return self.reply({"ok": True})
        m = MEDIA.fullmatch(self.path)
        if not m:
            return self.reply({}, 404)
        key = m.group(1)
        with LOCK:
            job = JOBS.get(key)
        if not job or job[0] < time.monotonic() or not job[1].get("ready"):
            return self.reply({}, 404)
        path = ROOT / key / "clip.mp4"
        try:
            stream = path.open("rb")
        except OSError:
            return self.reply({}, 404)
        length = job[1]["bytes"]
        with stream:
            start, end = 0, length - 1
            part = self.headers.get("Range")
            if part:
                match = re.fullmatch(r"bytes=([0-9]{1,9})-([0-9]{0,9})", part)
                if not match:
                    return self.reply({}, 416)
                start = int(match[1])
                end = min(end, int(match[2] or end))
                if start > end:
                    return self.reply({}, 416)
            self.send_response(206 if part else 200)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Cache-Control", "private, no-store")
            self.send_header("Content-Length", str(end-start+1))
            self.send_header("Accept-Ranges", "bytes")
            if part:
                self.send_header("Content-Range", f"bytes {start}-{end}/{length}")
            self.end_headers()
            if self.command == "HEAD":
                return
            stream.seek(start)
            left = end - start + 1
            while left:
                chunk = stream.read(min(left, 65536))
                if not chunk:
                    return
                self.wfile.write(chunk)
                left -= len(chunk)

    do_HEAD = do_GET


if __name__ == "__main__":
    if not re.fullmatch(r"[a-zA-Z0-9_+/-]{32,128}={0,2}", SECRET):
        raise SystemExit("Set MEDIA_SECRET to a new random value, 32-128 base64 or URL-safe characters.")
    threading.Thread(target=cleanup, daemon=True).start()
    ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", "10000"))), Handler).serve_forever()
