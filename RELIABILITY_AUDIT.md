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

Compared baseline `64d5cfee831927cfaa8a3f319147252d0e88b4f8` with the current repair head `c3d86b194d9f5bfc10f911edd31a627da7a0873a`. GitHub reports 22 commits ahead and zero behind. The comparison includes `index.html`, `README.md`, and `RELIABILITY_AUDIT.md`.

## Static verification performed

The current GitHub read-back passed 13/13 source assertions covering the native MOV path, playback-before-await user-activation ordering, the Web Audio capture graph, silent output routing, viewport placement, file/duration guards, missing/silent audio rejection, resource cleanup, original-file retention, success/failure messaging and documentation consistency. The inline JavaScript passed syntax compilation. Mocked extraction tests passed for stereo-to-mono capture and correctly rejected missing audio, silent audio and over-limit duration; cleanup of AudioContext and temporary object URLs was verified in each case. These tests validate the orchestration code only, not Apple's native MOV decoder on a physical iPhone.

## Remaining blockers — do not describe as working

1. **MOV/MP4 extraction:** native Safari video playback and Web Audio capture are implemented. Verify the actual user-provided screen-recording MOV on the target iPhone, including its video/audio codecs, audio routing, interruption behaviour and memory use. Unsupported codecs remain a limitation; this is not a general-purpose demuxer.
2. **Reference-conditioned TTS:** `engine/tts-engine.js` and a tested model/runtime/weights are absent. Pocket Voice remains a feasibility candidate, not an integrated production engine. Production must remain blocked until it passes reference-conditioning, license, memory and physical-iPhone checks.
3. **OGG/Opus:** `engine/opus-encoder.js` and a real local encoder are absent. Export must remain disabled until a genuine OGG/Opus stream can be generated and verified.
4. **Physical-device verification:** no iPhone Safari runtime test was possible from this repository editing session. Test on the actual target iPhone with small and large WAV/M4A files, MOV files with supported/unsupported codecs, interruption/reload, low storage, script edits, missing model/encoder, generation timeout and export/share.
5. **Automated browser tests:** add a browser test harness for pure logic and desktop WebKit/Chromium smoke tests where available, while retaining physical iPhone Safari as the release gate.

## Acceptance criteria for the next implementation batch

- Every asynchronous operation visibly transitions through Waiting/Running/Completed/Failed/Timed out.
- Every operation terminates or times out with a useful recovery instruction; no busy indicator is left active after cancellation or error.
- A reference profile is committed only after valid audio decode, metadata extraction, original retention, WAV preparation and SHA-256 calculation.
- MOV is accepted only when Safari can play the local video and the app captures a real, non-silent audio stream; video-only or unsupported-codec files fail clearly.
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


## Multi-container detection and MOV test-fixture diagnosis (17 December 2026)

The user-provided screenshot showed `The MOV contains no audio track.` The test asset was inspected with the local `ffprobe` utility before changing the app. The actual file is a valid QuickTime MOV with two streams: H.264 video (640×360, 24 fps, 10 seconds) and AAC-LC mono audio (44.1 kHz, 10 seconds). This proves the error was not an absent audio stream in the supplied fixture.

Root cause: the importer treated `video.audioTracks.length === 0` as authoritative. That property is not a reliable cross-browser/iOS Safari test for whether a container contains audio. It caused a false negative before any audio samples could be captured. The check has been removed. The importer now judges audio presence by actual captured PCM sample count and signal energy, so a genuinely silent or video-only file still fails without trusting the metadata property.

### Multi-format changes

- Added lightweight file-signature detection for RIFF/WAVE, OggS, EBML/WebM, FLAC, MPEG audio and ISO-BMFF/QuickTime `ftyp` containers, with MIME/extension fallback.
- Added MP4 and M4V video-container selection to the native Safari media path; M4A remains on the audio decoder path.
- Added the detected container and detection method to workflow progress/success/error messages.
- Removed the accidental `.wa` accept suffix and added MP4/M4V to the picker.
- Audio files use browser-native `AudioContext.decodeAudioData()`; video containers use native Safari media playback routed into Web Audio capture.
- No Python runtime, Java runtime, server, CDN, third-party codec or network request is introduced into the app.

### Verification after fix

- The MOV fixture was independently verified to contain H.264 video and AAC-LC mono audio; 10 seconds, 44.1 kHz audio.
- Inline JavaScript syntax compilation passed.
- Source check confirms the unreliable `audioTracks` rejection is absent.
- Mocked native-capture test passed even when the mocked Safari element exposes `audioTracks: []`; 4,096 samples were captured and all resources were released.
- Existing capture failure handling for no usable samples, silence, timeout, unsupported media and duration/size limits remains in place.

**Remaining limitation:** isolated mocks and `ffprobe` cannot prove that the user's installed iOS Safari can decode and route the actual AAC stream. The same fixture must still be tried on the iPhone. Browser-native format support is codec- and OS-version-dependent; this is broad multi-container support, not a guarantee that every file carrying one of the listed extensions will decode. PCM WAV remains the dependable fallback.


### Workflow processing indicator

The shared workflow monitor now displays an animated `PROCESSING` spinner while a monitored operation is active. The active state is retained when progress callbacks update the monitor, and it clears when the operation reports success or failure. This complements elapsed-time text and the explicit next-action/error messages; it is not a substitute for a decoder timeout.


## Step 3 module-load failure diagnosis and repair (17 December 2026)

The iPhone screenshot showed `Local TTS adapter unavailable: Importing a module script failed.` The UI dynamically imports `./engine/tts-engine.js` at startup, but that path returned GitHub 404 on `main`. The repository contained only `engine/POCKET_VOICE_SPIKE.md`; there was no adapter JavaScript module, no local TTS runtime/model bundle and no `engine/opus-encoder.js`.

### Root cause

The visible failure was a genuine missing static ES module, not an audio import issue, not a Safari decode error and not a slow model initialization. The earlier UI was trying to import a path that did not exist. Creating a real adapter boundary fixes that missing-module failure while preserving the truthful production block.

### Repair

Added `engine/tts-engine.js`. It exports the exact adapter contract (`getStatus()` and `generate()`) and reports a structured `ready: false` state with an explicit message that the model runtime and weights are not integrated. Calling `generate()` rejects with a clear explanation and never fabricates audio. This allows the app to distinguish module availability from model readiness.

### Verification and remaining work

- Confirmed before repair that `engine/tts-engine.js` returned 404.
- Confirmed after repair that the new file exists on `main` and its source is a valid ES module.
- The UI readiness gate requires `status.ready === true`, a callable `generate`, a locked profile and prepared script chunks; the diagnostic adapter deliberately fails the readiness gate.
- No model weights, tokenizer, ONNX runtime or inference code were added. No remote inference or API calls were introduced.
- `engine/opus-encoder.js` is still absent; OGG/Opus export remains unavailable by design.
- Physical iPhone Safari deployment verification remains outstanding.

**Result:** the missing-module error is addressed at source level. Step 3 will now report the actual remaining blocker (model/runtime not integrated) rather than an opaque module import failure. This does not yet enable speech generation.


## Browser module-loader repair and smoke-test results (17 December 2026)

The Step 3 screenshot reported `Importing a module script failed.` The repository now contains `engine/tts-engine.js`, but the application previously performed a bare dynamic import and exposed only the browser's generic module-load message. The startup loader now resolves same-origin module URLs from `document.baseURI`, adds a build query to avoid stale cached modules, performs a bounded no-cache fetch first, validates HTTP success and JavaScript MIME type, then dynamically imports the exact URL. Errors include the module role, HTTP/MIME failure or module evaluation path. Startup no longer reports an unqualified ready state when the speech model is unavailable. The Output screen reports the missing OGG/Opus encoder explicitly.

**Smoke tests run against the committed source:** inline application script parsed successfully; adapter module syntax/contract parsed; `getStatus()` and `generate()` exports exist; adapter reports `ready: false`; `generate()` rejects with the explicit not-integrated message; same-origin loader, HTTP/MIME checks, cache-busting and partial-readiness handling are present; no system speech synthesis or MP3 fallback is used. These are source/contract checks, not a real browser or physical iPhone test.

**Remaining functional blockers:** ONNX Runtime Web, a compatible Pocket TTS ONNX model and tokenizer are not installed; the adapter is diagnostic-only. `engine/opus-encoder.js` is still missing. Thus the module-load diagnosis is improved and the missing adapter path is present on `main`, but speech production and OGG export are not yet functional. GitHub Pages deployment and physical Safari verification must still be checked after publication.


## Startup and storage flow repair (18 December 2026)

### Before

The application immediately opened IndexedDB on every launch, without asking whether the user wanted local project persistence. The startup operation then restored the entire saved project and synchronously reconstructed/decoded the prepared voice audio before checking the TTS and OGG modules sequentially. The workflow monitor wrapped these independent tasks in one message, so it could continue to say it was opening IndexedDB while later work (including audio decoding) was taking place. IndexedDB `blocked` was not handled, and a timeout on the outer Promise race did not cancel or close a late database connection.

### After

- Added a first-launch storage choice: **Save on this device** or **Session only**. Explicit device approval is remembered in localStorage; session-only is not remembered and skips IndexedDB entirely.
- Explained the browser-managed storage boundary and the need for portable project backups. Requested `navigator.storage.persist()` where supported; a grant is not assumed.
- Started local TTS and OGG/Opus module checks concurrently with project restoration, using `Promise.allSettled` so one optional module failure does not block the other checks or the usable Voice/Script screens.
- Split startup from audio decoding. Project metadata and profile details restore first; prepared reference audio is decoded only when the user requests preview or preparation.
- Added profile duration/sample-rate/channel metadata for new prepared references.
- Added IndexedDB `blocked`, `error`, version-change and 9-second timeout handling. Connections that arrive after a failed/expired open request are closed. Project record reads retain their own 12-second timeout.
- Session-only mode does not write to IndexedDB. Users can still create an explicit project backup from Output.

### Verification performed

- Inline application JavaScript parsed successfully after each committed change.
- Structural assertions passed for consent gating, remembered device choice, session-only database bypass, parallel module checks, persistent-storage request, lazy reference decoding and bounded database/project operations.
- `openDB()` was exercised with mocked IndexedDB success, blocked and error events; all three paths produced their expected outcomes.
- Source read-back confirmed the changes are on `main`.

### Remaining verification

These are source and mocked API tests, not a real iPhone Safari session. Still required: test first-launch consent, returning-user consent, session-only mode, existing project restore, large reference audio, reload/recovery and backup/restore on the target iPhone. The diagnostic TTS adapter and missing OGG/Opus encoder remain separate functional blockers; this repair does not claim speech generation or OGG export now works.


**Additional failure-path check:** if the user-approved IndexedDB open/restore path fails, Voice Studio now disables persistence for that session, clears the remembered on-device consent choice and continues in memory-only mode instead of leaving saves silently pointed at a missing database. The user is asked to choose again on the next launch. The final mocked IndexedDB open tests passed for success, blocked and error events.


**Restored workflow-state correction:** loading an existing project now resets the visible workflow to Voice (rather than allowing persisted `active` state to disagree with the initially displayed screen), clears stale job/stop flags, converts interrupted `running` sections into retryable failed sections, and recalculates the Script Next button from the restored script, sections and locked profile. This prevents a restored project from presenting a stale step indicator or a permanently running job.


Recovered project records are now normalized before rendering: script text is coerced to a safe string, chunk/take collections are validated as arrays, malformed chunk entries are filtered, and restored Script gating tolerates absent script text. This prevents incomplete or older saved records from throwing during restoration.


## 2026-12-18 follow-up: startup and import spinner root cause

The previous reliability pass missed a critical source-level regression: the application called `monitorBegin`, `monitorEnd`, `guide`, `withTimeout`, and `identifyMediaFile`, but none of those helpers were defined in the shipped inline script. This caused the startup path to throw before storage/module tasks began, and the voice import path to throw immediately after setting the Importing pill—leaving the visible UI in a stale busy state.

Repairs pushed to `main`:
- Added the missing workflow monitor helpers and explicit PROCESSING / DONE / CHECK / FAILED states.
- Added a bounded `withTimeout` helper used by storage restoration, media decoding, file reads and module loading.
- Added local media identification for MOV/MP4/M4V and supported audio types using file extension and browser MIME type.
- Bounded the browser persistent-storage permission request to five seconds so it cannot hold startup indefinitely.
- Kept the workflow monitor in its active processing state while MOV playback time updates; progress updates no longer mark the extraction complete.

Verification performed:
- Inline JavaScript syntax check passed.
- Mocked startup flow passed for both session-only and on-device storage choices.
- Eight helper-level runtime checks passed: MOV, MP4, M4A and WAV classification; unknown-type rejection; processing monitor state; failure monitor state; timeout rejection.
- Actual iPhone Safari MOV decoding and physical IndexedDB behavior still require device verification; mocked tests do not establish codec support for every MOV file.
## 2026-12-19 follow-up: workflow navigation repair

### User-visible failure
The Voice screen showed a locked profile and an enabled Next button, but tapping Next did not change screens. The four tabs and Back controls were also not connected to a navigation handler.

### Root cause
The current index.html assigned click handlers that called go(1), go(2) and go(3), but no go() function existed in the shipped inline script. The tab buttons had data-go attributes but no click listeners, and the Back buttons had no listeners. This is a direct JavaScript reference error, not a storage delay or media-processing issue.

### Repair committed
- Added a single navigation function that activates the requested screen, updates the active tab, scrolls the screen to its top and synchronizes S.active with the workflow monitor.
- Added tab and Back button event handlers; Back now returns to the nearest previous step whose prerequisites are satisfied, including when Output is opened early for backup/restore.
- Added prerequisite checks: Voice must be locked before Script; Script must contain text and prepared sections before Produce; the Next action into Output requires every production section to contain completed audio.
- Kept Output reachable from its tab even when production is incomplete so users can still access project backup and restore tools. Export remains disabled until genuine generated audio and a real Opus encoder are available.
- Tab completion markers now reflect actual completed prerequisites rather than merely appearing before the selected tab.

### Verification
- Inline application JavaScript syntax compilation passed.
- Nine navigation-gate tests passed, covering locked/unlocked voice, script and section prerequisites, output-tab utility access, incomplete/complete production and invalid step rejection.
- Seven mocked screen-transition tests passed, covering Voice to Script, blocked Produce navigation, Script to Produce, Output-tab access, Back navigation from an empty or partially completed project, and successful Output Next after completed takes.
- GitHub read-back confirmed the navigation function, tab/Back handlers and existing Voice/Script/Produce/Output action handlers are present on main.

### Remaining functional blockers
This navigation repair does not install the missing speech-generation or export dependencies. The current engine/tts-engine.js is deliberately a diagnostic adapter with ready: false; it confirms that no reference-conditioned TTS model/runtime/weights are integrated. The repository also has no engine/opus-encoder.js. Therefore actual speech generation and OGG/Opus export remain blocked and must not be reported as working. Voice import/prepare/lock and Script preparation can be exercised separately; physical iPhone Safari media decoding and storage behaviour still require device testing.

## 2026-12-19 follow-up: local VITS browser verification

### Result
- The TTS adapter was repaired to use the `download()` and `predict()` API exported by `@diffusionstudio/vits-web` v1.0.3.
- A live Chromium browser downloaded and cached the 63 MB `en_US-hfc_female-medium` model.
- The adapter reached `ready: true` and generated a real WAV Blob of 97,324 bytes for a short test sentence.
- Generation completed in approximately 15.8 seconds after model load.

### Remaining limitation
- This result verifies local neural synthesis, not reference-conditioned voice cloning.
- VITS does not use the locked reference profile.
- Pocket Voice remains the reference-cloning candidate and is not integrated or iPhone-verified.
- Genuineness and browser support of OGG/Opus export still require physical-device verification.

## 2026-12-19 follow-up: refresh persistence privacy

The app no longer automatically restores the last saved project on every reload. Reloading always shows the storage-choice dialog:

- “Save on this device” opens IndexedDB and explicitly restores the saved project.
- “Session only” skips IndexedDB and starts an empty in-memory session.

This prevents a refresh from silently retaining or reopening the previous voice/profile/script. The browser-previous project remains in IndexedDB only until the user explicitly chooses on-device restore or starts a new project.
