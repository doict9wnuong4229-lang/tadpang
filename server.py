#!/usr/bin/env python3
"""
Standalone local server for tadpang_clone (no login / no credits required).
Supports Google Gemini, OpenRouter, and RelayRouter (https://www.relayrouter.ai)
with separate configurable script/LLM model and TTS voice model.
"""
import base64
import json
import mimetypes
import os
import re
import struct
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "local_data"
CLIPS_DIR = DATA_DIR / "clips"
CLIPS_INDEX = DATA_DIR / "clips.json"
PRODUCTS_INDEX = DATA_DIR / "products.json"
PULL_PROFILE = DATA_DIR / "pull_profile.json"
LOCK = threading.Lock()

DATA_DIR.mkdir(parents=True, exist_ok=True)
CLIPS_DIR.mkdir(parents=True, exist_ok=True)

GEMINI_VOICES = {
    "female": "Aoede",
    "male": "Charon",
    "g_Zephyr": "Zephyr",
    "g_Aoede": "Aoede",
    "g_Leda": "Leda",
    "g_Sulafat": "Sulafat",
    "g_Achernar": "Achernar",
    "g_Charon": "Charon",
    "g_Fenrir": "Fenrir",
    "g_Orus": "Orus",
    "g_Achird": "Achird",
    "g_Algenib": "Algenib",
}

OPENAI_VOICES = {
    "female": "nova",
    "male": "onyx",
    "g_Zephyr": "shimmer",
    "g_Aoede": "nova",
    "g_Leda": "alloy",
    "g_Sulafat": "coral",
    "g_Achernar": "sage",
    "g_Charon": "onyx",
    "g_Fenrir": "echo",
    "g_Orus": "ash",
    "g_Achird": "fable",
    "g_Algenib": "ballad",
}


def load_json(path: Path, default):
    with LOCK:
        if not path.exists():
            return default
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return default


def save_json(path: Path, data):
    with LOCK:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def normalize_base_url(url: str) -> str:
    u = (url or "https://api.relayrouter.ai").strip().rstrip("/")
    if u.endswith("/v1") or u.endswith("/v1beta"):
        u = u.rsplit("/", 1)[0]
    return u or "https://api.relayrouter.ai"


def pcm_to_wav_b64(pcm_bytes: bytes, sample_rate: int = 24000, channels: int = 1, bits: int = 16) -> str:
    data_len = len(pcm_bytes)
    byte_rate = sample_rate * channels * bits // 8
    block_align = channels * bits // 8
    hdr = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + data_len,
        b"WAVE",
        b"fmt ",
        16,
        1,
        channels,
        sample_rate,
        byte_rate,
        block_align,
        bits,
        b"data",
        data_len,
    )
    return base64.b64encode(hdr + pcm_bytes).decode("ascii")


def ensure_wav_b64(audio_bytes: bytes, mime: str = "") -> str:
    if audio_bytes[:4] == b"RIFF":
        return base64.b64encode(audio_bytes).decode("ascii")
    if "pcm" in mime.lower() or "l16" in mime.lower():
        m = re.search(r"rate=(\d+)", mime)
        sr = int(m.group(1)) if m else 24000
        return pcm_to_wav_b64(audio_bytes, sample_rate=sr)
    # Transcode MP3/OGG/Opus/AAC to 24kHz mono 16-bit WAV for client Wb() decoder
    res = subprocess.run(
        ["ffmpeg", "-y", "-i", "pipe:0", "-ar", "24000", "-ac", "1", "-f", "wav", "pipe:1"],
        input=audio_bytes,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if res.returncode != 0 or res.stdout[:4] != b"RIFF":
        raise RuntimeError(f"Audio transcode failed: {res.stderr.decode('utf-8', 'ignore')[:160]}")
    return base64.b64encode(res.stdout).decode("ascii")


def http_json(url: str, payload: dict | None, headers: dict, method: str = "POST", timeout: int = 90) -> tuple[int, bytes]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, headers={"User-Agent": "TadpangClone/1.0", **headers}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def parse_json_text(txt: str) -> dict:
    txt = (txt or "").strip()
    if txt.startswith("```"):
        txt = re.sub(r"^```(?:json)?\s*|\s*```$", "", txt, flags=re.S)
    try:
        return json.loads(txt)
    except Exception:
        m = re.search(r"\{.*\}", txt, flags=re.S)
        if m:
            return json.loads(m.group(0))
        raise


def extract_gemini_json(resp: dict) -> dict:
    cands = resp.get("candidates") or []
    parts = (cands[0].get("content") or {}).get("parts") or [] if cands else []
    txt = "".join(p.get("text", "") for p in parts)
    return parse_json_text(txt)


def extract_gemini_audio_b64(resp: dict) -> str | None:
    cands = resp.get("candidates") or []
    parts = (cands[0].get("content") or {}).get("parts") or [] if cands else []
    for p in parts:
        inline = p.get("inlineData") or {}
        b64 = inline.get("data")
        if b64:
            return ensure_wav_b64(base64.b64decode(b64), inline.get("mimeType", "audio/pcm;rate=24000"))
    return None


def get_provider_cfg(headers) -> dict:
    provider = (headers.get("x-provider") or "").strip().lower()
    key = (headers.get("x-gemini-key") or os.environ.get("GEMINI_API_KEY") or "").strip()
    if not provider:
        if key.startswith("sk-or-"):
            provider = "openrouter"
        elif headers.get("x-relayrouter-url"):
            provider = "relayrouter"
        else:
            provider = "gemini"
    return {
        "provider": provider,
        "key": key,
        "base_url": normalize_base_url(headers.get("x-relayrouter-url") or "https://api.relayrouter.ai"),
        "llm_model": (headers.get("x-relayrouter-model") or "gemini-2.5-flash").strip(),
        "tts_model": (headers.get("x-relayrouter-tts-model") or "gemini-2.5-flash-preview-tts").strip(),
        "kling_voice": (headers.get("x-kling-voice") or "reader_en_m-v1").strip(),
        "kling_lang": (headers.get("x-kling-lang") or "en").strip(),
    }


def call_openai_chat_json(base_url: str, key: str, model: str, prompt_text: str, images_b64=None, audio_bytes: bytes | None = None, audio_mime: str = "audio/wav") -> dict:
    content = []
    for im in (images_b64 or []):
        content.append({"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{im}"}})
    if audio_bytes:
        fmt = "wav"
        if "mp3" in audio_mime or "mpeg" in audio_mime:
            fmt = "mp3"
        elif "webm" in audio_mime:
            fmt = "webm"
        content.append({"type": "input_audio", "input_audio": {"data": base64.b64encode(audio_bytes).decode("ascii"), "format": fmt}})
    content.append({"type": "text", "text": prompt_text})

    payload = {
        "model": model,
        "messages": [{"role": "user", "content": content}],
        "response_format": {"type": "json_object"},
    }
    code, raw = http_json(
        f"{base_url}/v1/chat/completions",
        payload,
        {"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
    )
    if code >= 400 and "response_format" in raw.decode("utf-8", "ignore"):
        payload.pop("response_format", None)
        code, raw = http_json(
            f"{base_url}/v1/chat/completions",
            payload,
            {"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
        )
    if code >= 400:
        raise RuntimeError(f"API {code}: {raw.decode('utf-8', 'replace')[:240]}")
    data = json.loads(raw.decode("utf-8"))
    txt = (((data.get("choices") or [{}])[0].get("message") or {}).get("content") or "")
    return parse_json_text(txt)


def call_llm_json(cfg: dict, prompt_text: str, images_b64=None, audio_bytes: bytes | None = None, audio_mime: str = "audio/wav") -> tuple[dict, str]:
    prov = cfg["provider"]
    key = cfg["key"]
    if prov == "openrouter":
        model = "google/gemini-2.5-flash"
        return call_openai_chat_json("https://openrouter.ai/api", key, model, prompt_text, images_b64, audio_bytes, audio_mime), model

    model = cfg["llm_model"] if prov == "relayrouter" else "gemini-2.5-flash"
    base = cfg["base_url"] if prov == "relayrouter" else "https://generativelanguage.googleapis.com"
    hdrs = {"Content-Type": "application/json", "x-goog-api-key": key}
    if prov == "relayrouter":
        hdrs["Authorization"] = f"Bearer {key}"

    if prov == "gemini" or "gemini" in model.lower():
        parts = []
        for im in (images_b64 or []):
            parts.append({"inlineData": {"mimeType": "image/jpeg", "data": im}})
        if audio_bytes:
            parts.append({"inlineData": {"mimeType": audio_mime.split(";")[0], "data": base64.b64encode(audio_bytes).decode("ascii")}})
        parts.append({"text": prompt_text})
        code, raw = http_json(
            f"{base}/v1beta/models/{urllib.parse.quote(model, safe='.-_:')}:generateContent",
            {"contents": [{"parts": parts}], "generationConfig": {"responseMimeType": "application/json"}},
            hdrs,
        )
        if code < 400:
            return extract_gemini_json(json.loads(raw.decode("utf-8"))), model
        if prov == "gemini" or code not in (400, 403, 404, 405, 501):
            raise RuntimeError(f"Gemini API {code}: {raw.decode('utf-8', 'replace')[:240]}")

    # RelayRouter OpenAI-compatible fallback
    return call_openai_chat_json(base, key, model, prompt_text, images_b64, audio_bytes, audio_mime), model


def call_kling_tts_wav_b64(cfg: dict, text: str, voice_id: str) -> str:
    base = cfg["base_url"]
    key = cfg["key"]
    k_voice = (cfg.get("kling_voice") or "").strip() or ("chengshu_jiejie" if "female" in str(voice_id) else "reader_en_m-v1")
    k_lang = (cfg.get("kling_lang") or "").strip() or ("zh" if re.search(r"[\u4e00-\u9fff]", text) else "en")
    payload = {
        "text": text[:1000],
        "voice_id": k_voice,
        "voice_language": k_lang,
        "voice_speed": 1.0,
    }
    code, raw = http_json(
        f"{base}/kling/v1/audio/tts",
        payload,
        {"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
        timeout=90,
    )
    if code >= 400:
        raise RuntimeError(f"Kling TTS {code}: {raw.decode('utf-8', 'replace')[:240]}")

    # If endpoint returns raw audio directly
    if raw[:4] in (b"RIFF", b"ID3\x03", b"ID3\x04", b"OggS") or raw[:2] in (b"\xff\xfb", b"\xff\xf3"):
        return ensure_wav_b64(raw)

    res = json.loads(raw.decode("utf-8"))
    if res.get("code") not in (None, 0):
        raise RuntimeError(f"Kling TTS error: {res.get('message') or res}")

    data = res.get("data") or res
    task_id = data.get("task_id")
    status = str(data.get("task_status") or "").lower()

    def extract_audio_url(obj):
        tr = obj.get("task_result") or {}
        audios = tr.get("audios") or obj.get("audios") or []
        if audios and isinstance(audios[0], dict) and audios[0].get("url"):
            return audios[0]["url"]
        return obj.get("audio_url") or obj.get("url")

    audio_url = extract_audio_url(data)
    if not audio_url and task_id and status in ("", "submitted", "processing"):
        for _ in range(30):
            time.sleep(1.5)
            for qpath in (f"{base}/kling/v1/audio/tts/{task_id}", f"{base}/kling/v1/audio/text-to-audio/{task_id}"):
                qcode, qraw = http_json(qpath, None, {"Authorization": f"Bearer {key}"}, method="GET", timeout=20)
                if qcode < 400:
                    qres = json.loads(qraw.decode("utf-8")).get("data") or {}
                    qst = str(qres.get("task_status") or "").lower()
                    audio_url = extract_audio_url(qres)
                    if audio_url:
                        break
                    if qst == "failed":
                        raise RuntimeError(f"Kling TTS failed: {qres.get('task_status_msg') or qres}")
                    break
            if audio_url:
                break

    if not audio_url:
        raise RuntimeError(f"Kling TTS did not return audio URL: {str(res)[:220]}")

    req = urllib.request.Request(audio_url, headers={"User-Agent": "TadpangClone/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        audio_bytes = r.read()
    return ensure_wav_b64(audio_bytes)


def call_tts_wav_b64(cfg: dict, text: str, voice_id: str) -> str:
    prov = cfg["provider"]
    key = cfg["key"]
    tts_model = cfg["tts_model"] if prov == "relayrouter" else "gemini-2.5-flash-preview-tts"
    base = cfg["base_url"] if prov == "relayrouter" else "https://generativelanguage.googleapis.com"

    if prov == "relayrouter" and ("kling" in tts_model.lower()):
        return call_kling_tts_wav_b64(cfg, text, voice_id)

    if prov == "gemini" or (prov == "relayrouter" and "gemini" in tts_model.lower()):
        hdrs = {"Content-Type": "application/json", "x-goog-api-key": key}
        if prov == "relayrouter":
            hdrs["Authorization"] = f"Bearer {key}"
        payload = {
            "contents": [{"parts": [{"text": text}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {
                    "voiceConfig": {
                        "prebuiltVoiceConfig": {"voiceName": GEMINI_VOICES.get(voice_id, "Aoede")}
                    }
                },
            },
        }
        code, raw = http_json(
            f"{base}/v1beta/models/{urllib.parse.quote(tts_model, safe='.-_:')}:generateContent",
            payload,
            hdrs,
        )
        if code < 400:
            b64 = extract_gemini_audio_b64(json.loads(raw.decode("utf-8")))
            if b64:
                return b64
        if prov == "gemini" or code not in (400, 403, 404, 405, 501):
            raise RuntimeError(f"TTS API {code}: {raw.decode('utf-8', 'replace')[:240]}")

    if prov != "relayrouter":
        raise RuntimeError("ผู้ให้บริการนี้ไม่รองรับ TTS โดยตรง กรุณาใช้ Google Gemini หรือ RelayRouter")

    # RelayRouter OpenAI-compatible /v1/audio/speech
    speech_payload = {
        "model": tts_model,
        "input": text,
        "voice": OPENAI_VOICES.get(voice_id, "nova"),
        "response_format": "wav",
    }
    code, raw = http_json(
        f"{base}/v1/audio/speech",
        speech_payload,
        {"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
    )
    if code >= 400:
        raise RuntimeError(f"RelayRouter TTS {code}: {raw.decode('utf-8', 'replace')[:240]}")
    return ensure_wav_b64(raw)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        pass

    def _send_json(self, obj: dict, status: int = 200):
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _read_body(self) -> bytes:
        n = int(self.headers.get("Content-Length") or 0)
        return self.rfile.read(n) if n > 0 else b""

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/checkout/config":
            return self._send_json({"ok": True, "open": False, "lineOpen": False, "lifetime": True, "packs": [], "secondsPerCredit": 120})
        if path == "/api/account":
            return self._send_json({"ok": True, "credits": 9999, "lifetime": True, "lineLinked": False, "buyer": True})
        if path == "/api/account/devices":
            return self._send_json({"ok": True, "devices": [], "max": 4})
        if path == "/api/meta":
            return self._send_json({"ok": True, "version": "local-clone"})
        if path == "/api/posts":
            return self._send_json({"ok": True, "posts": []})
        if path == "/api/clips":
            return self._send_json({"ok": True, "clips": load_json(CLIPS_INDEX, [])})
        if path.startswith("/api/clips/") and path.endswith("/file"):
            cid = path.split("/")[3]
            fp = CLIPS_DIR / f"{cid}.mp4"
            if not fp.exists():
                return self._send_json({"ok": False, "error": "Clip file not found"}, 404)
            data = fp.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if path == "/api/products":
            return self._send_json({"ok": True, "products": load_json(PRODUCTS_INDEX, [])})
        if path == "/api/pull/profile":
            return self._send_json({"ok": True, "profile": load_json(PULL_PROFILE, {"name": "", "avatar": "", "hist": []})})

        if path == "/" or path == "":
            rel = "index.html"
        elif path == "/guide":
            rel = "guide.html"
        else:
            rel = path.lstrip("/")

        target = (ROOT / rel).resolve()
        if not str(target).startswith(str(ROOT)) or not target.is_file():
            self.send_response(404)
            self.send_header("Content-Length", "9")
            self.end_headers()
            self.wfile.write(b"Not found")
            return

        data = target.read_bytes()
        ctype, _ = mimetypes.guess_type(str(target))
        if target.suffix == ".js":
            ctype = "application/javascript; charset=utf-8"
        elif target.suffix == ".css":
            ctype = "text/css; charset=utf-8"
        elif target.suffix == ".html":
            ctype = "text/html; charset=utf-8"
        elif target.suffix == ".wasm":
            ctype = "application/wasm"
        elif target.suffix == ".json":
            ctype = "application/json; charset=utf-8"
        elif not ctype:
            ctype = "application/octet-stream"

        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_PUT(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        if path.startswith("/api/clips/") and path.endswith("/file"):
            cid = path.split("/")[3]
            raw = self._read_body()
            (CLIPS_DIR / f"{cid}.mp4").write_bytes(raw)
            return self._send_json({"ok": True, "id": cid, "size": len(raw)})
        return self._send_json({"ok": False, "error": "Unsupported PUT"}, 404)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        if path.startswith("/api/clips/"):
            cid = path.split("/")[3]
            clips = [c for c in load_json(CLIPS_INDEX, []) if c.get("id") != cid]
            save_json(CLIPS_INDEX, clips)
            fp = CLIPS_DIR / f"{cid}.mp4"
            if fp.exists():
                fp.unlink()
            return self._send_json({"ok": True})
        return self._send_json({"ok": False, "error": "Not found"}, 404)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)
        raw = self._read_body()

        if path == "/api/account/new":
            return self._send_json({"ok": True, "token": "local", "recovery": "LOCAL", "credits": 9999, "lifetime": True})
        if path == "/api/ev":
            return self._send_json({"ok": True})
        if path == "/api/relayrouter/kling-voices":
            body = json.loads(raw.decode("utf-8") or "{}")
            key = (body.get("key") or "").strip()
            base = normalize_base_url(body.get("baseUrl") or "https://api.relayrouter.ai")
            if not key:
                return self._send_json({"ok": False, "error": "กรุณาใส่คีย์ RelayRouter"}, 400)
            code, resp_raw = http_json(
                f"{base}/kling/v1/general/presets-voices?pageNum=1&pageSize=50",
                None,
                {"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                method="GET",
                timeout=20,
            )
            if code >= 400:
                return self._send_json({"ok": False, "error": f"Kling voices ตอบ {code}: {resp_raw.decode('utf-8','replace')[:180]}"}, 400)
            d = json.loads(resp_raw.decode("utf-8"))
            voices = d.get("data") if isinstance(d.get("data"), list) else (d.get("data", {}).get("list") or d.get("voices") or [])
            return self._send_json({"ok": True, "voices": voices})

        if path == "/api/relayrouter/check":
            body = json.loads(raw.decode("utf-8") or "{}")
            key = (body.get("key") or "").strip()
            base = normalize_base_url(body.get("baseUrl") or "https://api.relayrouter.ai")
            if not key:
                return self._send_json({"ok": False, "error": "กรุณาใส่คีย์ RelayRouter"}, 400)
            code, resp_raw = http_json(
                f"{base}/v1/models",
                None,
                {"Authorization": f"Bearer {key}"},
                method="GET",
                timeout=20,
            )
            if code >= 400:
                try:
                    msg = json.loads(resp_raw.decode("utf-8")).get("error", {}).get("message")
                except Exception:
                    msg = resp_raw.decode("utf-8", "replace")
                return self._send_json({"ok": False, "error": f"RelayRouter ตอบ {code}: {msg or 'คีย์ไม่ถูกต้อง'}"}, 400)
            models = json.loads(resp_raw.decode("utf-8")).get("data") or []
            return self._send_json({"ok": True, "count": len(models), "models": [m.get("id") for m in models[:20]]})

        if path == "/api/clips":
            body = json.loads(raw.decode("utf-8") or "{}")
            cid = uuid.uuid4().hex[:12]
            rec = {**body, "id": cid, "createdAt": int(time.time() * 1000)}
            clips = load_json(CLIPS_INDEX, [])
            clips.insert(0, rec)
            save_json(CLIPS_INDEX, clips)
            return self._send_json({"ok": True, "id": cid})
        if path == "/api/products":
            body = json.loads(raw.decode("utf-8") or "{}")
            prods = load_json(PRODUCTS_INDEX, [])
            pid = uuid.uuid4().hex[:10]
            prods.insert(0, {**body, "id": pid})
            save_json(PRODUCTS_INDEX, prods)
            return self._send_json({"ok": True, "id": pid})
        if path == "/api/products/delete":
            body = json.loads(raw.decode("utf-8") or "{}")
            pid = body.get("id")
            save_json(PRODUCTS_INDEX, [p for p in load_json(PRODUCTS_INDEX, []) if p.get("id") != pid])
            return self._send_json({"ok": True})
        if path == "/api/products/update":
            body = json.loads(raw.decode("utf-8") or "{}")
            prods = load_json(PRODUCTS_INDEX, [])
            for p in prods:
                if p.get("id") == body.get("id"):
                    p.update(body)
            save_json(PRODUCTS_INDEX, prods)
            return self._send_json({"ok": True})
        if path == "/api/products/tidy":
            return self._send_json({"ok": True, "products": load_json(PRODUCTS_INDEX, [])})
        if path == "/api/pull/profile":
            body = json.loads(raw.decode("utf-8") or "{}")
            prof = load_json(PULL_PROFILE, {"name": "", "avatar": "", "hist": []})
            prof.update(body)
            save_json(PULL_PROFILE, prof)
            return self._send_json({"ok": True, "profile": prof})

        cfg = get_provider_cfg(self.headers)
        if not cfg["key"]:
            return self._send_json({"ok": False, "error": "กรุณาใส่คีย์ AI ที่หน้า ตั้งค่าคีย์ AI ก่อน"}, 400)

        try:
            if path == "/api/analyze":
                dur = float((qs.get("duration") or ["15"])[0])
                style = (qs.get("style") or ["aff"])[0]
                mime = self.headers.get("Content-Type") or "audio/wav"
                prompt = (
                    f"Analyze this Thai speech audio (duration {dur:.2f}s, style={style}) for a short TikTok video. "
                    "Return JSON with keys: "
                    '{"edit":{"lines":[{"start":0.0,"end":2.0,"text":"...","drop":false,"filler":false}],'
                    '"beats":[{"first":0,"last":1,"top":"","big":"...","tone":"hot","zoom":"in","card":{"type":"none"}}],'
                    '"cover":{"lines":["..."]},"caption":"...","hashtags":["#..."]},"words":[]}'
                    ". Mark repeated/stumbled/dead takes with drop=true. Keep text concise natural Thai."
                )
                out, used_model = call_llm_json(cfg, prompt, audio_bytes=raw, audio_mime=mime)
                out.setdefault("words", [])
                out["model"] = used_model
                out["creditsLeft"] = 9999
                return self._send_json(out)

            if path == "/api/voice":
                body = json.loads(raw.decode("utf-8") or "{}")
                script_in = (body.get("script") or "").strip()
                style = body.get("style", "aff")
                tone = body.get("tone", "bright")
                voice_id = body.get("voice", "female")
                dur = float(body.get("duration") or 15)
                info = body.get("info") or {}
                aff = body.get("aff") or {}
                used_model = cfg["llm_model"]

                if script_in:
                    lines_txt = [ln.strip() for ln in script_in.splitlines() if ln.strip()]
                    meta = {"title": aff.get("name") or info.get("name") or "คลิป", "caption": "", "hashtags": []}
                else:
                    frames = [fr["data"] for fr in (body.get("frames") or [])[:4] if isinstance(fr, dict) and fr.get("data")]
                    prompt = (
                        f"Write a concise natural Thai short-video voiceover script (~{max(4, int(dur/2.5))} short lines) "
                        f"for style={style}, tone={tone}. Product/Info: {json.dumps(aff or info, ensure_ascii=False)}. "
                        'Return JSON: {"lines":["line1","line2"],"title":"...","caption":"...","hashtags":["#..."]}'
                    )
                    meta, used_model = call_llm_json(cfg, prompt, images_b64=frames)
                    lines_txt = [str(x).strip() for x in (meta.get("lines") or []) if str(x).strip()]

                tts_model_name = cfg["tts_model"] if cfg["provider"] == "relayrouter" else "gemini-2.5-flash-preview-tts"
                voice_chunks = [{"data": call_tts_wav_b64(cfg, ln, voice_id)} for ln in lines_txt]
                return self._send_json({
                    "ok": True,
                    "edit": {
                        "lines": [{"text": ln} for ln in lines_txt],
                        "caption": meta.get("caption", ""),
                        "hashtags": meta.get("hashtags", []),
                        "cover": {"lines": [meta.get("title") or (lines_txt[0] if lines_txt else "ดูคลิปนี้")]},
                    },
                    "voice": voice_chunks,
                    "words": [],
                    "model": f"{used_model} + {tts_model_name}",
                    "creditsLeft": 9999,
                })

            if path == "/api/product-shot":
                body = json.loads(raw.decode("utf-8") or "{}")
                imgs = [im for im in (body.get("images") or [])[:3] if isinstance(im, str)]
                out, _ = call_llm_json(cfg, 'อ่านรายละเอียดสินค้าจากภาพ แล้วตอบเป็น JSON: {"product":{"name":"ชื่อสินค้า","details":"จุดเด่น 3 ข้อสั้นๆ"}}', images_b64=imgs)
                return self._send_json({"ok": True, "product": out.get("product") or out})

            if path == "/api/clips/caption":
                body = json.loads(raw.decode("utf-8") or "{}")
                out, _ = call_llm_json(cfg, f'เขียนแคปชัน TikTok ภาษาไทยสั้นๆ น่าสนใจ + แฮชแท็กสำหรับ {body.get("pkey","สินค้า")} ตอบเป็น JSON: {{"caption":"...","hashtags":"#..."}}')
                return self._send_json({"ok": True, "caption": out.get("caption", ""), "hashtags": out.get("hashtags", "")})

            if path in ("/api/pull/ideas", "/api/pull/script", "/api/pull/media", "/api/pull", "/api/whatif", "/api/map"):
                body = json.loads(raw.decode("utf-8") or "{}")
                if path == "/api/pull/ideas":
                    out, _ = call_llm_json(cfg, f'คิด 5 ไอเดียคลิปสั้น TikTok แนว {body.get("niche","ทั่วไป")} ตอบเป็น JSON: {{"ideas":[{{"topic":"...","hook":"open"}}]}}')
                    return self._send_json(out)
                if path == "/api/pull/script":
                    out, _ = call_llm_json(cfg, f'เขียนบทพากย์คลิปสั้นหัวข้อ "{body.get("topic","")}" ประมาณ 6 บรรทัดสั้นๆ ตอบเป็น JSON: {{"title":"...","lines":["..."]}}')
                    return self._send_json(out)
                if path == "/api/pull/media":
                    return self._send_json({"ok": True, "items": []})
                lines_txt = [str(x).strip() for x in (body.get("lines") or []) if str(x).strip()]
                voice_id = body.get("voice", "female")
                tts_model_name = cfg["tts_model"] if cfg["provider"] == "relayrouter" else "gemini-2.5-flash-preview-tts"
                voice_chunks = [{"data": call_tts_wav_b64(cfg, ln, voice_id)} for ln in lines_txt]
                return self._send_json({
                    "ok": True,
                    "edit": {"lines": [{"text": ln} for ln in lines_txt], "cover": {"lines": [lines_txt[0] if lines_txt else ""]}},
                    "voice": voice_chunks,
                    "words": [],
                    "model": tts_model_name,
                    "creditsLeft": 9999,
                })

        except Exception as e:
            return self._send_json({"ok": False, "error": str(e)}, 500)

        return self._send_json({"ok": False, "error": f"Unknown API endpoint: {path}"}, 404)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8787"))
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Tadpang local clone running at http://127.0.0.1:{port}/")
    srv.serve_forever()
