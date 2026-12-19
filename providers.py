import json, os, re, shutil, subprocess as sp, tempfile, urllib.request
from pathlib import Path

FLAGS = sp.CREATE_NO_WINDOW if os.name == "nt" else 0


def _find_claude():
    exe = shutil.which("claude")
    if exe:
        return exe
    if os.name == "nt":
        p = Path(os.environ.get("APPDATA", "")) / "npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe"
        if p.is_file():
            return str(p)
    return None


def _find_codex():
    exe = shutil.which("codex")
    if exe:
        return exe
    if os.name == "nt":
        ps = (
            "$p = (Get-Process -Name 'codex' -ErrorAction SilentlyContinue | Select-Object -First 1).Path; "
            "if (-not $p) { "
            "  $pkgs = Get-AppxPackage -Name 'OpenAI.Codex*' -ErrorAction SilentlyContinue; "
            "  foreach ($k in $pkgs) { "
            "    $c = Join-Path $k.InstallLocation 'app\\resources\\codex.exe'; "
            "    if (Test-Path -LiteralPath $c) { $p = $c; break } "
            "  } "
            "} "
            "if ($p) { Write-Output $p }"
        )
        try:
            out = sp.run(
                ["powershell.exe", "-NoProfile", "-Command", ps],
                stdout=sp.PIPE, stderr=sp.PIPE, timeout=6, creationflags=FLAGS,
            ).stdout.decode("utf8", "replace").strip()
            if out and Path(out).is_file():
                return out
        except Exception:
            pass
    return None


def _find_gemini():
    return shutil.which("gemini")


def _ollama_models():
    try:
        with urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=1.5) as f:
            return [m["name"] for m in json.load(f).get("models", []) if "cloud" not in m["name"].lower()]
    except Exception:
        return []


SETTINGS_FILE = Path(__file__).resolve().parent / "workspace" / "ai-settings.json"


def load_settings():
    if SETTINGS_FILE.is_file():
        try:
            return json.loads(SETTINGS_FILE.read_text(encoding="utf8"))
        except Exception:
            pass
    return {}


def save_settings(data: dict):
    SETTINGS_FILE.parent.mkdir(parents=True, exist_ok=True)
    cur = load_settings()
    for k in ("codexModel", "claudeModel", "geminiModel", "openaiKey", "anthropicKey", "grokKey"):
        if k in data:
            cur[k] = str(data[k] or "").strip()
    SETTINGS_FILE.write_text(json.dumps(cur, indent=2), encoding="utf8")
    return {k: (bool(v) if k.endswith("Key") else v) for k, v in cur.items()}


def public_settings():
    cur = load_settings()
    return {
        "codexModel": cur.get("codexModel", ""),
        "claudeModel": cur.get("claudeModel", ""),
        "geminiModel": cur.get("geminiModel", ""),
        "hasOpenaiKey": bool(cur.get("openaiKey")),
        "hasAnthropicKey": bool(cur.get("anthropicKey")),
        "hasGrokKey": bool(cur.get("grokKey")),
        "detected": {
            "ollama": len(_ollama_models()),
            "codex": bool(_find_codex()),
            "claude": bool(_find_claude()),
            "gemini": bool(_find_gemini()),
        },
    }


def detect_models():
    cfg = load_settings()
    models = []
    for m in _ollama_models():
        models.append({"id": f"ollama/{m}", "label": f"Local Ollama · {m}", "kind": "ollama"})
    if _find_codex():
        cm = cfg.get("codexModel", "").strip()
        if cm:
            models.append({"id": f"codex/{cm}", "label": f"ChatGPT / Codex · {cm}", "kind": "cli"})
        models.append({"id": "codex", "label": "ChatGPT / Codex · Latest (Signed-in)", "kind": "cli"})
    if _find_claude():
        clm = cfg.get("claudeModel", "").strip()
        if clm:
            models.append({"id": f"claude/{clm}", "label": f"Claude · {clm}", "kind": "cli"})
        models.append({"id": "claude/opus", "label": "Claude · Opus (Best quality)", "kind": "cli"})
        models.append({"id": "claude/sonnet", "label": "Claude · Sonnet (Fast & sharp)", "kind": "cli"})
        models.append({"id": "claude", "label": "Claude · Default (Signed-in)", "kind": "cli"})
    if _find_gemini():
        gm = cfg.get("geminiModel", "").strip()
        if gm:
            models.append({"id": f"gemini/{gm}", "label": f"Gemini · {gm}", "kind": "cli"})
        models.append({"id": "gemini", "label": "Gemini CLI · Default (Signed-in)", "kind": "cli"})
    if cfg.get("openaiKey"):
        models.append({"id": f"api-openai/{cfg.get('codexModel') or 'gpt-4.1'}", "label": f"OpenAI API · {cfg.get('codexModel') or 'gpt-4.1'}", "kind": "api"})
    if cfg.get("anthropicKey"):
        models.append({"id": f"api-anthropic/{cfg.get('claudeModel') or 'claude-opus-4-1'}", "label": f"Anthropic API · {cfg.get('claudeModel') or 'claude-opus-4-1'}", "kind": "api"})
    if cfg.get("grokKey"):
        models.append({"id": "api-grok/grok-3", "label": "xAI Grok API · grok-3", "kind": "api"})
    models.append({"id": "builtin", "label": "Built-in Smart Planner (Offline · No AI needed)", "kind": "builtin"})
    return models


def _parse_duration(text, fallback=15.0):
    m_sec = re.search(r"\b(\d{1,3})\s*(?:seconds?|secs?|s)\b", text, re.I)
    if m_sec:
        val = float(m_sec.group(1))
        if 4 <= val <= 120:
            return val
    m_min = re.search(r"\b([12])\s*(?:minutes?|mins?)\b", text, re.I)
    if m_min:
        return float(m_min.group(1)) * 60.0
    return fallback


def _pick_style(text):
    t = text.lower()
    if re.search(r"fast|hype|viral|punchy|checklist|quick", t):
        return "viral-fast"
    if re.search(r"youtube|explainer|chapter|breakdown|guide", t):
        return "explainer-clean"
    if re.search(r"story|journey|personal|day\s+\d", t):
        return "storytelling"
    return "coaching-cue"


def plan_edit(model_id, brief, script="", want="", dont_want="", voice_script="", force_ai=False, clips=None):
    brief = (brief or "").strip()
    script = (script or "").strip()
    want = (want or "").strip()
    dont_want = (dont_want or "").strip()
    voice_script = (voice_script or "").strip()
    clips = clips or []
    combined = "\n".join(x for x in [
        brief,
        f"DO WANT / MUST INCLUDE: {want}" if want else "",
        f"DO NOT WANT / STRICTLY AVOID: {dont_want}" if dont_want else "",
    ] if x).strip()
    target_dur = _parse_duration(combined + " " + script + " " + voice_script, 15.0)
    auto_style = _pick_style(combined + " " + script)
    valid_styles = ("coaching-cue", "viral-fast", "explainer-clean", "storytelling")
    valid_trans = ("cut", "zoom", "fade", "flash", "slide", "whip")
    valid_fx = [
        "ViralHookCard", "SplitVerdict", "StatOdometer", "FreezeCalloutHUD",
        "KineticHighlightBar", "CameraViewfinder", "RisingBarChart",
        "AngleGauge", "TierListCard", "PovBanner", "EndCardBrand",
    ]
    clip_ids = [c.get("id") for c in clips if isinstance(c, dict) and c.get("id")]

    if script and not force_ai:
        lines = [x.strip() for x in script.splitlines() if x.strip()]
        vo = voice_script or ". ".join(l.rstrip(".!?") for l in lines) + ("." if lines else "")
        return {
            "title": lines[0][:48] if lines else "My Reel", "lines": lines, "voiceScript": vo,
            "style": auto_style, "transition": "zoom", "effects": ["ViralHookCard", "KineticHighlightBar"],
            "clipOrder": clip_ids, "duration": target_dur, "usedModel": "manual",
        }

    if model_id == "builtin" or not combined:
        src_text = brief or voice_script or script
        parts = [s.strip() for s in re.split(r"[.!?\n]+", src_text) if s.strip() and not s.lower().startswith("selected effects:")][:6]
        if not parts:
            parts = ["Hook your viewer in the first 2 seconds", "Show the key adjustment clearly", "End on one actionable takeaway"]
        vo = voice_script or " ".join(p.rstrip(".!?") + "." for p in parts)
        return {
            "title": parts[0][:48], "lines": parts, "voiceScript": vo,
            "style": auto_style, "transition": "zoom", "effects": ["ViralHookCard", "KineticHighlightBar", "EndCardBrand"],
            "clipOrder": clip_ids, "duration": target_dur, "usedModel": "builtin",
        }

    clip_summary = "\n".join(f"- {c.get('id')} ({c.get('kind','main')}, {c.get('duration','?')}s)" for c in clips[:20]) if clips else "(no clips uploaded yet)"
    sys_prompt = (
        "You are an expert Remotion video editor and creative director. Return ONLY valid JSON with these exact keys:\n"
        '{"title":"short title","lines":["short caption 1","short caption 2",...],"voiceScript":"natural spoken voiceover script",'
        '"style":"coaching-cue|viral-fast|explainer-clean|storytelling",'
        '"transition":"zoom|cut|fade|flash|slide|whip",'
        '"effects":["ViralHookCard","SplitVerdict",...],'
        '"clipOrder":["main/clip1.mp4","broll/clip2.mp4",...]}\n'
        f"Available Remotion effects (pick 2-5 that genuinely fit the script, avoid any the user says they DO NOT want): {', '.join(valid_fx)}.\n"
        "Give 4 to 7 crisp on-screen lines and a smooth spoken voiceScript. Order clipOrder using ONLY exact clip IDs from the user's clip list (intercutting B-roll with Main clips where helpful). Natural human tone, no hashtags or emojis."
    )
    user_msg = (
        f"PROMPT:\n{combined}\n\nAVAILABLE CLIPS:\n{clip_summary}"
        + (f"\n\nEXISTING SCRIPT/NOTES TO REFINE:\n{script or voice_script}" if (script or voice_script) else "")
    )
    raw = ""
    try:
        if model_id.startswith("ollama/"):
            m = model_id.split("/", 1)[1]
            body = json.dumps({
                "model": m,
                "stream": False,
                "format": "json",
                "messages": [{"role": "system", "content": sys_prompt}, {"role": "user", "content": user_msg}],
                "options": {"temperature": 0.25},
            }).encode()
            req = urllib.request.Request("http://127.0.0.1:11434/api/chat", data=body, headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                raw = json.load(r)["message"]["content"]
        elif (model_id == "claude" or model_id.startswith("claude/")) and _find_claude():
            sub_m = model_id.split("/", 1)[1] if "/" in model_id else ""
            cmd = [_find_claude(), "-p", "--tools", "", "--no-session-persistence", "--output-format", "text"]
            if sub_m:
                cmd += ["--model", sub_m]
            cp = sp.run(cmd, input=(sys_prompt + "\n\n" + user_msg).encode(), capture_output=True, timeout=120, creationflags=FLAGS)
            raw = cp.stdout.decode("utf8", "replace")
        elif (model_id == "codex" or model_id.startswith("codex/")) and _find_codex():
            sub_m = model_id.split("/", 1)[1] if "/" in model_id else ""
            with tempfile.TemporaryDirectory() as td:
                out_f = Path(td) / "out.txt"
                cmd = [_find_codex(), "exec", "--ephemeral", "--skip-git-repo-check", "--sandbox", "read-only", "-o", str(out_f)]
                if sub_m:
                    cmd += ["-m", sub_m]
                cmd.append("-")
                sp.run(cmd, cwd=td, input=(sys_prompt + "\n\n" + user_msg).encode(), capture_output=True, timeout=120, creationflags=FLAGS)
                if out_f.exists():
                    raw = out_f.read_text(encoding="utf8")
        elif (model_id == "gemini" or model_id.startswith("gemini/")) and _find_gemini():
            sub_m = model_id.split("/", 1)[1] if "/" in model_id else ""
            cmd = [_find_gemini()]
            if sub_m:
                cmd += ["-m", sub_m]
            cmd += ["-p", sys_prompt + "\n\n" + user_msg]
            cp = sp.run(cmd, capture_output=True, timeout=120, creationflags=FLAGS)
            raw = cp.stdout.decode("utf8", "replace")
        elif model_id.startswith("api-openai/") or model_id.startswith("api-grok/"):
            cfg = load_settings()
            is_grok = model_id.startswith("api-grok/")
            key = cfg.get("grokKey") if is_grok else cfg.get("openaiKey")
            url = "https://api.x.ai/v1/chat/completions" if is_grok else "https://api.openai.com/v1/chat/completions"
            sub_m = model_id.split("/", 1)[1]
            body = json.dumps({"model": sub_m, "messages": [{"role": "system", "content": sys_prompt}, {"role": "user", "content": user_msg}], "temperature": 0.25}).encode()
            req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
            with urllib.request.urlopen(req, timeout=120) as r:
                raw = json.load(r)["choices"][0]["message"]["content"]
        elif model_id.startswith("api-anthropic/"):
            cfg = load_settings()
            sub_m = model_id.split("/", 1)[1]
            body = json.dumps({"model": sub_m, "max_tokens": 1024, "system": sys_prompt, "messages": [{"role": "user", "content": user_msg}]}).encode()
            req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=body, headers={"Content-Type": "application/json", "x-api-key": cfg.get("anthropicKey", ""), "anthropic-version": "2023-06-01"})
            with urllib.request.urlopen(req, timeout=120) as r:
                raw = json.load(r)["content"][0]["text"]

        cleaned = re.sub(r"```(?:json)?|```", "", raw).strip()
        m_json = re.search(r"\{.*\}", cleaned, re.S)
        data = json.loads(m_json.group(0) if m_json else cleaned)
        lines = [str(x).strip() for x in data.get("lines", []) if str(x).strip()]
        vo = str(data.get("voiceScript") or "").strip() or (" ".join(l.rstrip(".!?") + "." for l in lines) if lines else "")
        fx = [e for e in (data.get("effects") or []) if e in valid_fx]
        ordered = [cid for cid in (data.get("clipOrder") or []) if cid in clip_ids]
        if not ordered:
            ordered = clip_ids
        if lines:
            return {
                "title": str(data.get("title") or lines[0])[:48],
                "lines": lines,
                "voiceScript": vo,
                "style": data.get("style") if data.get("style") in valid_styles else auto_style,
                "transition": data.get("transition") if data.get("transition") in valid_trans else "zoom",
                "effects": fx or ["ViralHookCard", "KineticHighlightBar"],
                "clipOrder": ordered,
                "duration": target_dur,
                "usedModel": model_id,
            }
    except Exception:
        pass

    return plan_edit("builtin", brief, "", want, dont_want, voice_script, force_ai=False, clips=clips)
