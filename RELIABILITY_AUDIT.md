# Voice Studio reliability audit and repair

**Audit date:** 17 December 2026  
**Repository:** `Damonmanny/myrepo`  
**Primary implementation:** `index.html`  
**Scope:** Four-stage, pure-browser, on-device workflow.

## Executive finding

The product was being treated as if the four-stage workflow were implemented end to end, but the repository contains only the UI and early workflow plumbing. The actual local TTS engine and OGG/Opus encoder are absent. MOV is accepted by the picker but has no container demuxer. Those are capability gaps, not merely loading delays.

The baseline audit found that MOV was selectable but had no audio-track extraction path. The current implementation now attempts Safari-native local video playback and Web Audio capture; actual codec compatibility still requires physical iPhone verification.

The repair therefore has two responsibilities:
1. Make implemented operations observable, bounded where possible, and recoverable rather than leaving indefinite busy states.
2. Report missing capabilities as blocked, never as successful or silently simulated.

## Before: verified source findings

- The voice picker accepted `.mov`, but import passed the complete file directly to `AudioContext.decodeAudioData()`. There was no MOV/MP4 demuxing or audio-track extraction layer.
- Import could enter a confirmation-cancel path after setting the UI to Importing, then return without restoring a terminal status.
- Audio preparation converted the entire AudioBuffer in synchronous loops, potentially monopolizing the iPhone main thread on longer recordings.
- Script edits did not invalidate previously prepared chunks, so stale text sections could remain eligible for production.
- Section preparation did not enforce a locked reference voice at the point where chunks were created.
- TTS generation awaited each engine call without a deadline. A hung engine call could leave a chunk in Running indefinitely.
- Startup storage access and dynamic module loading had no bounded wait.
- Restore, preview, backup and export did not all expose consistent procedure status or failure states.
- The UI referenced `engine/tts-engine.js` and `engine/opus-encoder.js`, but those implementation files were not present. The `engine/` directory contained only `POCKET_VOICE_SPIKE.md`.

## After: changes committed

### Voice import and preparation
- File import now validates a non-empty file and waits for actual decode plus original-file retention before replacing the active reference.
- Cancelling replacement of a locked profile exits cleanly and reports that the existing profile was retained.
- File reading and native audio decoding have explicit deadlines and actionable errors.
- MOV now attempts local Safari-native video playback and Web Audio capture; unsupported codecs, missing audio, silent tracks, timeouts and mobile memory limits produce explicit failures.
- Mono PCM WAV conversion is asynchronous and yields between bounded processing blocks so the browser can repaint and the workflow monitor can update.
- Fingerprinting and prepared-audio storage are awaited before a profile is committed.
- Preparation success/failure receives a terminal status.

### Workflow monitor and reliability
- The classic workflow panel reports current stage, next action, operation detail and elapsed time.
- Startup, voice import/preparation, script import/segmentation, each production chunk, preview, export, backup and restore update the procedure monitor.
- Local database startup, file reads, audio decode, module loading, TTS chunks and OGG/Opus encoding have bounded waits and explicit failure states.
- IndexedDB write failures are surfaced with a backup recovery instruction.
- Download object URLs are retained briefly rather than revoked immediately after clicking the download link.
- A stop request during generation is explained honestly: the current engine call must finish or time out before the loop can stop.

### Script integrity
- Editing the script invalidates previously prepared chunks.
- Preparing chunks requires non-empty script text and a locked reference profile.
- Empty split results are filtered out.

## Before/after comparison

Compared the application source at baseline `64d5cfee831927cfaa8a3f319147252d0e88b4f8` with repaired source commit `dcb5edf0548c1312841422ab5c52efea9506c9c6` (ten commits ahead, none behind). At repository comparison snapshot `5bf2389d33ae5e4489e35f7f0ce86e096cafdd72`, the full repository was twelve commits ahead, none behind, with `index.html`, `README.md`, and `RELIABILITY_AUDIT.md` changed.

## Static verification performed

A GitHub read-back of the committed `index.html` passed 17 source-level assertions covering:
- bounded file read and audio decode;
- explicit MOV demuxer limitation;
- import commit only after successful decode and original retention;
- responsive WAV conversion;
- fingerprint-before-profile-commit;
- stale chunk invalidation and locked-voice requirement;
- production and encoder deadlines;
- startup/restore/preview monitors;
- visible local-save errors;
- delayed object-URL revocation;
- preservation of the four stages;
- honest blocked status when the TTS adapter is missing.

The inline JavaScript also passed a syntax compilation check. Isolated logic checks passed for sentence chunk splitting, paragraph-boundary preservation, empty-script handling, long-paragraph splitting, and mono PCM WAV header/sample-rate/channel/data-size generation using a synthetic audio buffer. These checks do **not** prove the page executes correctly in Safari or validate MOV codec support.

## Remaining blockers — do not describe as working

1. **MOV/MP4 extraction:** no local demuxer is present. The next implementation must use a pinned, same-origin browser-local demux/decode asset (for example, a carefully sized FFmpeg WASM build) and verify iOS Safari compatibility, memory footprint and codec support. Do not add a CDN/API dependency or claim MOV support based on the file input accept list.
2. **Reference-conditioned TTS:** `engine/tts-engine.js` and a tested model/runtime/weights are absent. Pocket Voice remains a feasibility candidate, not an integrated production engine. Production must remain blocked until it passes reference-conditioning, license, memory and physical-iPhone checks.
3. **OGG/Opus:** `engine/opus-encoder.js` and a real local encoder are absent. Export must remain disabled until a genuine OGG/Opus stream can be generated and verified.
4. **Physical-device verification:** no iPhone Safari runtime test was possible from this repository editing session. Test on the actual target iPhone with small and large WAV/M4A files, MOV files with supported/unsupported codecs, interruption/reload, low storage, script edits, missing model/encoder, generation timeout and export/share.
5. **Automated browser tests:** add a browser test harness for pure logic and desktop WebKit/Chromium smoke tests where available, while retaining physical iPhone Safari as the release gate.

## Acceptance criteria for the next implementation batch

- Every asynchronous operation visibly transitions through Waiting/Running/Completed/Failed/Timed out.
- Every operation terminates or times out with a useful recovery instruction; no busy indicator is left active after cancellation or error.
- A reference profile is committed only after valid audio decode, metadata extraction, original retention, WAV preparation and SHA-256 calculation.
- MOV is accepted only when a local demuxer extracts a real audio stream; video-only files fail clearly.
- Script edits invalidate old chunks and require re-segmentation.
- Production uses a real local model conditioned on the locked reference; no system voice or fake output.
- Export uses a real local Opus encoder and verifies OGG plus Opus headers; MP3 is never created.
- Physical iPhone Safari test evidence is recorded before declaring the app production-ready.

## Release status

**Reliability feedback improvements:** source changes committed and statically checked.  
**MOV import:** native Safari playback/audio capture implemented; physical iPhone codec verification pending.  
**TTS production:** blocked — adapter/model missing.  
**OGG/Opus export:** blocked — encoder missing.  
**Physical iPhone Safari test:** not performed.  


## MOV native extraction implementation (17 December 2026)

The app now attempts local MOV audio extraction through Safari's native media stack instead of calling `decodeAudioData()` on the MOV container. A temporary inline video element is connected to a Web Audio graph; a zero-gain output prevents audible playback while a ScriptProcessor captures decoded audio samples. The resulting mono AudioBuffer re-enters the existing reference import pipeline. The `video.play()` call occurs synchronously inside the file-picker handler's call stack before the first await, preserving the iOS user-activation requirement. The element is kept in the viewport at 2×2 px because Safari may stop offscreen media. The selected original MOV remains retained after extraction.

### Safety limits and failure handling

- Maximum MOV file size: 120 MB.
- Maximum MOV duration: 180 seconds.
- Rejects a missing audio track when Safari exposes audioTracks metadata.
- Rejects no captured samples and effectively silent output.
- Rejects Safari media decode/playback failures and extraction timeout.
- Always disconnects audio nodes, pauses/removes the video element, closes AudioContext and revokes the temporary object URL.
- No upload, API, CDN, external demuxer, MP3 conversion or MP3 output is involved.

### Isolated tests performed

- JavaScript syntax compilation: passed.
- Mocked successful stereo-to-mono capture: passed; sample values and output AudioBuffer metadata checked.
- Missing audio track: rejected with the expected actionable error; resources cleaned up.
- Silent track: rejected; resources cleaned up.
- Over-limit duration: rejected; resources cleaned up.
- Source check confirms MOV uses the native path directly and calls `video.play()` before the first await.

**Not tested:** actual MOV codec playback on the user's physical iPhone Safari. The mock tests validate capture orchestration and failure handling, not Apple's hardware decoder or codec compatibility. Keep MOV compatibility labelled as awaiting device verification until the user retries the same screen-recording file.
