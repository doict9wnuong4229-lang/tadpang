(function () {
  "use strict";
  const isLocalBackend = /^(127\.0\.0\.1|localhost)$/i.test(location.hostname) && location.port !== "";
  if (isLocalBackend) return;

  const origFetch = window.fetch.bind(window);
  const DB_NAME = "tadpang_local_store";
  const GEMINI_VOICES = {
    female: "Aoede",
    male: "Charon",
    g_Zephyr: "Zephyr",
    g_Aoede: "Aoede",
    g_Leda: "Leda",
    g_Sulafat: "Sulafat",
    g_Achernar: "Achernar",
    g_Charon: "Charon",
    g_Fenrir: "Fenrir",
    g_Orus: "Orus",
    g_Achird: "Achird",
    g_Algenib: "Algenib",
  };
  const OPENAI_VOICES = {
    female: "nova",
    male: "onyx",
    g_Zephyr: "shimmer",
    g_Aoede: "nova",
    g_Leda: "alloy",
    g_Sulafat: "coral",
    g_Achernar: "sage",
    g_Charon: "onyx",
    g_Fenrir: "echo",
    g_Orus: "ash",
    g_Achird: "fable",
    g_Algenib: "ballad",
  };

  function jsonRes(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
      status,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  }

  function lsGet(k, def) {
    try {
      const v = localStorage.getItem("tpl_" + k);
      return v ? JSON.parse(v) : def;
    } catch {
      return def;
    }
  }

  function lsSet(k, v) {
    try {
      localStorage.setItem("tpl_" + k, JSON.stringify(v));
    } catch {}
  }

  function idbPut(key, blobOrAb) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("files");
      req.onsuccess = () => {
        const tx = req.result.transaction("files", "readwrite");
        tx.objectStore("files").put(blobOrAb, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  }

  function idbGet(key) {
    return new Promise((resolve) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("files");
      req.onsuccess = () => {
        const r = req.result.transaction("files").objectStore("files").get(key);
        r.onsuccess = () => resolve(r.result || null);
        r.onerror = () => resolve(null);
      };
      req.onerror = () => resolve(null);
    });
  }

  function idbDel(key) {
    return new Promise((resolve) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("files");
      req.onsuccess = () => {
        const tx = req.result.transaction("files", "readwrite");
        tx.objectStore("files").delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      };
      req.onerror = () => resolve();
    });
  }

  function normBase(url) {
    let u = String(url || "https://api.relayrouter.ai").trim().replace(/\/+$/, "");
    if (u.endsWith("/v1") || u.endsWith("/v1beta")) u = u.slice(0, u.lastIndexOf("/"));
    return u || "https://api.relayrouter.ai";
  }

  function hdrObj(h) {
    const out = {};
    if (!h) return out;
    if (h instanceof Headers) {
      h.forEach((v, k) => { out[k.toLowerCase()] = v; });
    } else if (Array.isArray(h)) {
      for (const [k, v] of h) out[String(k).toLowerCase()] = v;
    } else {
      for (const [k, v] of Object.entries(h)) out[String(k).toLowerCase()] = v;
    }
    return out;
  }

  function abToB64(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let bin = "";
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      bin += String.fromCharCode(...bytes.subarray(i, i + step));
    }
    return btoa(bin);
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function pcmToWavBytes(pcmBytes, sampleRate = 24000) {
    const len = pcmBytes.byteLength;
    const buf = new ArrayBuffer(44 + len);
    const dv = new DataView(buf);
    const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
    writeStr(0, "RIFF");
    dv.setUint32(4, 36 + len, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true);
    dv.setUint16(22, 1, true);
    dv.setUint32(24, sampleRate, true);
    dv.setUint32(28, sampleRate * 2, true);
    dv.setUint16(32, 2, true);
    dv.setUint16(34, 16, true);
    writeStr(36, "data");
    dv.setUint32(40, len, true);
    new Uint8Array(buf, 44).set(pcmBytes instanceof Uint8Array ? pcmBytes : new Uint8Array(pcmBytes));
    return new Uint8Array(buf);
  }

  async function ensureWavB64(bytes, mime = "") {
    if (bytes.length >= 4 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
      return abToB64(bytes);
    }
    if (/pcm|l16/i.test(mime)) {
      const m = mime.match(/rate=(\d+)/i);
      const sr = m ? Number(m[1]) : 24000;
      return abToB64(pcmToWavBytes(bytes, sr));
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx({ sampleRate: 24000 });
    try {
      const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const decoded = await ctx.decodeAudioData(ab);
      const ch = decoded.getChannelData(0);
      const pcm = new Int16Array(ch.length);
      for (let i = 0; i < ch.length; i++) {
        const s = Math.max(-1, Math.min(1, ch[i]));
        pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return abToB64(pcmToWavBytes(new Uint8Array(pcm.buffer), decoded.sampleRate));
    } finally {
      ctx.close().catch(() => {});
    }
  }

  function parseJsonText(txt) {
    let t = String(txt || "").trim();
    if (t.startsWith("```")) {
      t = t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    }
    try {
      return JSON.parse(t);
    } catch {
      const m = t.match(/\{[\s\S]*\}/);
      if (m) return JSON.parse(m[0]);
      throw new Error("รูปแบบ JSON จาก AI ไม่ถูกต้อง");
    }
  }

  function getCfg(headers) {
    const h = hdrObj(headers);
    const key = (h["x-gemini-key"] || "").trim();
    let prov = (h["x-provider"] || "").trim().toLowerCase();
    if (!prov) {
      if (key.startsWith("sk-or-")) prov = "openrouter";
      else if (h["x-relayrouter-url"]) prov = "relayrouter";
      else prov = "gemini";
    }
    return {
      provider: prov,
      key,
      baseUrl: normBase(h["x-relayrouter-url"] || "https://api.relayrouter.ai"),
      llmModel: (h["x-relayrouter-model"] || "gemini-2.5-flash").trim(),
      ttsModel: (h["x-relayrouter-tts-model"] || "gemini-2.5-flash-preview-tts").trim(),
      klingVoice: (h["x-kling-voice"] || "reader_en_m-v1").trim(),
      klingLang: (h["x-kling-lang"] || "en").trim(),
    };
  }

  async function callOpenAiJson(baseUrl, key, model, promptText, imagesB64 = [], audioBytes = null, audioMime = "audio/wav") {
    const content = [];
    for (const im of imagesB64) {
      content.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${im}` } });
    }
    if (audioBytes) {
      const fmt = /mp3|mpeg/i.test(audioMime) ? "mp3" : /webm/i.test(audioMime) ? "webm" : "wav";
      content.push({ type: "input_audio", input_audio: { data: abToB64(audioBytes), format: fmt } });
    }
    content.push({ type: "text", text: promptText });
    const body = { model, messages: [{ role: "user", content }], response_format: { type: "json_object" } };
    let res = await origFetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const txt = await res.text();
      if (/response_format/i.test(txt)) {
        delete body.response_format;
        res = await origFetch(`${baseUrl}/v1/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
          body: JSON.stringify(body),
        });
      } else {
        throw new Error(`API ${res.status}: ${txt.slice(0, 220)}`);
      }
    }
    if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 220)}`);
    const data = await res.json();
    return parseJsonText(data?.choices?.[0]?.message?.content || "");
  }

  async function callLlmJson(cfg, promptText, imagesB64 = [], audioBytes = null, audioMime = "audio/wav") {
    if (cfg.provider === "openrouter") {
      const model = "google/gemini-2.5-flash";
      return [await callOpenAiJson("https://openrouter.ai/api", cfg.key, model, promptText, imagesB64, audioBytes, audioMime), model];
    }
    const model = cfg.provider === "relayrouter" ? cfg.llmModel : "gemini-2.5-flash";
    const base = cfg.provider === "relayrouter" ? cfg.baseUrl : "https://generativelanguage.googleapis.com";
    const hdrs = { "content-type": "application/json", "x-goog-api-key": cfg.key };
    if (cfg.provider === "relayrouter") hdrs.authorization = `Bearer ${cfg.key}`;

    if (cfg.provider === "gemini" || /gemini/i.test(model)) {
      const parts = [];
      for (const im of imagesB64) parts.push({ inlineData: { mimeType: "image/jpeg", data: im } });
      if (audioBytes) parts.push({ inlineData: { mimeType: audioMime.split(";")[0], data: abToB64(audioBytes) } });
      parts.push({ text: promptText });
      const res = await origFetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: hdrs,
        body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: "application/json" } }),
      });
      if (res.ok) {
        const d = await res.json();
        const txt = (d?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
        return [parseJsonText(txt), model];
      }
      const errTxt = await res.text();
      if (cfg.provider === "gemini" || ![400, 403, 404, 405, 501].includes(res.status)) {
        throw new Error(`Gemini API ${res.status}: ${errTxt.slice(0, 220)}`);
      }
    }
    return [await callOpenAiJson(base, cfg.key, model, promptText, imagesB64, audioBytes, audioMime), model];
  }

  async function callKlingTts(cfg, text, voiceId) {
    const kVoice = cfg.klingVoice || (/female/i.test(voiceId) ? "chengshu_jiejie" : "reader_en_m-v1");
    const kLang = cfg.klingLang || (/[\u4e00-\u9fff]/.test(text) ? "zh" : "en");
    const res = await origFetch(`${cfg.baseUrl}/kling/v1/audio/tts`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({ text: text.slice(0, 1000), voice_id: kVoice, voice_language: kLang, voice_speed: 1.0 }),
    });
    if (!res.ok) throw new Error(`Kling TTS ${res.status}: ${(await res.text()).slice(0, 220)}`);
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("json")) {
      return ensureWavB64(new Uint8Array(await res.arrayBuffer()), ct);
    }
    const json = await res.json();
    if (json.code != null && json.code !== 0) throw new Error(json.message || "Kling TTS error");
    const extractUrl = (obj) => obj?.task_result?.audios?.[0]?.url || obj?.audios?.[0]?.url || obj?.audio_url || obj?.url;
    let data = json.data || json;
    let audioUrl = extractUrl(data);
    const taskId = data.task_id;
    let st = String(data.task_status || "").toLowerCase();
    if (!audioUrl && taskId && ["", "submitted", "processing"].includes(st)) {
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        for (const qp of [`${cfg.baseUrl}/kling/v1/audio/tts/${taskId}`, `${cfg.baseUrl}/kling/v1/audio/text-to-audio/${taskId}`]) {
          const qr = await origFetch(qp, { headers: { authorization: `Bearer ${cfg.key}` } });
          if (qr.ok) {
            const qd = (await qr.json()).data || {};
            audioUrl = extractUrl(qd);
            st = String(qd.task_status || "").toLowerCase();
            if (audioUrl || st === "failed") break;
          }
        }
        if (audioUrl) break;
        if (st === "failed") throw new Error("Kling TTS failed");
      }
    }
    if (!audioUrl) throw new Error("Kling TTS ไม่ส่งลิงก์เสียงกลับมา");
    const ares = await origFetch(audioUrl);
    if (!ares.ok) throw new Error(`ดาวน์โหลดเสียง Kling ไม่ได้ (${ares.status})`);
    return ensureWavB64(new Uint8Array(await ares.arrayBuffer()), ares.headers.get("content-type") || "");
  }

  async function callTts(cfg, text, voiceId) {
    const ttsModel = cfg.provider === "relayrouter" ? cfg.ttsModel : "gemini-2.5-flash-preview-tts";
    const base = cfg.provider === "relayrouter" ? cfg.baseUrl : "https://generativelanguage.googleapis.com";
    if (cfg.provider === "relayrouter" && /kling/i.test(ttsModel)) {
      return callKlingTts(cfg, text, voiceId);
    }
    if (cfg.provider === "gemini" || (cfg.provider === "relayrouter" && /gemini/i.test(ttsModel))) {
      const hdrs = { "content-type": "application/json", "x-goog-api-key": cfg.key };
      if (cfg.provider === "relayrouter") hdrs.authorization = `Bearer ${cfg.key}`;
      const res = await origFetch(`${base}/v1beta/models/${encodeURIComponent(ttsModel)}:generateContent`, {
        method: "POST",
        headers: hdrs,
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_VOICES[voiceId] || "Aoede" } } },
          },
        }),
      });
      if (res.ok) {
        const d = await res.json();
        const parts = d?.candidates?.[0]?.content?.parts || [];
        for (const p of parts) {
          if (p.inlineData?.data) {
            return ensureWavB64(b64ToBytes(p.inlineData.data), p.inlineData.mimeType || "audio/pcm;rate=24000");
          }
        }
      }
      const errTxt = await res.text().catch(() => "");
      if (cfg.provider === "gemini" || ![400, 403, 404, 405, 501].includes(res.status)) {
        throw new Error(`TTS API ${res.status}: ${errTxt.slice(0, 220)}`);
      }
    }
    if (cfg.provider !== "relayrouter") throw new Error("ผู้ให้บริการนี้ไม่รองรับ TTS โดยตรง");
    const sres = await origFetch(`${base}/v1/audio/speech`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({ model: ttsModel, input: text, voice: OPENAI_VOICES[voiceId] || "nova", response_format: "wav" }),
    });
    if (!sres.ok) throw new Error(`TTS ${sres.status}: ${(await sres.text()).slice(0, 220)}`);
    return ensureWavB64(new Uint8Array(await sres.arrayBuffer()), sres.headers.get("content-type") || "");
  }

  window.fetch = async function (input, init = {}) {
    const rawUrl = typeof input === "string" ? input : input.url;
    const u = new URL(rawUrl, location.href);
    if (u.origin !== location.origin || !u.pathname.startsWith("/api/")) {
      return origFetch(input, init);
    }

    const path = u.pathname;
    const method = (init.method || (typeof input !== "string" && input.method) || "GET").toUpperCase();

    if (path === "/api/checkout/config") return jsonRes({ ok: true, open: false, lineOpen: false, lifetime: true, packs: [], secondsPerCredit: 120 });
    if (path === "/api/account" || path === "/api/account/new") return jsonRes({ ok: true, token: "local", recovery: "LOCAL", credits: 9999, lifetime: true, lineLinked: false, buyer: true });
    if (path === "/api/account/devices") return jsonRes({ ok: true, devices: [], max: 4 });
    if (path === "/api/meta") return jsonRes({ ok: true, version: "gh-pages" });
    if (path === "/api/ev") return jsonRes({ ok: true });
    if (path === "/api/posts") return jsonRes({ ok: true, posts: [] });

    if (path === "/api/clips") {
      if (method === "GET") return jsonRes({ ok: true, clips: lsGet("clips", []) });
      if (method === "POST") {
        const body = JSON.parse(init.body || "{}");
        const id = Math.random().toString(36).slice(2, 12);
        const list = lsGet("clips", []);
        list.unshift({ ...body, id, createdAt: Date.now() });
        lsSet("clips", list);
        return jsonRes({ ok: true, id });
      }
    }
    if (path.startsWith("/api/clips/") && path.endsWith("/file")) {
      const id = path.split("/")[3];
      if (method === "PUT") {
        await idbPut("clip_" + id, init.body);
        return jsonRes({ ok: true, id });
      }
      if (method === "GET") {
        const data = await idbGet("clip_" + id);
        if (!data) return jsonRes({ ok: false, error: "Not found" }, 404);
        return new Response(data, { status: 200, headers: { "content-type": "video/mp4" } });
      }
    }
    if (path.startsWith("/api/clips/") && method === "DELETE") {
      const id = path.split("/")[3];
      lsSet("clips", lsGet("clips", []).filter((c) => c.id !== id));
      await idbDel("clip_" + id);
      return jsonRes({ ok: true });
    }

    if (path === "/api/products") {
      if (method === "GET") return jsonRes({ ok: true, products: lsGet("products", []) });
      if (method === "POST") {
        const body = JSON.parse(init.body || "{}");
        const id = Math.random().toString(36).slice(2, 10);
        const list = lsGet("products", []);
        list.unshift({ ...body, id });
        lsSet("products", list);
        return jsonRes({ ok: true, id });
      }
    }
    if (path === "/api/products/delete") {
      const { id } = JSON.parse(init.body || "{}");
      lsSet("products", lsGet("products", []).filter((p) => p.id !== id));
      return jsonRes({ ok: true });
    }
    if (path === "/api/products/update") {
      const body = JSON.parse(init.body || "{}");
      const list = lsGet("products", []).map((p) => (p.id === body.id ? { ...p, ...body } : p));
      lsSet("products", list);
      return jsonRes({ ok: true });
    }
    if (path === "/api/products/tidy") return jsonRes({ ok: true, products: lsGet("products", []) });

    if (path === "/api/pull/profile") {
      if (method === "GET") return jsonRes({ ok: true, profile: lsGet("pull_profile", { name: "", avatar: "", hist: [] }) });
      const body = JSON.parse(init.body || "{}");
      const cur = { ...lsGet("pull_profile", { name: "", avatar: "", hist: [] }), ...body };
      lsSet("pull_profile", cur);
      return jsonRes({ ok: true, profile: cur });
    }

    if (path === "/api/relayrouter/check") {
      const { key, baseUrl } = JSON.parse(init.body || "{}");
      const b = normBase(baseUrl);
      const r = await origFetch(`${b}/v1/models`, { headers: { authorization: `Bearer ${key}` } });
      if (!r.ok) {
        const t = await r.text();
        return jsonRes({ ok: false, error: `RelayRouter ตอบ ${r.status}: ${t.slice(0, 180)}` }, 400);
      }
      const d = await r.json().catch(() => ({}));
      const ms = d.data || [];
      return jsonRes({ ok: true, count: ms.length, models: ms.slice(0, 20).map((m) => m.id) });
    }

    if (path === "/api/relayrouter/kling-voices") {
      const { key, baseUrl } = JSON.parse(init.body || "{}");
      const b = normBase(baseUrl);
      const r = await origFetch(`${b}/kling/v1/general/presets-voices?pageNum=1&pageSize=50`, {
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      });
      if (!r.ok) return jsonRes({ ok: false, error: `Kling voices ตอบ ${r.status}` }, 400);
      const d = await r.json().catch(() => ({}));
      const vs = Array.isArray(d.data) ? d.data : (d.data?.list || d.voices || []);
      return jsonRes({ ok: true, voices: vs });
    }

    const cfg = getCfg(init.headers);
    if (!cfg.key) return jsonRes({ ok: false, error: "กรุณาใส่คีย์ AI ที่หน้า ตั้งค่าคีย์ AI ก่อน" }, 400);

    try {
      if (path === "/api/analyze") {
        const dur = Number(u.searchParams.get("duration") || 15);
        const style = u.searchParams.get("style") || "aff";
        const mime = hdrObj(init.headers)["content-type"] || "audio/wav";
        const ab = init.body instanceof ArrayBuffer ? new Uint8Array(init.body) : new Uint8Array(await new Response(init.body).arrayBuffer());
        const prompt = `Analyze this Thai speech audio (duration ${dur.toFixed(2)}s, style=${style}) for a short TikTok video. Return JSON: {"edit":{"lines":[{"start":0.0,"end":2.0,"text":"...","drop":false,"filler":false}],"beats":[{"first":0,"last":1,"top":"","big":"...","tone":"hot","zoom":"in","card":{"type":"none"}}],"cover":{"lines":["..."]},"caption":"...","hashtags":["#..."]},"words":[]}`;
        const [out, usedModel] = await callLlmJson(cfg, prompt, [], ab, mime);
        out.words = out.words || [];
        out.model = usedModel;
        out.creditsLeft = 9999;
        return jsonRes(out);
      }

      if (path === "/api/voice") {
        const body = JSON.parse(init.body || "{}");
        const scriptIn = String(body.script || "").trim();
        let linesTxt = [];
        let meta = { title: body.aff?.name || body.info?.name || "คลิป", caption: "", hashtags: [] };
        let usedModel = cfg.llmModel;
        if (scriptIn) {
          linesTxt = scriptIn.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        } else {
          const frames = (body.frames || []).slice(0, 4).map((f) => f?.data).filter(Boolean);
          const dur = Number(body.duration || 15);
          const prompt = `Write a concise natural Thai short-video voiceover script (~${Math.max(4, Math.floor(dur / 2.5))} short lines) for style=${body.style || "aff"}, tone=${body.tone || "bright"}. Info: ${JSON.stringify(body.aff || body.info || {})}. Return JSON: {"lines":["line1","line2"],"title":"...","caption":"...","hashtags":["#..."]}`;
          [meta, usedModel] = await callLlmJson(cfg, prompt, frames);
          linesTxt = (meta.lines || []).map((x) => String(x).trim()).filter(Boolean);
        }
        const voiceChunks = [];
        for (const ln of linesTxt) {
          voiceChunks.push({ data: await callTts(cfg, ln, body.voice || "female") });
        }
        return jsonRes({
          ok: true,
          edit: {
            lines: linesTxt.map((text) => ({ text })),
            caption: meta.caption || "",
            hashtags: meta.hashtags || [],
            cover: { lines: [meta.title || linesTxt[0] || "ดูคลิปนี้"] },
          },
          voice: voiceChunks,
          words: [],
          model: `${usedModel} + ${cfg.provider === "relayrouter" ? cfg.ttsModel : "gemini-2.5-flash-preview-tts"}`,
          creditsLeft: 9999,
        });
      }

      if (path === "/api/product-shot") {
        const body = JSON.parse(init.body || "{}");
        const imgs = (body.images || []).slice(0, 3).filter((x) => typeof x === "string");
        const [out] = await callLlmJson(cfg, 'อ่านรายละเอียดสินค้าจากภาพ แล้วตอบเป็น JSON: {"product":{"name":"ชื่อสินค้า","details":"จุดเด่น 3 ข้อสั้นๆ"}}', imgs);
        return jsonRes({ ok: true, product: out.product || out });
      }

      if (path === "/api/clips/caption") {
        const body = JSON.parse(init.body || "{}");
        const [out] = await callLlmJson(cfg, `เขียนแคปชัน TikTok ภาษาไทยสั้นๆ + แฮชแท็กสำหรับ ${body.pkey || "สินค้า"} ตอบเป็น JSON: {"caption":"...","hashtags":"#..."}`);
        return jsonRes({ ok: true, caption: out.caption || "", hashtags: out.hashtags || "" });
      }

      if (["/api/pull/ideas", "/api/pull/script", "/api/pull/media", "/api/pull", "/api/whatif", "/api/map"].includes(path)) {
        const body = JSON.parse(init.body || "{}");
        if (path === "/api/pull/ideas") {
          const [out] = await callLlmJson(cfg, `คิด 5 ไอเดียคลิปสั้น TikTok แนว ${body.niche || "ทั่วไป"} ตอบเป็น JSON: {"ideas":[{"topic":"...","hook":"open"}]}`);
          return jsonRes(out);
        }
        if (path === "/api/pull/script") {
          const [out] = await callLlmJson(cfg, `เขียนบทพากย์คลิปสั้นหัวข้อ "${body.topic || ""}" ประมาณ 6 บรรทัดสั้นๆ ตอบเป็น JSON: {"title":"...","lines":["..."]}`);
          return jsonRes(out);
        }
        if (path === "/api/pull/media") return jsonRes({ ok: true, items: [] });
        const linesTxt = (body.lines || []).map((x) => String(x).trim()).filter(Boolean);
        const voiceChunks = [];
        for (const ln of linesTxt) {
          voiceChunks.push({ data: await callTts(cfg, ln, body.voice || "female") });
        }
        return jsonRes({
          ok: true,
          edit: { lines: linesTxt.map((text) => ({ text })), cover: { lines: [linesTxt[0] || ""] } },
          voice: voiceChunks,
          words: [],
          model: cfg.provider === "relayrouter" ? cfg.ttsModel : "gemini-2.5-flash-preview-tts",
          creditsLeft: 9999,
        });
      }
    } catch (e) {
      return jsonRes({ ok: false, error: e?.message || String(e) }, 500);
    }

    return jsonRes({ ok: false, error: `Unknown endpoint: ${path}` }, 404);
  };
})();
