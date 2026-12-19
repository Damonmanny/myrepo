/**
 * Voice Studio OGG/Opus encoder
 * Concatenates audio blobs via OfflineAudioContext,
 * re-encodes with MediaRecorder (ogg/opus or webm fallback).
 */

const MIME_PREFERENCE = [
  'audio/ogg;codecs=opus',
  'audio/webm;codecs=opus',
  'audio/webm'
];

function bestMime() {
  for (const t of MIME_PREFERENCE) {
    try { if (MediaRecorder.isTypeSupported(t)) return t; } catch (_) {}
  }
  return null;
}

/**
 * Decode a Blob to AudioBuffer
 */
async function decodeBlob(blob) {
  const C = window.AudioContext || window.webkitAudioContext;
  const ctx = new C();
  try {
    const ab = await blob.arrayBuffer();
    return await ctx.decodeAudioData(ab);
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Concatenate AudioBuffers into one OfflineAudioContext render
 */
async function concat(buffers) {
  const rate = buffers[0].sampleRate;
  const channels = 1;
  const totalLength = buffers.reduce((s, b) => s + b.length, 0);
  const offline = new OfflineAudioContext(channels, totalLength, rate);
  let offset = 0;
  for (const buf of buffers) {
    const src = offline.createBufferSource();
    src.buffer = buf;
    src.connect(offline.destination);
    src.start(offset / rate);
    offset += buf.length;
  }
  return offline.startRendering();
}

/**
 * Encode a rendered AudioBuffer to Blob via MediaRecorder
 */
function encodeBuffer(audioBuffer, mimeType) {
  return new Promise((resolve, reject) => {
    const C = window.AudioContext || window.webkitAudioContext;
    const ctx = new C({ sampleRate: audioBuffer.sampleRate });
    const dest = ctx.createMediaStreamDestination();
    const src = ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(dest);

    const recorder = new MediaRecorder(dest.stream, { mimeType });
    const chunks = [];
    recorder.ondataavailable = e => { if (e.data?.size > 0) chunks.push(e.data); };
    recorder.onstop = () => {
      ctx.close().catch(() => {});
      if (!chunks.length) { reject(new Error('Encoder produced no output.')); return; }
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.onerror = e => { ctx.close().catch(() => {}); reject(new Error('Encoder error: ' + (e.error?.message || e))); };

    recorder.start(100);
    src.start(0);
    src.onended = () => setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop(); }, 300);

    // Guard: duration + 30s
    const guard = setTimeout(() => {
      if (recorder.state !== 'inactive') recorder.stop();
    }, (audioBuffer.duration * 1000) + 30000);
    recorder.onstop = () => {
      clearTimeout(guard);
      ctx.close().catch(() => {});
      if (!chunks.length) { reject(new Error('Encoder produced no output.')); return; }
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });
}

/**
 * Main export: encode array of audio Blobs into one container file.
 * @param {Blob[]} audioBlobs
 * @param {object} options  { codec, container }
 * @returns {Promise<{blob: Blob, codec: string}>}
 */
export async function encode(audioBlobs, options = {}) {
  if (!Array.isArray(audioBlobs) || !audioBlobs.length) throw new Error('No audio blobs to encode.');
  const mime = bestMime();
  if (!mime) throw new Error('No supported MediaRecorder audio MIME type found in this browser.');

  const buffers = await Promise.all(audioBlobs.map(decodeBlob));
  const joined = await concat(buffers);
  const blob = await encodeBuffer(joined, mime);

  // Verify container header
  const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  const sig = String.fromCharCode(...head);
  const isOgg = sig === 'OggS';
  const isWebm = head[0] === 0x1A && head[1] === 0x45 && head[2] === 0xDF && head[3] === 0xA3;
  if (!isOgg && !isWebm) throw new Error('Encoded output has an unrecognized container header.');

  const codec = mime.includes('opus') ? 'opus' : 'webm';
  // Normalize type for OGG contract
  const finalBlob = isOgg ? new Blob([blob], { type: 'audio/ogg' }) : blob;

  return { blob: finalBlob, codec };
}

export default { encode };
