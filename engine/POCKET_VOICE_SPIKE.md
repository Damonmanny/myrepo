# Pocket Voice browser inference spike

**Status:** feasibility candidate; not integrated; not iPhone-verified  
**Review date:** 17 December 2026  
**Target:** pure-browser GitHub Pages app; iPhone Safari; local reference-conditioned synthesis

## Candidate and provenance

- Browser implementation: https://github.com/hemanth/pocket-voice
- ONNX export: https://huggingface.co/KevinAHM/pocket-tts-onnx
- Browser model Space: https://huggingface.co/spaces/KevinAHM/pocket-tts-web
- Original model: https://github.com/kyutai-labs/pocket-tts
- Browser wrapper licence: MIT (upstream README)
- ONNX model licence: CC BY 4.0 (export model card; retain attribution to Kyutai and export attribution to KevinAHM)

The browser implementation is a community port. The official Pocket TTS project describes its own Python runtime and points to community browser ports; do not describe this ONNX port as an official Kyutai browser runtime.

## Measured asset footprint from upstream listings

| Asset | Published size / version |
|---|---:|
| English `english_2026-04` ONNX bundle | 199 MB |
| All five currently listed browser bundles | 993 MB |
| SentencePiece browser tokenizer | about 4.0 MB |
| ONNX Runtime Web | 1.18.0 in upstream worker |

The English bundle contains five ONNX models, `bundle.json`, tokenizer model, BOS data and built-in voice data. Do not download all languages for the first iPhone spike.

## Source-level findings

1. The worker initializes ONNX Runtime Web, loads the English bundle and emits `model_status: ready` only after bundle initialization.
2. Reference encoding is a separate `encode_voice` request. Input must be mono Float32 PCM at 24 kHz; the resulting embedding is held in worker memory.
3. Generation is a `generate` request. The worker emits `audio_chunk` messages containing Float32 PCM and then `stream_ended`. A wrapper must collect all frames before returning a complete audio Blob.
4. Upstream currently imports ONNX Runtime from jsDelivr and fetches model files from a Hugging Face `main` URL. Both are mutable or externally versioned dependencies as currently written. Pin immutable versions/revisions and verify SHA-256 before release.
5. The worker imports `sentencepiece.js` relative to its own script path. Preserve this path correctly when vendoring under `engine/`.
6. Upstream's iOS shim replaces global messaging/importScripts behaviour and performs synchronous XHR plus `eval`. It must not be copied unchanged; it needs security/CSP review and responsiveness tests.
7. Upstream demo `app.js` contains an embedded silent MP3 audio-unlock sample. Do not copy the demo controller. Voice Studio remains MP3-free.

## Adapter contract for this app

The UI currently calls:

```js
await engine.generate({
  text,
  referenceAudio,
  referenceFingerprint,
  chunkId,
  chunkIndex,
  settings
});
```

The adapter must:
- expose explicit model readiness (not merely the existence of a `generate` function);
- load one selected language bundle and report model/runtime/tokenizer readiness;
- decode/resample the approved reference to 24 kHz mono Float32 PCM;
- encode the reference once and cache the worker-side embedding under its SHA-256 fingerprint;
- invalidate/re-encode when the locked fingerprint changes or the worker restarts;
- serialize generation requests, collect every PCM frame and return a correctly typed WAV Blob;
- preserve cancellation and worker errors, never treating a partial stream as a completed chunk;
- keep all user data and inference on-device.

## iPhone acceptance gates

- First load succeeds on the physical target iPhone in Safari over GitHub Pages HTTPS.
- English bundle downloads once, is cached, and survives reload; the app displays download and cache status.
- Cold and warm model load, peak memory, first-audio latency, real-time factor, thermal behaviour and long-script stability are measured.
- Safari remains responsive during model loading, reference encoding and generation; tab backgrounding and interruption recover safely.
- A consented reference produces recognizably conditioned speech; verify with repeatable prompts and listening tests.
- Generation remains local; inspect network activity to confirm no user audio, text, embedding or generated audio leaves the device.
- Offline generation succeeds after all required static assets are cached.
- Licence and attribution notices are present and versioned.

## Current outcome

**Do not integrate the upstream iOS shim unchanged. Do not claim iPhone support from the README alone.** Pocket Voice remains the first candidate because its source contains a genuine reference-encoding and ONNX inference path, but its model footprint and iOS execution strategy must pass physical-device tests before production integration.
