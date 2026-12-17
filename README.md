# Voice Studio — Pure Browser TTS

Voice Studio is a privacy-first, iPhone-oriented, pure-browser text-to-speech studio. GitHub Pages serves static application assets over HTTPS; all user files, voice references, scripts, inference, processing, and project storage must remain on the user's device.

## Product contract

- No application server, API, cloud TTS, remote processing, telemetry, or upload of user voice data.
- HTML/CSS/JavaScript are the application. Python is permitted only when compiled to browser-executable WebAssembly (for example, Pyodide); it must not start a server.
- Four contained screens: **Voice → Script → Produce → Output**.
- A locked reference voice must be the voice-conditioning input for every generated script chunk. Browser speechSynthesis is preview-only and must never be substituted for the locked voice.
- Never export MP3. WhatsApp-targeted audio is OGG/Opus where a local Opus encoder is available and verified. Never relabel WAV/WebM/MP4 bytes as OGG. If Opus encoding is unavailable on a device, explain that limitation and do not offer a fake Opus download.
- Project files and voice profiles are local to the browser origin. Users must export a backup before clearing site data or changing browser/device.

## Four-stage workflow

### 1. Voice
Import a supported audio reference (video-to-audio extraction from iPhone MOV/MP4 remains a compatibility work item and must be implemented with a local demux/decode path that works in iOS Safari; do not claim it works merely because the file picker accepts video); validate the actual decodable content rather than trusting the extension; preserve the original; create a sanitized working copy; inspect duration, sample rate, channels, clipping and silence; compute a SHA-256 fingerprint; require explicit user approval; then lock an immutable profile snapshot. Sanitization must be conservative and must not claim to remove noise or improve identity unless a real DSP operation was performed. The lock protects against accidental replacement; deliberate profile replacement creates a new version and requires re-approval.

### 2. Script
Import or paste text; preserve the original; clean only explicitly selected formatting; segment at sentence/paragraph boundaries; allow chunk review and edits; retain stable chunk IDs and order. Every production job records the locked profile fingerprint and script revision.

### 3. Produce
Run a genuine reference-conditioned TTS model locally in the browser (WebGPU/WebAssembly/WASM as supported). Pass the locked reference audio/profile and each script chunk to the same model configuration. Track per-chunk status, progress, output, errors and retry state. Never substitute the device's default voice or remote TTS. Browser SpeechSynthesis is a non-exportable preview feature only, not production generation.

The repository must not claim voice cloning works until a compatible local model, weights, tokenizer/configuration, runtime and iPhone memory/performance profile are bundled or explicitly installed as static same-origin assets and tested offline after initial load. The UI loads an optional same-origin ES module at `./engine/tts-engine.js`; it must export `generate({text, referenceAudio, referenceFingerprint, chunkId, chunkIndex, settings})` and return a real audio `Blob`. The adapter must guarantee reference-conditioned synthesis and report model readiness; it must not call remote endpoints. The optional `./engine/opus-encoder.js` module must export `encode(audioBlobs, {codec: 'opus', container: 'ogg'})` and return `{blob: Blob, codec: 'opus'}` with a genuine OGG/Opus stream. The UI validates the OGG container signature and codec declaration; model and encoder modules are intentionally not faked or stubbed. A missing model must produce a clear blocked state, not simulated success.

### 4. Output
Join chunks in order; inspect duration, peak, clipping and loudness; apply explicitly measured processing; encode WhatsApp-targeted audio as genuine OGG/Opus using a local encoder; verify container/codec before download. MP3 is prohibited in the UI and pipeline. A generic audio attachment is not guaranteed to become a WhatsApp voice-note bubble; WhatsApp controls that presentation. Export project backups with script, settings, profile metadata and required local assets.

## Architecture

- **Hosting:** GitHub Pages (static HTTPS only).
- **UI:** responsive HTML/CSS, four-step navigation, one-screen stage layout; internal scrolling only for long script/chunk lists where unavoidable.
- **Audio:** Web Audio API for decoding, waveform, analysis, resampling and PCM conversion; MediaRecorder only for supported recording MIME types.
- **Persistence:** IndexedDB for projects and binary assets; explicit JSON/project-package backup and restore.
- **Identity:** SHA-256 via Web Crypto; immutable profile version/fingerprint; no silent profile mutation.
- **Inference:** local WebGPU/WASM runtime and model assets served statically; no fetch to third-party APIs. Model/runtime selection is an explicit engineering gate because iOS Safari GPU, memory, threading and background-execution limits vary by device.
- **Python:** browser-executed Pyodide/WASM only when it adds value. No Python server, subprocess, local network service or external endpoint.
- **Export:** local Opus encoder/WASM is required for OGG/Opus. Detect and verify actual codec/container support. Do not rename file extensions to fake compatibility.

## Execution roadmap

1. **UI and project contract:** four-screen responsive interface; no global page scrolling; local project state; README architecture and acceptance criteria.
2. **Voice identity:** import, format validation, conservative sanitization, original retention, hash, approval, lock, profile versioning and replacement flow.
3. **Script preparation:** import, edit, deterministic segmentation, stable chunk IDs, revisioning and recovery.
4. **Local inference spike:** compare candidate open models/runtimes for reference-conditioned cloning on iPhone Safari; benchmark model size, peak memory, first-run download/storage, generation speed and output quality. Select only after a real device test.
5. **Generation orchestration:** local model adapter, voice-conditioned chunks, cancellation, retry, resumability and job integrity.
6. **Output pipeline:** join, analysis, mastering, local Opus encoder, OGG/Opus validation, WhatsApp share and backup.
7. **Device verification:** iPhone Safari portrait/landscape, Photos/Files import, large files, storage quota, interruption/reload, offline operation after assets are cached, export/share and low-memory handling.

## Acceptance criteria

- No API/server/cloud calls for user data or inference.
- Four stages only; each screen fits the target iPhone viewport without page-level vertical/horizontal scrolling at supported sizes.
- Voice import validates bytes, not extension; original is retained; sanitized copy is distinct; lock requires approval and records a fingerprint.
- Generation refuses to start unless a locked profile, non-empty script, compatible local model and required assets are available.
- Every chunk is generated by the same selected local model using the locked voice profile; no system-voice substitution.
- A missing/unsupported model or encoder is reported honestly.
- No MP3 creation, export option, or fallback.
- OGG downloads contain actual Opus audio in an OGG container; otherwise OGG export is unavailable.
- Project restore reproduces script, profile metadata, chunks and generated assets without a server.
- All core flows are tested on physical iPhone Safari, not only desktop emulation.

## Current implementation status

The interface and local workflow are being built incrementally. A browser-only UI and local audio utilities do not by themselves constitute voice cloning. The local reference-conditioned TTS model and OGG/Opus encoder must be integrated and device-tested before the product can be called a complete TTS studio.
