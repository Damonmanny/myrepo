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
Import a supported audio reference. For MOV, the app attempts local extraction through Safari's native HTML video decoder and a Web Audio capture graph; it does not upload the recording or download a third-party demuxer. This path depends on Safari supporting the specific MOV video/audio codecs and must be verified on the target iPhone. Validate actual decoded audio rather than trusting the extension; preserve the original; create a sanitized working copy; inspect duration, sample rate, channels, clipping and silence; compute a SHA-256 fingerprint; require explicit user approval; then lock an immutable profile snapshot. Sanitization must be conservative and must not claim to remove noise or improve identity unless a real DSP operation was performed. The lock protects against accidental replacement; deliberate profile replacement creates a new version and requires re-approval.

### 2. Script
Import or paste text; preserve the original; clean only explicitly selected formatting; segment at sentence/paragraph boundaries; allow chunk review and edits; retain stable chunk IDs and order. Every production job records the locked profile fingerprint and script revision.

### 3. Produce
Run a genuine reference-conditioned TTS model locally in the browser (WebGPU/WebAssembly/WASM as supported). Pass the locked reference audio/profile and each script chunk to the same model configuration. Track per-chunk status, progress, output, errors and retry state. Never substitute the device's default voice or remote TTS. Browser SpeechSynthesis is a non-exportable preview feature only, not production generation.

The repository must not claim voice cloning works until a compatible local model, weights, tokenizer/configuration, runtime and iPhone memory/performance profile are bundled or explicitly installed as static same-origin assets and tested offline after initial load. The UI loads a same-origin adapter boundary at `./engine/tts-engine.js`; the current module is intentionally diagnostic-only and reports `ready: false` until a real runtime and model are integrated. It is not a speech generator. The UI loads an optional same-origin ES module at `./engine/tts-engine.js`; it must export `generate({text, referenceAudio, referenceFingerprint, chunkId, chunkIndex, settings})` and return a real audio `Blob`. The adapter must guarantee reference-conditioned synthesis and report model readiness; it must not call remote endpoints. The optional `./engine/opus-encoder.js` module must export `encode(audioBlobs, {codec: 'opus', container: 'ogg'})` and return `{blob: Blob, codec: 'opus'}` with a genuine OGG/Opus stream. The UI validates the OGG container signature and codec declaration; model and encoder modules are intentionally not faked or stubbed. A missing model must produce a clear blocked state, not simulated success.

### 4. Output
Join chunks in order; inspect duration, peak, clipping and loudness; apply explicitly measured processing; encode WhatsApp-targeted audio as genuine OGG/Opus using a local encoder; verify container/codec before download. MP3 is prohibited in the UI and pipeline. A generic audio attachment is not guaranteed to become a WhatsApp voice-note bubble; WhatsApp controls that presentation. Export project backups with script, settings, profile metadata and required local assets.

## Architecture

- **Hosting:** GitHub Pages (static HTTPS only).
- **UI:** responsive HTML/CSS, four-step navigation, one-screen stage layout; internal scrolling only for long script/chunk lists where unavoidable.
- **Audio:** Web Audio API for decoding, analysis, resampling and PCM conversion. MOV uses native Safari video playback routed through a zero-gain Web Audio capture graph; the video element stays within the viewport because iOS Safari can pause offscreen media. MediaRecorder is used only for supported recording MIME types.
- **Persistence:** user-approved on-device IndexedDB for projects and browser-managed data; session-only mode without a database; browser persistence requested where supported; explicit JSON/project-package backup and restore. Cloud storage is deliberately deferred until the local release is stable.
- **Startup persistence:** refresh/reload always presents the storage choice. “Save on this device” opens IndexedDB and restores the previous project; “Session only” starts an empty in-memory session without reading or writing project state.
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
7. **Device verification:** iPhone Safari portrait/landscape, PCM WAV/M4A/MP3/AAC and OGG/WebM/FLAC decode where supported, MOV/MP4/M4V native extraction (including Photos screen recordings), codec variants, audio-only/video-only containers, silent streams, 120 MB file guard, 180-second video guard, storage quota, interruption/reload, offline operation after assets are cached, export/share and low-memory handling.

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


## Local model feasibility review (17 December 2026)

The first implementation spike should evaluate **Pocket TTS through the community Pocket Voice ONNX/WebAssembly browser port**. Its project documentation explicitly claims an iOS Safari-compatible path, browser-only ONNX Runtime Web execution, reference-voice conditioning, and English/German/Italian/Portuguese/Spanish support. This is the best first candidate for a real-device feasibility test, not yet an approved production dependency. Verify upstream model terms (Kyutai Pocket TTS is CC BY 4.0), attribution, the exact ONNX export provenance, model size, and memory behaviour before integrating. References: https://github.com/hemanth/pocket-voice and https://huggingface.co/kyutai/pocket-tts (model card).

**ZONOS3-Mini** is the quality/multilingual comparison candidate: its model weights are Apache 2.0, runtime MIT, it supports 43 languages and includes an in-browser WebGPU implementation. However, its published web build is about 4.5–5.3 GB; first-load backbone/decoder is around 1 GB and voice-cloning encoder/teacher assets add roughly 2.8 GB. This is a substantial iPhone download/storage/memory risk, so do not make it the default without physical-device measurements. References: https://github.com/Zyphra/ZONOS3-Mini and https://huggingface.co/blog/Zyphra/zonos3-mini.

**Not selected as primary candidates yet:**
- VocoLoco/OmniVoice: impressive browser voice-cloning implementation, but its documented cloning download is about 2.7 GB and its model weights are CC BY-NC; the non-commercial model restriction makes it unsuitable as an assumed general product dependency. Reference: https://github.com/Magkino/vocoloco_tts.
- VoxShot/Chatterbox: useful browser implementation reference, but its current README marks Safari as unsupported, English-only, and reports a much slower WASM fallback. Reference: https://github.com/m96-chan/voxshot.


### Pocket Voice source audit

A source-level review of `hemanth/pocket-voice` confirms it is more than a marketing demo: the implementation decodes an uploaded reference in-browser, resamples to 24 kHz, passes PCM to an ONNX worker for voice encoding, and sends generation requests through that same local worker. Its iOS path uses a main-thread worker shim because the project reports memory constraints compiling WASM inside iOS Web Workers. The project README claims Mobile Safari compatibility; this is a candidate claim to verify on the actual target iPhone, not our own test result.

Important changes required before adoption:
- Replace its jsDelivr ONNX Runtime dependency and Hugging Face model URLs with pinned, audited static assets under our controlled same-origin/static-asset strategy. These are model/library file downloads, not inference APIs; inference must remain local.
- Audit and remove its embedded silent MP3 audio-unlock sample so the application contains no MP3 generation or MP3 asset path.
- Keep its MIT attribution and the Pocket TTS model's CC BY 4.0 attribution/terms.
- Adapt the worker protocol to our locked-profile fingerprint, stable script chunk IDs, per-chunk retry and local project recovery.
- Retain the upstream iOS main-thread/WASM memory strategy only after measuring actual device memory and responsiveness.

Source audit references: https://github.com/hemanth/pocket-voice (MIT browser wrapper); https://github.com/kyutai-labs/pocket-tts and https://huggingface.co/kyutai/pocket-tts (CC BY 4.0 model family). The model's upstream project describes a 100M-parameter CPU-capable model and lists browser implementations as community ports; do not confuse the Python CPU runtime with browser inference.

### Required model spike before integration

1. Test Pocket Voice on the actual target iPhone Safari, not only a desktop or mobile emulator.
2. Measure initial model download, IndexedDB/Cache Storage footprint, peak memory, cold start, warm generation speed, thermal behaviour, background interruption and long-script stability.
3. Verify real reference similarity and intelligibility using consented test recordings and repeatable evaluation prompts.
4. Confirm the exact model weights and runtime licenses permit the intended use and retain required attribution.
5. Confirm all model downloads are static asset transfers only; inference and user content remain on-device. Provide a user-visible model download/cache state and an offline-after-download mode.
6. If Pocket Voice fails on iPhone, benchmark a smaller quantized Pocket TTS ONNX export or another local model before considering the larger ZONOS3-Mini option.

Do not merge an engine as production-ready until these checks pass. Keep the engine adapter boundary so the UI does not become coupled to one model.

## Current implementation status

**Current implementation status:** the four-screen workflow is implemented; reference audio can be imported, decoded, prepared as mono WAV, fingerprinted and explicitly locked; scripts can be imported and segmented; project backup and restore are available. The same-origin `engine/tts-engine.js` adapter now integrates `@diffusionstudio/vits-web` v1.0.3 and ONNX Runtime Web 1.18.0. A live browser test downloaded and cached the 63 MB English Piper model, reached ready status and synthesized a real WAV Blob; this is a local neural voice, not reference-conditioned voice cloning. Production remains gated for Pocket Voice cloning. `engine/opus-encoder.js` exists, but its MediaRecorder fallback is not evidence of verified Opus export and must be browser-tested before OGG is advertised. MOV import uses native Safari playback and capture, while physical iPhone Safari verification remains pending. Source syntax and 97/97 adapter-contract smoke checks pass.


### Pocket Voice integration audit (17 December 2026)

The first browser inference candidate is the community project [hemanth/pocket-voice](https://github.com/hemanth/pocket-voice), not an official Kyutai WebAssembly runtime. Its worker is a useful implementation reference and demonstrates a real ONNX Runtime Web pipeline, but it is not a drop-in adapter for this app.

Verified source facts:
- The English `english_2026-04` ONNX bundle is listed as **199 MB**. The five bundles currently exposed by the referenced browser Space total about **993 MB**; the initial product spike should download English only.
- The browser port currently pins ONNX Runtime Web to **1.18.0**, but loads it from jsDelivr and fetches model files from a mutable Hugging Face `main` URL. Before adoption, both dependencies must be pinned to immutable revisions and checked against expected SHA-256 hashes.
- The browser port uses a roughly **4 MB** `sentencepiece.js` tokenizer asset. Its worker emits Float32 PCM chunks and uses a separate `encode_voice` message to compute a reference voice embedding; our adapter must resample the approved reference to 24 kHz mono, encode it once per worker/profile fingerprint, and collect PCM output into a real audio Blob for each stable script chunk.
- The upstream iOS compatibility path uses a main-thread worker shim that overrides global `postMessage` / `importScripts` and uses synchronous XHR plus `eval`. Do **not** vendor that shim unchanged. It needs a security/CSP and responsiveness redesign, or the worker path must pass physical-device tests without it.
- The upstream demo controller contains an embedded silent MP3 audio-unlock sample. Do not copy that controller or its MP3 asset path into Voice Studio. Our product must remain MP3-free.
- The upstream worker's current language bundle list is English, German, Italian, Portuguese and Spanish. Treat those as the browser port's actual available bundles; do not claim all languages supported by the official Pocket TTS project are available in this ONNX port.

Required adapter behaviour:
1. Expose a readiness method that becomes true only after the model, tokenizer, ONNX Runtime and selected language bundle have loaded successfully.
2. Encode the prepared reference audio and bind the resulting worker-side voice embedding to the exact locked profile SHA-256. A profile change invalidates the cached embedding.
3. Generate one script chunk at a time; collect all PCM frames; return a WAV Blob with the actual sample rate and channel count. Propagate worker errors and cancellation without marking partial audio complete.
4. Keep model and runtime downloads as static assets only. No user recording, script, voice embedding or generated audio may be sent to a service.
5. Verify model asset hashes, licence/attribution notices, cache persistence, offline reload, Safari memory use and generation quality before declaring the engine production-ready.

**Decision:** Pocket Voice remains the first feasibility candidate, not an integrated or verified engine. The 199 MB English bundle plus runtime/tokenizer footprint and its iOS main-thread workaround make physical iPhone testing a release gate. The current app must continue to block production until a real adapter reports model readiness and returns reference-conditioned audio. No desktop-only result may be described as iPhone verification.


## Reliability audit and repair status (17 December 2026)

A source-level reliability pass has been applied to `index.html`. The workflow now reports operation state and elapsed time for startup, reference import/preparation, script import/segmentation, per-section production, output preview/export, and project backup/restore. File decoding, IndexedDB startup, adapter loading, production sections, encoding, and backup reads have bounded waits with explicit failure states. Audio-to-WAV preparation yields between processing blocks so the iPhone UI can repaint instead of being blocked by one long synchronous loop. A replacement reference is not committed until decoding and original-file retention succeed. Editing script text invalidates stale prepared chunks; segmentation now requires a locked reference and non-empty text.

**Media compatibility:** the importer identifies common containers from file signatures (WAV/RIFF, Ogg, WebM/EBML, FLAC, MPEG audio and ISO-BMFF/QuickTime `ftyp`) and chooses the browser-native decoder path. Audio containers use Web Audio `decodeAudioData()`; MOV/MP4/M4V video containers use Safari's native media element plus Web Audio capture. The picker accepts WAV, M4A, MP3, AAC, OGG/Opus, WebM, FLAC, MOV, MP4 and M4V, but acceptance is not a promise that every codec variant is supported by every Safari version. The app verifies actual decoded samples, not the non-standard `audioTracks` metadata property. The supplied 10-second MOV test asset has been independently inspected: H.264 video plus AAC-LC mono audio at 44.1 kHz. Physical iPhone Safari verification remains required. MOV/video imports are limited to 120 MB and 180 seconds; silent or undecodable streams fail explicitly. PCM WAV is the recommended cross-browser fallback.

**Production/export remain blocked by missing implementation files:** `engine/tts-engine.js` and `engine/opus-encoder.js` are referenced by the UI but do not exist. The `engine/` directory currently contains only `POCKET_VOICE_SPIKE.md`. Therefore the UI must not claim that speech generation or OGG/Opus export is operational. The local model and encoder integration remain separate engineering deliverables; do not add simulated output or a system-voice substitution.

Physical iPhone Safari testing has not been performed from this source-editing environment. Source read-back and structural assertions are not a substitute for runtime verification. See [RELIABILITY_AUDIT.md](./RELIABILITY_AUDIT.md) for the before/after comparison, remaining blockers, and device acceptance checklist.


## Storage consent and startup flow (18 December 2026)

The first visit now asks the user to choose **Save on this device** or **Session only** before opening IndexedDB. The on-device choice is remembered after explicit approval; session-only is not remembered and does not open the project database. The app explains that IndexedDB is browser-managed storage, not unrestricted access to the iPhone filesystem, and that browser eviction/clearing remains possible. After approval it requests `navigator.storage.persist()` when supported, while retaining project backup/restore as the portable recovery mechanism. Cloud storage is not part of this pure-browser release.

Startup now runs local TTS-adapter and OGG/Opus-encoder checks concurrently with local project restoration. The shared workflow monitor reports one overall startup operation, while the Voice/Produce/Output panels show their own module status. IndexedDB open handles `blocked`, `error`, version-change and a 9-second internal timeout; late connections are closed. Project reads have a separate 12-second timeout. If local storage fails after consent, the app falls back to session-only mode, clears the remembered device choice and leaves Voice/Script usable. Restoration also resets navigation to Voice, clears stale job-running flags, marks interrupted sections retryable and recalculates the Script-to-Produce gate. Saved prepared voice audio is no longer decoded during startup: only profile metadata is restored, and audio decoding is lazy when the user previews or prepares the reference. Newly prepared profiles persist duration, sample rate and channel metadata so the Voice screen can populate without decoding the audio.

**Source checks:** inline script syntax passed; storage-consent gate and remembered on-device choice are present; session-only bypasses IndexedDB; module checks use `Promise.allSettled`; startup does not decode saved voice audio; lazy decode is wired to preview/preparation; persistence request and bounded database/project operations are present. IndexedDB open was exercised with mocked success, blocked and error request events. These checks do not replace iPhone Safari runtime testing.
