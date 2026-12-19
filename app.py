import json, mimetypes, os, re, secrets, shutil, subprocess as sp, sys, tempfile, threading, time, urllib.parse, wave, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import providers

ROOT = Path(__file__).resolve().parent
WORK = ROOT / "workspace"
FOOTAGE = WORK / "footage"
BROLL = WORK / "broll"
REFS = WORK / "references"
CUSTOM_FX = WORK / "effects"
VOICE_FILE = WORK / "voiceover.wav"
EXPORTS = ROOT / "exports"
STYLES_FILE = ROOT / "src" / "styles.json"
FLAGS = sp.CREATE_NO_WINDOW if os.name == "nt" else 0
VIDEO_EXTS = {".mp4", ".mov", ".mkv", ".m4v", ".webm", ".avi"}

for d in (FOOTAGE, BROLL, REFS, CUSTOM_FX, EXPORTS):
    d.mkdir(parents=True, exist_ok=True)

FFMPEG = shutil.which("ffmpeg") or "ffmpeg"
FFPROBE = shutil.which("ffprobe") or "ffprobe"
YTDLP = shutil.which("yt-dlp") or "yt-dlp"
NODE = shutil.which("node") or "node"

lock = threading.RLock()
state = {"busy": False, "status": "Ready"}


def probe_duration(p: Path) -> float:
    try:
        out = sp.run(
            [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(p)],
            stdout=sp.PIPE, stderr=sp.PIPE, timeout=15, creationflags=FLAGS,
        ).stdout.decode("utf8", "replace").strip()
        return float(out) if out else 0.0
    except Exception:
        return 0.0


def list_clips():
    rows = []
    for folder, kind in ((FOOTAGE, "main"), (BROLL, "broll")):
        for p in sorted(folder.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True):
            if p.is_file() and p.suffix.lower() in VIDEO_EXTS:
                rows.append({"id": f"{kind}/{p.name}", "name": p.name, "kind": kind, "size": p.stat().st_size, "duration": round(probe_duration(p), 2)})
    return rows


def resolve_clip(cid: str):
    if "/" in cid:
        kind, fname = cid.split("/", 1)
        base = BROLL if kind == "broll" else FOOTAGE
        p = base / Path(fname).name
        if p.is_file():
            return p
    for base in (FOOTAGE, BROLL):
        p = base / Path(cid).name
        if p.is_file():
            return p
    return None


def list_custom_effects():
    rows = []
    for d in sorted(CUSTOM_FX.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True):
        ef = d / "effect.json"
        if d.is_dir() and ef.is_file():
            try:
                rows.append(json.loads(ef.read_text(encoding="utf8")))
            except Exception:
                pass
    return rows


def save_custom_effect(name: str, motion: str, note_txt: str, ts_str: str, clip_id: str = "", video_file: Path = None):
    safe_name = re.sub(r"[^\w -]", "", (name or "My Effect")).strip()[:36] or "My Effect"
    slug = re.sub(r"[^a-z0-9]+", "-", safe_name.lower()).strip("-") + "-" + secrets.token_hex(2)
    out_dir = CUSTOM_FX / slug
    out_dir.mkdir(parents=True, exist_ok=True)
    src_video = video_file if (video_file and video_file.is_file()) else (resolve_clip(clip_id) if clip_id else None)
    thumb_url = ""
    ts = _parse_ts(ts_str) or 1.0
    if src_video and src_video.is_file():
        dur = probe_duration(src_video)
        safe_ts = min(max(0.1, ts), max(0.1, dur - 0.2)) if dur > 0.3 else 0.0
        thumb = out_dir / "preview.jpg"
        try:
            sp.run(
                [FFMPEG, "-y", "-v", "error", "-ss", str(round(safe_ts, 2)), "-i", str(src_video), "-vframes", "1", "-vf", "scale=320:-2", str(thumb)],
                check=True, timeout=30, creationflags=FLAGS,
            )
            thumb_url = f"/api/effect-frame/{slug}/preview.jpg"
        except Exception:
            pass
    if video_file and video_file.is_file():
        video_file.unlink(missing_ok=True)
    allowed_motions = {"punch-zoom", "flash-cut", "whip-slide", "vignette-pop", "callout-badge", "stat-pop"}
    obj = {
        "id": slug,
        "name": safe_name,
        "motion": motion if motion in allowed_motions else "punch-zoom",
        "note": (note_txt or "").strip()[:160],
        "time": round(ts, 2),
        "thumb": thumb_url,
    }
    (out_dir / "effect.json").write_text(json.dumps(obj, indent=2), encoding="utf8")
    return obj


def list_styles():
    base = json.loads(STYLES_FILE.read_text(encoding="utf8"))
    for d in sorted(REFS.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True):
        sf = d / "style.json"
        if d.is_dir() and sf.is_file():
            try:
                base.append(json.loads(sf.read_text(encoding="utf8")))
            except Exception:
                pass
    return base


def _parse_ts(val: str):
    s = (val or "").strip()
    if not s:
        return None
    if re.fullmatch(r"\d+(?:\.\d+)?", s):
        return float(s)
    parts = s.split(":")
    if len(parts) == 2 and all(re.fullmatch(r"\d+(?:\.\d+)?", p) for p in parts):
        return float(parts[0]) * 60 + float(parts[1])
    if len(parts) == 3 and all(re.fullmatch(r"\d+(?:\.\d+)?", p) for p in parts):
        return float(parts[0]) * 3600 + float(parts[1]) * 60 + float(parts[2])
    return None


def study_reference(name: str, link: str, what_liked: str, ref_file: Path = None, ref_type: str = "reel", start_ts: str = "", end_ts: str = ""):
    safe_name = re.sub(r"[^\w -]", "", (name or "My Reference Style")).strip()[:36] or "My Reference Style"
    slug = re.sub(r"[^a-z0-9]+", "-", safe_name.lower()).strip("-") + "-" + secrets.token_hex(2)
    out_dir = REFS / slug
    out_dir.mkdir(parents=True, exist_ok=True)
    video_path = out_dir / "source.mp4"
    s_sec = _parse_ts(start_ts)
    e_sec = _parse_ts(end_ts)
    is_yt_long = ref_type == "youtube" or ("youtube.com/watch" in (link or "").lower() or "youtu.be/" in (link or "").lower())

    if ref_file and ref_file.is_file():
        shutil.move(str(ref_file), str(video_path))
    elif link:
        if not shutil.which("yt-dlp"):
            raise ValueError("Install yt-dlp (winget install yt-dlp.yt-dlp or brew install yt-dlp) to study links, or upload a saved video file.")
        cmd = [YTDLP, "-f", "mp4/bestvideo[ext=mp4][height<=720]+bestaudio[ext=m4a]/best[height<=720]/best", "--no-playlist"]
        if s_sec is not None or e_sec is not None:
            a = int(s_sec or 0)
            b = int(e_sec if e_sec and e_sec > a else a + 90)
            cmd += ["--download-sections", f"*{a}-{b}"]
        elif is_yt_long:
            cmd += ["--download-sections", "*0-90"]
        cmd += ["-o", str(video_path), link]
        sp.run(cmd, check=True, timeout=150, creationflags=FLAGS)
    else:
        raise ValueError("Paste a YouTube, Short, or Reel link — or choose a saved video file first.")

    dur = probe_duration(video_path)
    if dur < 1.0:
        raise ValueError("Could not read that reference video.")

    # Detect scene cuts via ffmpeg showinfo
    scan_dur = min(dur, 120)
    proc = sp.run(
        [FFMPEG, "-v", "info", "-i", str(video_path), "-t", str(scan_dur), "-vf", "select='gt(scene,0.28)',showinfo", "-f", "null", "-"],
        stdout=sp.PIPE, stderr=sp.PIPE, timeout=90, creationflags=FLAGS,
    )
    stderr = proc.stderr.decode("utf8", "replace")
    cuts = [round(float(m), 2) for m in re.findall(r"pts_time:([0-9.]+)", stderr) if 0.4 < float(m) < dur - 0.3][:24]
    avg = round(scan_dur / max(1, len(cuts) + 1), 2)

    # Extract 6 visual storyboard frames across the video
    frames = []
    count = 6
    for i in range(count):
        ts = round((i + 0.5) * min(dur, 90) / count, 2)
        fname = f"frame-{i+1}.jpg"
        sp.run(
            [FFMPEG, "-y", "-v", "error", "-ss", str(ts), "-i", str(video_path), "-vframes", "1", "-vf", "scale=360:-2", str(out_dir / fname)],
            check=True, timeout=30, creationflags=FLAGS,
        )
        frames.append({"file": fname, "time": ts, "url": f"/api/ref-frame/{slug}/{fname}"})

    # Clean up source video so other creators' footage is never kept around
    video_path.unlink(missing_ok=True)

    fmt_tag = "YouTube 16:9" if is_yt_long else ("Short 9:16" if ref_type == "short" else "Reel 9:16")
    style_obj = {
        "id": slug,
        "name": slug,
        "label": f"{safe_name} ({fmt_tag} · {avg}s pace)",
        "refType": "long" if is_yt_long else ("short" if ref_type == "short" else "reel"),
        "seconds": round(scan_dur, 1),
        "average": avg,
        "cuts": cuts if cuts else [round(avg * (i + 1), 1) for i in range(4) if avg * (i + 1) < dur],
        "zooms": cuts[::2][:6],
        "flashes": [],
        "whips": [],
        "hook": [0.35],
        "whatLiked": what_liked.strip()[:500],
        "sourceLink": link.strip()[:300],
        "frames": frames,
        "custom": True,
    }
    (out_dir / "style.json").write_text(json.dumps(style_obj, indent=2), encoding="utf8")
    return style_obj


def list_exports():
    rows = []
    for d in sorted(EXPORTS.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True):
        mp4 = d / "Reel.mp4"
        if d.is_dir() and mp4.is_file():
            rows.append({
                "id": d.name,
                "name": d.name,
                "size": mp4.stat().st_size,
                "fcpxml": (d / "Optional Resolve.fcpxml").is_file(),
            })
    return rows


def write_fcpxml(folder: Path, duration: float, has_voice: bool, wide: bool = False):
    frames = max(30, round(duration * 30))
    mp4_uri = (folder / "Reel.mp4").resolve().as_uri()
    w, h = (1920, 1080) if wide else (1080, 1920)
    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.9">
  <resources>
    <format id="r1" name="FFVideoFormat{w}x{h}p30" frameDuration="100/3000s" width="{w}" height="{h}"/>
    <asset id="r2" name="Reel" src="{mp4_uri}" start="0s" duration="{frames * 100}/3000s" hasVideo="1" hasAudio="{1 if has_voice else 0}" format="r1"/>
  </resources>
  <library>
    <event name="AI Video Studio">
      <project name="{folder.name}">
        <sequence format="r1" duration="{frames * 100}/3000s" tcStart="0s" tcFormat="NDF">
          <spine>
            <asset-clip name="Reel" ref="r2" offset="0s" duration="{frames * 100}/3000s"/>
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
"""
    (folder / "Optional Resolve.fcpxml").write_text(xml, encoding="utf8")


def run_build(job: dict):
    try:
        with lock:
            state["busy"] = True
            state["status"] = "Preparing clips..."
        clips = [p for p in (resolve_clip(str(n)) for n in job.get("clips", [])) if p]
        if not clips:
            clips = [p for folder in (FOOTAGE, BROLL) for p in sorted(folder.iterdir()) if p.is_file() and p.suffix.lower() in VIDEO_EXTS]
        if not clips:
            raise ValueError("Drop at least one video clip in Step 1 first.")

        title = re.sub(r"[^\w .()-]", "", str(job.get("title") or "My Reel"))[:44].strip(" .") or "My Reel"
        folder = EXPORTS / f"{title} {time.strftime('%Y-%m-%d %H-%M-%S')} {secrets.token_hex(2)}"
        folder.mkdir(parents=True, exist_ok=True)

        use_voice = bool(job.get("useVoice")) and VOICE_FILE.is_file()
        if use_voice:
            with wave.open(str(VOICE_FILE)) as w:
                duration = max(3.0, min(120.0, w.getnframes() / float(w.getframerate())))
        else:
            duration = providers._parse_duration(str(job.get("brief", "")), float(job.get("duration") or 12.0))
            duration = max(4.0, min(120.0, duration))

        raw_lines = [l.strip() for l in str(job.get("script", "")).splitlines() if l.strip()]
        timed_lines = []
        if raw_lines:
            step = duration / len(raw_lines)
            for idx, txt in enumerate(raw_lines):
                timed_lines.append({"start": round(idx * step, 2), "end": round((idx + 1) * step, 2), "text": txt})

        fmt = str(job.get("format") or "reel")
        wide = fmt == "long"
        scale_vf = (
            "fps=30,scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,setsar=1"
            if wide else
            "fps=30,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1"
        )
        with tempfile.TemporaryDirectory(dir=folder) as td:
            work = Path(td)
            assets = work / "assets"
            assets.mkdir(parents=True)
            footage_props = []
            for idx, src in enumerate(clips):
                with lock:
                    state["status"] = f"Normalising clip {idx + 1}/{len(clips)}..."
                dur = probe_duration(src)
                if dur < 0.4:
                    continue
                clip_len = min(dur - 0.05, max(2.0, duration))
                out_clip = assets / f"{idx}.mp4"
                sp.run(
                    [
                        FFMPEG, "-y", "-v", "error", "-i", str(src), "-t", f"{clip_len:.3f}", "-an",
                        "-vf", scale_vf,
                        "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", str(out_clip),
                    ],
                    check=True, creationflags=FLAGS,
                )
                footage_props.append({"src": f"{idx}.mp4", "start": 0, "end": round(clip_len, 2)})

            if not footage_props:
                raise ValueError("Could not read any of the selected video files.")

            style_obj = next((s for s in list_styles() if s["name"] == str(job.get("style") or "")), None)
            ref_notes = f"\nReference style notes: {style_obj.get('whatLiked','')}" if style_obj and style_obj.get("whatLiked") else ""
            want_txt = str(job.get("want") or "").strip()
            dont_txt = str(job.get("dontWant") or "").strip()
            full_prompt = "\n".join(x for x in [
                str(job.get("brief") or "").strip(),
                f"WANT: {want_txt}" if want_txt else "",
                f"AVOID: {dont_txt}" if dont_txt else "",
                ref_notes.strip(),
            ] if x)
            props = {
                "format": fmt,
                "style": str(job.get("style") or "coaching-cue"),
                "customProfile": style_obj if style_obj and style_obj.get("custom") else None,
                "footage": footage_props,
                "lines": timed_lines,
                "duration": round(duration, 2),
                "prompt": full_prompt,
                "autoEffects": bool(job.get("autoEffects", True)),
                "captions": bool(job.get("captions", True)),
                "brandName": str(job.get("brandName") or "STUDIO")[:24],
                "brandTagline": str(job.get("brandTagline") or "")[:48],
                "headerColor": str(job.get("headerColor") or "#FFFFFF"),
                "captionColor": str(job.get("captionColor") or "#A7D2F4"),
                "captionHighlightColor": str(job.get("captionHighlightColor") or "#FACC15"),
                "captionColorMode": str(job.get("captionColorMode") or "highlight"),
                "captionShadow": str(job.get("captionShadow") or "soft"),
                "captionOutline": str(job.get("captionOutline") or "thin"),
                "captionOutlineColor": str(job.get("captionOutlineColor") or "#000000"),
                "headerPosition": str(job.get("headerPosition") or "top"),
                "captionPosition": str(job.get("captionPosition") or "lower"),
                "visualColor": str(job.get("visualColor") or job.get("brandColor") or "#3078FF"),
                "transition": str(job.get("transition") or "cut"),
                "fontStyle": str(job.get("fontStyle") or "modern"),
                "customEffects": [
                    {"name": str(e.get("name", "")), "motion": str(e.get("motion", "punch-zoom")), "note": str(e.get("note", ""))}
                    for e in (job.get("customEffects") or [])
                    if isinstance(e, dict)
                ],
            }
            (work / "props.json").write_text(json.dumps(props, indent=2), encoding="utf8")

            with lock:
                state["status"] = "Rendering with Remotion..."
            sp.run([NODE, str(ROOT / "scripts" / "render.mjs"), str(work)], cwd=str(ROOT), check=True, creationflags=FLAGS)

            with lock:
                state["status"] = "Finalising MP4..."
            tmp_mp4 = folder / "Reel.tmp.mp4"
            if use_voice:
                sp.run(
                    [
                        FFMPEG, "-y", "-v", "error", "-i", str(work / "picture.mp4"), "-i", str(VOICE_FILE),
                        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                        "-t", f"{duration:.3f}", "-movflags", "+faststart", str(tmp_mp4),
                    ],
                    check=True, creationflags=FLAGS,
                )
            else:
                sp.run(
                    [FFMPEG, "-y", "-v", "error", "-i", str(work / "picture.mp4"), "-c:v", "copy", "-movflags", "+faststart", str(tmp_mp4)],
                    check=True, creationflags=FLAGS,
                )
            tmp_mp4.replace(folder / "Reel.mp4")
            write_fcpxml(folder, duration, use_voice, wide=wide)

        with lock:
            state["status"] = f"Ready · {folder.name}"
    except Exception as e:
        with lock:
            state["status"] = f"Error · {e}"
    finally:
        with lock:
            state["busy"] = False


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _json(self, obj, code=200):
        data = json.dumps(obj).encode("utf8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _stream(self, p: Path):
        if not p.is_file():
            return self._json({"error": "File not found"}, 404)
        size = p.stat().st_size
        start, end = 0, size - 1
        rng = self.headers.get("Range")
        if rng:
            m = re.fullmatch(r"bytes=(\d*)-(\d*)", rng)
            if m and m.group(1):
                start = int(m.group(1))
                if m.group(2):
                    end = min(end, int(m.group(2)))
        self.send_response(206 if rng else 200)
        self.send_header("Content-Type", mimetypes.guess_type(p.name)[0] or "video/mp4")
        self.send_header("Accept-Ranges", "bytes")
        if rng:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        length = end - start + 1
        self.send_header("Content-Length", str(length))
        self.end_headers()
        with p.open("rb") as f:
            f.seek(start)
            left = length
            while left > 0:
                chunk = f.read(min(left, 262144))
                if not chunk:
                    break
                self.wfile.write(chunk)
                left -= len(chunk)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/":
            html = (ROOT / "index.html").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return
        if path == "/api/state":
            return self._json({
                "busy": state["busy"],
                "status": state["status"],
                "models": providers.detect_models(),
                "aiSettings": providers.public_settings(),
                "styles": list_styles(),
                "customEffects": list_custom_effects(),
                "clips": list_clips(),
                "exports": list_exports(),
                "hasVoice": VOICE_FILE.is_file(),
            })
        if path.startswith("/api/ref-frame/"):
            parts = path[len("/api/ref-frame/"):].split("/")
            if len(parts) == 2:
                img = REFS / Path(parts[0]).name / Path(parts[1]).name
                if img.is_file() and img.suffix.lower() == ".jpg":
                    raw = img.read_bytes()
                    self.send_response(200)
                    self.send_header("Content-Type", "image/jpeg")
                    self.send_header("Content-Length", str(len(raw)))
                    self.end_headers()
                    self.wfile.write(raw)
                    return
            return self._json({"error": "Frame not found"}, 404)
        if path.startswith("/api/effect-frame/"):
            parts = path[len("/api/effect-frame/"):].split("/")
            if len(parts) == 2:
                img = CUSTOM_FX / Path(parts[0]).name / Path(parts[1]).name
                if img.is_file() and img.suffix.lower() == ".jpg":
                    raw = img.read_bytes()
                    self.send_response(200)
                    self.send_header("Content-Type", "image/jpeg")
                    self.send_header("Content-Length", str(len(raw)))
                    self.end_headers()
                    self.wfile.write(raw)
                    return
            return self._json({"error": "Frame not found"}, 404)
        if path.startswith("/api/video/"):
            name = urllib.parse.unquote(path[len("/api/video/"):])
            return self._stream(EXPORTS / Path(name).name / "Reel.mp4")
        self._json({"error": "Not found"}, 404)

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length) if length else b""

        if path == "/api/upload":
            raw_name = urllib.parse.unquote(self.headers.get("X-File-Name", "clip.mp4"))
            kind = "broll" if self.headers.get("X-Clip-Kind") == "broll" else "main"
            safe = re.sub(r"[^\w .()-]", "_", Path(raw_name).name)[:100] or "clip.mp4"
            if Path(safe).suffix.lower() not in VIDEO_EXTS:
                return self._json({"error": "Upload an MP4, MOV, MKV, or WebM video."}, 400)
            dest = (BROLL if kind == "broll" else FOOTAGE) / safe
            dest.write_bytes(body)
            return self._json({"ok": True, "id": f"{kind}/{safe}", "name": safe, "kind": kind})

        if path == "/api/voice":
            tmp = WORK / "voice.tmp"
            tmp.write_bytes(body)
            sp.run([FFMPEG, "-y", "-v", "error", "-i", str(tmp), "-vn", "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le", str(VOICE_FILE)], check=True, creationflags=FLAGS)
            tmp.unlink(missing_ok=True)
            return self._json({"ok": True})

        if path == "/api/study-file":
            tmp = WORK / f"ref-{secrets.token_hex(4)}.mp4"
            tmp.write_bytes(body)
            name = urllib.parse.unquote(self.headers.get("X-Style-Name", "My Reference"))
            liked = urllib.parse.unquote(self.headers.get("X-What-Liked", ""))
            ref_type = urllib.parse.unquote(self.headers.get("X-Ref-Type", "reel"))
            try:
                return self._json(study_reference(name, "", liked, ref_file=tmp, ref_type=ref_type))
            except Exception as e:
                tmp.unlink(missing_ok=True)
                return self._json({"error": str(e)}, 400)

        if path == "/api/save-effect-file":
            tmp = WORK / f"fx-{secrets.token_hex(4)}.mp4"
            tmp.write_bytes(body)
            name = urllib.parse.unquote(self.headers.get("X-Effect-Name", "My Effect"))
            motion = urllib.parse.unquote(self.headers.get("X-Effect-Motion", "punch-zoom"))
            note_txt = urllib.parse.unquote(self.headers.get("X-Effect-Note", ""))
            ts_str = urllib.parse.unquote(self.headers.get("X-Effect-Time", "1"))
            try:
                return self._json(save_custom_effect(name, motion, note_txt, ts_str, video_file=tmp))
            except Exception as e:
                tmp.unlink(missing_ok=True)
                return self._json({"error": str(e)}, 400)

        data = json.loads(body.decode("utf8")) if body else {}
        if path == "/api/save-effect":
            try:
                return self._json(save_custom_effect(
                    data.get("name", ""), data.get("motion", "punch-zoom"),
                    data.get("note", ""), data.get("time", "1"), clip_id=data.get("clipId", ""),
                ))
            except Exception as e:
                return self._json({"error": str(e)}, 400)
        if path == "/api/delete-effect":
            slug = Path(str(data.get("id", ""))).name
            target = CUSTOM_FX / slug
            if slug and target.is_dir():
                shutil.rmtree(target, ignore_errors=True)
            return self._json({"ok": True})
        if path == "/api/study-link":
            try:
                return self._json(study_reference(
                    data.get("name", ""),
                    data.get("link", ""),
                    data.get("whatLiked", ""),
                    ref_type=data.get("refType", "reel"),
                    start_ts=data.get("startTs", ""),
                    end_ts=data.get("endTs", ""),
                ))
            except Exception as e:
                return self._json({"error": str(e)}, 400)
        if path == "/api/ai-settings":
            return self._json({"ok": True, "aiSettings": providers.save_settings(data), "models": providers.detect_models()})
        if path == "/api/plan":
            return self._json(providers.plan_edit(
                data.get("model", "builtin"),
                data.get("brief", ""),
                data.get("script", ""),
                data.get("want", ""),
                data.get("dontWant", ""),
                data.get("voiceScript", ""),
                bool(data.get("force", False)),
                clips=list_clips(),
            ))
        if path == "/api/open-exports":
            if os.name == "nt":
                os.startfile(str(EXPORTS))
            elif sys.platform == "darwin":
                sp.Popen(["open", str(EXPORTS)])
            else:
                sp.Popen(["xdg-open", str(EXPORTS)])
            return self._json({"ok": True})
        if path == "/api/build":
            if state["busy"]:
                return self._json({"error": "A render is already running."}, 409)
            threading.Thread(target=run_build, args=(data,), daemon=True).start()
            return self._json({"ok": True})
        self._json({"error": "Unknown route"}, 404)


def main():
    port = int(os.environ.get("PORT", "4850"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    url = f"http://127.0.0.1:{port}/"
    print(f"AI Video Studio running at {url}", flush=True)
    if "--no-open" not in sys.argv:
        webbrowser.open(url)
    server.serve_forever()


if __name__ == "__main__":
    import sys
    main()
