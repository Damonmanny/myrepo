# Voice Studio — Task Plan

## Goal
A working pure-browser voice studio:
- Import voice sample (audio file or extract from video/MOV)
- User types/pastes text
- App generates spoken audio using the voice reference
- Output capped at 5 minutes OR a user-set word count
- Export as OGG/Opus or WebM audio file

---

## Tasks

### T1 — Real TTS engine (engine/tts-engine.js)
Replace the stub with Web Speech API + MediaRecorder.
- Use `SpeechSynthesisUtterance` to speak each chunk
- Record output via `MediaRecorder` (audio/webm or audio/ogg;codecs=opus)
- Apply voice characteristics (pitch, rate) derived from the reference audio profile
- Export `getStatus()` and `generate()` matching the existing adapter contract
- Status: [ ]

### T2 — Real OGG/Opus encoder (engine/opus-encoder.js)
- Accept array of audio Blobs
- Concatenate via AudioContext + OfflineAudioContext
- Re-encode with MediaRecorder using audio/ogg;codecs=opus (Safari fallback: audio/webm)
- Verify OggS or webm container header before returning
- Export `encode(blobs, options)` matching existing contract
- Status: [ ]

### T3 — Script word/time limit (index.html)
- Add "Max words" input (default 750 ≈ 5 min at average speaking rate)
- Add "Max duration" display that estimates minutes from word count
- Enforce cap when user types: warn if over limit, trim on prepare
- Status: [ ]

### T4 — Wire generate button to real engine
- Remove the `window.VoiceStudioTTS` global check that blocks generation
- Load engine module at startup, confirm `getStatus().ready === true`
- Status: [ ]

### T5 — Smoke test
- Open index.html in browser
- Import a WAV file as voice reference
- Type 50 words of text
- Generate speech
- Play back result
- Export file
- Status: [ ]

---

## Execution order
T1 → T2 → T3 → T4 → T5
