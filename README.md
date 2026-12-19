# AI Video Studio

A local-first, zero-subscription AI video studio for **Instagram Reels (9:16)**, **YouTube Shorts (9:16)**, and **YouTube Long-Form (16:9)** — powered by **Remotion**, **ffmpeg**, and **whichever AI model you already have installed** (Ollama, Claude Code, Codex / ChatGPT, Gemini CLI, or the built-in offline planner).

## What it does
- **Step 1 · Main Clips + Extra B-Roll & AI Auto-Pick:** Drop in your main clips and extra B-roll, tick what you want, or let the AI pick the best matching clips for your script. Clips are normalised cleanly to steady 30fps `1080×1920` or `1920×1080`.
- **Step 2 · Prompt, Script, Voiceover & Brand:**
  - Tell it what you **DO want** and **DON'T want**.
  - Auto-write both **on-screen captions** and a **spoken voiceover script** (or paste your own) and **record voiceover right in the browser** or upload an audio file.
  - Pick your **Font**, **5 Colours** (Headers, Captions, Highlight, Outline, Visuals), **Caption Colour Mode** (Single, Active Word Highlight, Multi-Colour Pop), **Drop Shadows**, **Outlines**, and **Clip Transitions** (*Punch Zoom*, *Hard Cut*, *Smooth Fade*, *Flash*, *Slide Push*, *Whip Pan*).
- **Step 3 · Pick a Look, Reference Analyser & Individual Effects:**
  - Paste any **YouTube video**, **YouTube Short**, or **Instagram Reel / TikTok** link (with optional start/end timestamps) or upload a video, say what you like about it, inspect its **6-frame visual storyboard**, and save/blend styles in 1 click.
  - Extract and save **individual reusable effects** from any timestamp in your own videos.
- **Step 4 & 5 · Build, Watch & Re-Edit:** Renders a ready-to-post `Reel.mp4` plus an optional **DaVinci Resolve `.fcpxml`** timeline, with a plain-English **Fix it & remake** loop.

## Requirements
- **Node.js 20+** — Windows: `winget install OpenJS.NodeJS.LTS` · Mac: `brew install node`
- **Python 3.10+** — Windows: `winget install Python.Python.3.12` · Mac: `brew install python`
- **ffmpeg & ffprobe** — Windows: `winget install Gyan.FFmpeg` · Mac: `brew install ffmpeg`
- *(Optional, for studying YouTube/Reel links)* **yt-dlp** — Windows: `winget install yt-dlp.yt-dlp` · Mac: `brew install yt-dlp`
- *(Optional)* Any AI you already use: [Ollama](https://ollama.com), Claude Code, Codex, or Gemini CLI. Works offline even with no AI installed.

## Quick start

### Windows
1. Download or clone this repo.
2. Double-click **`Start Studio.cmd`** — on first run it installs dependencies automatically, then opens AI Video Studio in your browser.

### macOS
1. Install requirements once: `brew install node python ffmpeg yt-dlp`
2. Double-click **`Start Studio.command`** (first time: right-click → Open, or run `chmod +x "Start Studio.command" && ./"Start Studio.command"` in Terminal).

### Manual start (Windows / macOS / Linux)
```bash
npm install
python3 app.py
```

## License
MIT
