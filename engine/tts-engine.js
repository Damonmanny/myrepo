/**
 * Voice Studio local TTS adapter boundary.
 *
 * This module deliberately does NOT synthesize speech. It exists so the UI can
 * distinguish a missing JavaScript module from a model/runtime that has not
 * yet been integrated and verified. Never change ready to true until a real,
 * locally loaded, reference-conditioned model passes the device acceptance
 * gates documented in README.md and engine/POCKET_VOICE_SPIKE.md.
 */

const status = Object.freeze({
  ready: false,
  engine: "Pocket TTS / ONNX Runtime Web (candidate)",
  phase: "not-integrated",
  message:
    "TTS adapter module loaded, but no model runtime or model weights are installed. Production is blocked until the on-device reference-conditioned model is integrated and verified."
});

export function getStatus() {
  return { ...status };
}

export async function generate() {
  throw new Error(
    "Local speech generation is unavailable: the reference-conditioned TTS model and runtime have not been integrated. No speech was generated."
  );
}

export default { getStatus, generate };
