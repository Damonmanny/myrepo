# Voice Studio — Full Planning Document

## Product Goal
A 100% pure-browser voice studio. No server, no API, no external tools.
Everything runs on the user's device inside the browser tab.

- Import voice sample from audio file OR extract audio from video (MOV/MP4)
- User types or pastes text
- App speaks the text using a local TTS engine
- Output capped at 5 minutes OR a user-set word count (~750 words)
- Export as WebM or OGG/Opus audio file
- Works offline after first load

---

## TTS Engine Options (all pure browser)

### Option A — Web Speech API (built-in, zero download)
- Uses browser's built-in `speechSynthesis`
- No model download, works immediately
- Voices are device voices (not the imported reference voice)
- Audio capture limitation: Safari iOS routes audio to speaker only,
  MediaRecorder cannot capture it
- Best for: desktop Chrome/Edge, quick working demo
- Status: IMPLEMENTED (T1 done) — capture gap on Safari iOS

### Option B — Piper TTS via WebAssembly (~50MB, one-time download)
- Piper is an open-source neural TTS, compiled to WASM
- Runs fully in browser, no server
- Natural-sounding voices, multiple languages
- No voice cloning — uses bundled voice models
- Works on Chrome, Edge, Firefox; Safari WASM support varies
- License: MIT
- Download: ~50MB model + ~2MB WASM runtime, cached after first load
- Status: PLANNED (Phase 2)

### Option C — Kokoro TTS via ONNX Runtime Web (~80MB, one-time download)
- Kokoro is a high-quality neural TTS model
- Runs via ONNX Runtime Web (WebGPU or WASM fallback)
- Multiple voices, natural prosody
- No voice cloning — uses bundled voice models
- Works on Chrome/Edge (WebGPU), Firefox/Safari (WASM fallback)
- License: Apache 2.0
- Download: ~80MB model, cached after first load
- Status: PLANNED (Phase 2, preferred over Piper for quality)

### Option D — Pocket Voice / Pocket TTS via ONNX (~200MB, one-time download)
- Community browser port of Kyutai Pocket TTS
- Reference-conditioned: the imported voice sample conditions the output
- This is the only option that actually uses the imported voice reference
- Runs via ONNX Runtime Web 1.18+
- English bundle: 199MB; 5 languages total: ~993MB
- iOS Safari: requires main-thread WASM shim (needs security review)
- License: MIT (wrapper), CC BY 4.0 (model — attribution required)
- Status: PLANNED (Phase 3, after Kokoro is stable)

---

## Phases

### Phase 1 — Foundation (DONE)
- [x] T1: Web Speech API engine (engine/tts-engine.js)
- [x] T2: MediaRecorder-based encoder (engine/opus-encoder.js)
- [x] T3: Word limit + duration estimate in Script screen
- [x] T4: Export contract accepts WebM fallback
- [x] T5: Syntax checks pass (8/8 feature checks)

Known gap from Phase 1:
- Web Speech API audio capture does not work on Safari iOS
- Voice reference is not used to condition the speech output

---

### Phase 2 — Kokoro TTS Engine (next)

#### P2-T1: Research Kokoro browser implementation
- Confirm working browser demo exists
- Identify ONNX model URL and exact file sizes
- Confirm Apache 2.0 license and attribution requirements
- Identify ONNX Runtime Web version required
- Status: [ ]

#### P2-T2: Build engine/kokoro-worker.js
- Web Worker that loads ONNX Runtime Web
- Loads Kokoro ONNX model from same-origin static path
- Accepts { text, voiceId, speed } message
- Returns Float32 PCM audio chunks via postMessage
- Reports model download progress
- Status: [ ]

#### P2-T3: Update engine/tts-engine.js to use Kokoro worker
- On getStatus(): check if worker is loaded and model is ready
- On generate({ text, settings }): send to worker, collect PCM,
  encode to WAV Blob, return it
- Show model download progress in workflow monitor
- Fall back to Web Speech API if Kokoro fails to load
- Status: [ ]

#### P2-T4: Model download + cache UI
- First-use prompt: "Download ~80MB voice model (one time, cached locally)"
- Show download progress bar in workflow monitor
- Cache model in Cache Storage API after first download
- Serve from cache on subsequent loads (offline capable)
- Status: [ ]

#### P2-T5: Test Kokoro end-to-end
- Load index.html, trigger model download
- Import a WAV voice reference
- Type 50 words, generate speech
- Verify audio plays back
- Export file, verify container header
- Status: [ ]

---

### Phase 3 — Pocket Voice (voice cloning)

#### P3-T1: Audit Pocket Voice source
- Review hemanth/pocket-voice worker code
- Identify iOS main-thread shim — assess if needed or can be avoided
- Confirm no MP3 assets are copied in
- Pin ONNX Runtime Web to immutable version
- Pin model files to specific Hugging Face commit hash
- Status: [ ]

#### P3-T2: Build engine/pocket-worker.js
- Vendor the ONNX worker (no jsDelivr, no mutable HF URLs)
- Load English bundle only for first spike (~199MB)
- Accept encode_voice message with 24kHz mono Float32 PCM reference
- Cache voice embedding under profile SHA-256 fingerprint
- Accept generate message, collect all PCM frames, return WAV Blob
- Status: [ ]

#### P3-T3: Update engine/tts-engine.js to use Pocket worker
- getStatus() returns ready only after model + tokenizer loaded
- generate() resamples reference to 24kHz mono, encodes voice,
  generates per chunk, returns WAV Blob
- Invalidate cached embedding when locked profile fingerprint changes
- Status: [ ]

#### P3-T4: Model download + cache UI (Pocket)
- First-use prompt: "Download ~200MB voice cloning model (one time)"
- Progress bar, Cache Storage, offline capable
- Status: [ ]

#### P3-T5: Test Pocket Voice end-to-end
- Import voice reference
- Generate speech — verify output sounds conditioned on reference
- Test on desktop Chrome first, then Safari
- Status: [ ]

---

### Phase 4 — Polish and hardening

#### P4-T1: Engine selector UI
- Let user choose: Web Speech (instant) / Kokoro (quality) / Pocket (cloning)
- Show model size and download status for each
- Status: [ ]

#### P4-T2: Safari iOS compatibility pass
- Test voice import (WAV, M4A, MOV) on physical iPhone
- Test Kokoro WASM fallback on Safari
- Test export (WebM vs OGG) on Safari
- Document any remaining gaps
- Status: [ ]

#### P4-T3: Offline mode
- Service Worker to cache index.html, engine JS, and downloaded models
- App works fully after first load with no network
- Status: [ ]

#### P4-T4: Output duration stat
- After generation, calculate and display total audio duration in Output screen
- Status: [ ]

---

## Execution Order
Phase 1 (done) → Phase 2 (Kokoro) → Phase 3 (Pocket Voice) → Phase 4 (Polish)

Start next: P2-T1 (Kokoro research) → P2-T2 (worker) → P2-T3 (engine update)

---

## File Map
```
myrepo/
  index.html              — UI + app logic (4 screens)
  engine/
    tts-engine.js         — TTS adapter (currently Web Speech API)
    opus-encoder.js       — Audio encoder (MediaRecorder)
    kokoro-worker.js      — PLANNED: Kokoro ONNX worker
    pocket-worker.js      — PLANNED: Pocket Voice ONNX worker
  TASKS.md                — This document
  README.md               — Product contract
  RELIABILITY_AUDIT.md    — Historical audit log
```

---

## Constraints (never violate)
- No server, no API calls for user data or inference
- No MP3 creation or export
- No upload of user voice, text, or generated audio
- All model downloads are static asset fetches only (no inference API)
- Export must verify container header before download
- Voice reference lock must be explicit and fingerprinted
