/**
 * Voice Studio TTS adapter — VITS (ONNX Runtime Web) + Web Speech API fallback
 *
 * Primary:  @diffusionstudio/vits-web v1.0.3 (MIT)
 *           ONNX Runtime Web 1.18.0
 *           Voice model: en_US-hfc_female-medium (~63 MB, cached after first download)
 *           Source: https://huggingface.co/rhasspy/piper-voices (Apache 2.0)
 *
 * Fallback: Web Speech API (built-in, zero download, desktop Chrome/Edge/Firefox)
 *
 * Pure browser — no server, no API, no upload.
 */

const VITS_JS   = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/vits-web@1.0.3/dist/vits-web.js';
const ORT_JS    = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/ort.min.js';
const MODEL_URL = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/hfc_female/medium/en_US-hfc_female-medium.onnx';
const MODEL_KEY = 'voice-studio-vits-model-v1';

let _vits = null;          // vits-web module
let _voice = null;         // loaded voice instance
let _modelReady = false;
let _loadError = '';
let _loadProgress = 0;     // 0-100
let _onProgress = null;    // callback(pct, message)

const SPEECH_FALLBACK = typeof SpeechSynthesisUtterance !== 'undefined';
const RECORD_MIME = (() => {
  if (!SPEECH_FALLBACK) return null;
  for (const t of ['audio/ogg;codecs=opus','audio/webm;codecs=opus','audio/webm']) {
    try { if (MediaRecorder.isTypeSupported(t)) return t; } catch (_) {}
  }
  return null;
})();

export function getStatus() {
  if (_modelReady) return {
    ready: true,
    engine: 'VITS (ONNX Runtime Web)',
    phase: 'ready',
    message: 'Neural TTS ready. ~63 MB voice model loaded and cached.'
  };
  if (_loadError) return {
    ready: SPEECH_FALLBACK && !!RECORD_MIME,
    engine: _loadError.includes('fallback') ? 'Web Speech API (fallback)' : 'VITS loading failed',
    phase: _loadError.includes('fallback') ? 'fallback' : 'error',
    message: _loadError
  };
  if (_loadProgress > 0) return {
    ready: false,
    engine: 'VITS (loading…)',
    phase: 'loading',
    message: 'Downloading voice model… ' + _loadProgress + '%'
  };
  return {
    ready: false,
    engine: 'VITS (not started)',
    phase: 'idle',
    message: 'Call loadModel() to download the ~63 MB voice model (cached after first use).'
  };
}

/** Fetch with progress tracking, Cache Storage first */
async function fetchWithCache(url, label) {
  const cache = await caches.open(MODEL_KEY).catch(() => null);
  if (cache) {
    const hit = await cache.match(url).catch(() => null);
    if (hit) return hit.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url);
    xhr.responseType = 'arraybuffer';
    xhr.onprogress = e => {
      if (e.lengthComputable) {
        _loadProgress = Math.round(e.loaded / e.total * 100);
        _onProgress?.(_loadProgress, label + ' ' + _loadProgress + '%');
      }
    };
    xhr.onload = async () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(label + ' HTTP ' + xhr.status)); return;
      }
      const buf = xhr.response;
      if (cache) {
        await cache.put(url, new Response(buf.slice(0), {
          headers: { 'Content-Type': 'application/octet-stream' }
        })).catch(() => {});
      }
      resolve(buf);
    };
    xhr.onerror = () => reject(new Error(label + ' network error'));
    xhr.send();
  });
}

/** Load VITS model. Call once; subsequent calls are no-ops. */
export async function loadModel(onProgress) {
  if (_modelReady) return;
  if (_loadProgress > 0 && !_loadError) return; // already loading
  _onProgress = onProgress || null;
  _loadError = '';
  _loadProgress = 1;

  try {
    // 1. Load ONNX Runtime Web
    if (!window.ort) {
      await new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = ORT_JS;
        s.onload = res;
        s.onerror = () => rej(new Error('Failed to load ONNX Runtime Web from CDN.'));
        document.head.appendChild(s);
      });
    }

    // 2. Load vits-web module
    _vits = await import(VITS_JS).catch(e => { throw new Error('vits-web load failed: ' + e.message); });

    // 3. Download voice model (with cache)
    _onProgress?.(5, 'Downloading voice model (~63 MB, cached after first use)…');
    const modelBuf = await fetchWithCache(MODEL_URL, 'Voice model');

    // 4. Initialise voice
    _onProgress?.(95, 'Initialising voice…');
    const VitsVoice = _vits.Voice || _vits.default?.Voice;
    if (!VitsVoice) throw new Error('vits-web Voice class not found.');
    _voice = await VitsVoice.fromBuffer(new Uint8Array(modelBuf));

    _modelReady = true;
    _loadProgress = 100;
    _onProgress?.(100, 'Voice model ready.');
  } catch (e) {
    _loadError = e.message;
    _loadProgress = 0;
    // Try Web Speech fallback
    if (SPEECH_FALLBACK && RECORD_MIME) {
      _loadError = 'VITS unavailable (' + e.message + '). Using Web Speech API fallback — audio capture works on desktop Chrome/Edge.';
    }
    throw e;
  }
}

/** Generate speech for one text chunk. Returns audio Blob. */
export async function generate({ text, settings = {} }) {
  if (!text?.trim()) throw new Error('No text provided.');

  // --- VITS path ---
  if (_modelReady && _voice) {
    try {
      const speed = Number.isFinite(settings.rate) ? settings.rate : 1.0;
      // vits-web synthesize returns Float32Array PCM or a Blob depending on version
      const result = await _voice.synthesize(text.trim(), { speed });
      if (result instanceof Blob) return result;
      if (result instanceof Float32Array || ArrayBuffer.isView(result)) {
        return pcmToWav(result, 22050);
      }
      if (result?.audio) {
        if (result.audio instanceof Blob) return result.audio;
        return pcmToWav(result.audio, result.sampleRate || 22050);
      }
      throw new Error('Unexpected synthesize() return type.');
    } catch (e) {
      if (!SPEECH_FALLBACK) throw e;
      // fall through to Web Speech fallback
    }
  }

  // --- Web Speech API fallback ---
  if (!SPEECH_FALLBACK) throw new Error('No TTS engine available. Load the voice model first.');
  if (!RECORD_MIME) throw new Error('MediaRecorder not supported. Try Chrome or Firefox.');

  return speechFallback(text.trim(), settings);
}

function speechFallback(text, settings) {
  return new Promise((resolve, reject) => {
    speechSynthesis.cancel();
    setTimeout(() => {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) { reject(new Error('Web Audio unavailable.')); return; }
      const ctx = new AudioCtx();
      const dest = ctx.createMediaStreamDestination();
      const recorder = new MediaRecorder(dest.stream, { mimeType: RECORD_MIME });
      const chunks = [];
      recorder.ondataavailable = e => { if (e.data?.size > 0) chunks.push(e.data); };
      recorder.onstop = () => {
        ctx.close().catch(() => {});
        if (!chunks.length) { reject(new Error('No audio captured. Web Speech API may not route through MediaRecorder on this browser.')); return; }
        resolve(new Blob(chunks, { type: RECORD_MIME }));
      };
      recorder.onerror = e => { ctx.close().catch(() => {}); reject(new Error('Recorder error: ' + (e.error?.message || e))); };

      const utter = new SpeechSynthesisUtterance(text);
      utter.pitch  = Number.isFinite(settings.pitch) ? Math.max(0, Math.min(2, settings.pitch)) : 1;
      utter.rate   = Number.isFinite(settings.rate)  ? Math.max(0.1, Math.min(10, settings.rate)) : 1;
      utter.volume = 1;
      utter.onstart = () => recorder.start(100);
      const guard = setTimeout(() => {
        speechSynthesis.cancel();
        if (recorder.state !== 'inactive') recorder.stop();
        reject(new Error('Speech synthesis timed out.'));
      }, 60000);
      utter.onend = () => { clearTimeout(guard); setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop(); }, 300); };
      utter.onerror = e => { clearTimeout(guard); ctx.close().catch(() => {}); reject(new Error('SpeechSynthesis error: ' + (e.error || 'unknown'))); };
      speechSynthesis.speak(utter);
    }, 80);
  });
}

/** Convert Float32 PCM to WAV Blob */
function pcmToWav(pcm, sampleRate) {
  const n = pcm.length, size = 44 + n * 2, ab = new ArrayBuffer(size), v = new DataView(ab);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0,'RIFF'); v.setUint32(4, size - 8, true); str(8,'WAVE');
  str(12,'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true);
  v.setUint16(34, 16, true); str(36,'data'); v.setUint32(40, n * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    const x = Math.max(-1, Math.min(1, pcm[i]));
    v.setInt16(o, x < 0 ? x * 32768 : x * 32767, true); o += 2;
  }
  return new Blob([ab], { type: 'audio/wav' });
}

export default { getStatus, loadModel, generate };
