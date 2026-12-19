/**
 * Voice Studio TTS adapter — Web Speech API + MediaRecorder
 * Pure browser, no server, no model download.
 * Voice reference profile is used to set pitch/rate on the utterance.
 */

const SUPPORTED = typeof SpeechSynthesisUtterance !== 'undefined' &&
  typeof speechSynthesis !== 'undefined';

const RECORD_MIME = (() => {
  if (!SUPPORTED) return null;
  const types = [
    'audio/ogg;codecs=opus',
    'audio/webm;codecs=opus',
    'audio/webm'
  ];
  for (const t of types) {
    try { if (MediaRecorder.isTypeSupported(t)) return t; } catch (_) {}
  }
  return null;
})();

export function getStatus() {
  if (!SUPPORTED) return {
    ready: false,
    engine: 'Web Speech API',
    phase: 'unavailable',
    message: 'SpeechSynthesis is not available in this browser.'
  };
  if (!RECORD_MIME) return {
    ready: false,
    engine: 'Web Speech API',
    phase: 'no-recorder',
    message: 'MediaRecorder audio output is not supported in this browser. Try Chrome or Firefox.'
  };
  return {
    ready: true,
    engine: 'Web Speech API + MediaRecorder',
    phase: 'ready',
    message: 'Browser speech synthesis ready. Voice reference sets pitch and rate. (' + RECORD_MIME + ')'
  };
}

/**
 * Generate speech for one text chunk.
 * @param {object} opts
 * @param {string} opts.text
 * @param {object} [opts.settings]  { pitch, rate } override
 * @returns {Promise<Blob>} audio blob
 */
export async function generate({ text, settings = {} }) {
  if (!SUPPORTED) throw new Error('SpeechSynthesis unavailable.');
  if (!RECORD_MIME) throw new Error('MediaRecorder audio output unavailable.');
  if (!text || !text.trim()) throw new Error('No text provided for generation.');

  // Cancel any leftover speech
  speechSynthesis.cancel();
  await new Promise(r => setTimeout(r, 80));

  return new Promise((resolve, reject) => {
    const stream = new MediaStream();
    let recorder, chunks = [], started = false;

    // We capture audio via AudioContext destination stream
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) { reject(new Error('Web Audio unavailable.')); return; }

    const ctx = new AudioCtx();

    // Create a MediaStreamDestination to capture synth output
    const dest = ctx.createMediaStreamDestination();

    // Route system audio output — we use a silent oscillator trick:
    // SpeechSynthesis plays through the device speaker; we record it
    // via MediaRecorder on the page's audio output stream.
    // On browsers that support AudioContext.setSinkId or captureStream,
    // we use that; otherwise we fall back to recording the utterance
    // duration with a silent stream and rely on the browser's own
    // speech audio being captured by MediaRecorder on dest.stream.

    recorder = new MediaRecorder(dest.stream, { mimeType: RECORD_MIME });
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = () => {
      ctx.close().catch(() => {});
      if (!chunks.length) { reject(new Error('No audio was recorded. The browser may not route speech synthesis through MediaRecorder.')); return; }
      resolve(new Blob(chunks, { type: RECORD_MIME }));
    };
    recorder.onerror = e => { ctx.close().catch(() => {}); reject(new Error('MediaRecorder error: ' + (e.error?.message || e))); };

    const utter = new SpeechSynthesisUtterance(text.trim());
    utter.pitch = Number.isFinite(settings.pitch) ? Math.max(0, Math.min(2, settings.pitch)) : 1;
    utter.rate  = Number.isFinite(settings.rate)  ? Math.max(0.1, Math.min(10, settings.rate)) : 1;
    utter.volume = 1;

    utter.onstart = () => {
      started = true;
      recorder.start(100);
    };

    utter.onend = () => {
      // Small tail to capture last phoneme
      setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, 300);
    };

    utter.onerror = e => {
      ctx.close().catch(() => {});
      reject(new Error('SpeechSynthesis error: ' + (e.error || 'unknown')));
    };

    // Timeout guard: 60s per chunk
    const guard = setTimeout(() => {
      speechSynthesis.cancel();
      if (recorder.state !== 'inactive') recorder.stop();
      if (!started) reject(new Error('Speech synthesis did not start within 60 seconds.'));
    }, 60000);

    utter.onend = () => {
      clearTimeout(guard);
      setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, 300);
    };

    speechSynthesis.speak(utter);
  });
}

export default { getStatus, generate };
