/**
 * Prepares loaded music audio (16 kHz mono resampling + optional vocal-focus EQ)
 * and formats Whisper ASR timestamp chunks into Visua caption cues & LRC text.
 */

export const WHISPER_MODELS = {
  'tiny-en': {
    id: 'onnx-community/whisper-tiny.en',
    label: 'English · Fast (~40 MB)',
    multilingual: false
  },
  'base-en': {
    id: 'onnx-community/whisper-base.en',
    label: 'English · Accurate (~75 MB)',
    multilingual: false
  },
  'tiny-multi': {
    id: 'onnx-community/whisper-tiny',
    label: 'Multilingual · Fast (~45 MB)',
    multilingual: true
  },
  'base-multi': {
    id: 'onnx-community/whisper-base',
    label: 'Multilingual · Accurate (~80 MB)',
    multilingual: true
  }
};

export async function prepareAudioForTranscription(blobOrFile, { vocalFocus = true } = {}) {
  const arrayBuffer = await blobOrFile.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const decodeCtx = new AudioCtx();

  let decoded;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    if (typeof decodeCtx.close === 'function') {
      decodeCtx.close().catch(() => {});
    }
  }

  const targetRate = 16000;
  const targetLength = Math.max(1, Math.ceil(decoded.duration * targetRate));
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const offline = new OfflineCtx(1, targetLength, targetRate);

  const source = offline.createBufferSource();
  source.buffer = decoded;

  if (vocalFocus) {
    const highpass = offline.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 160;

    const presence = offline.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 2200;
    presence.Q.value = 0.9;
    presence.gain.value = 3.5;

    const lowpass = offline.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 4800;

    source.connect(highpass);
    highpass.connect(presence);
    presence.connect(lowpass);
    lowpass.connect(offline.destination);
  } else {
    source.connect(offline.destination);
  }

  source.start(0);
  const rendered = await offline.startRendering();
  const mono = rendered.getChannelData(0);

  // Peak-normalize so quiet vocals remain clear for Whisper
  let maxAbs = 0;
  for (let i = 0; i < mono.length; i += 1) {
    const a = Math.abs(mono[i]);
    if (a > maxAbs) maxAbs = a;
  }

  const normalized = new Float32Array(mono.length);
  const scale = maxAbs > 0.005 ? Math.min(4, 0.95 / maxAbs) : 1;
  for (let i = 0; i < mono.length; i += 1) {
    normalized[i] = mono[i] * scale;
  }

  return {
    pcm: normalized,
    duration: decoded.duration
  };
}

function cleanCueText(raw) {
  return String(raw || '')
    .replace(/\[(?:music|applause|laughter|silence|blank_audio|instrumental|singing)\]/gi, '')
    .replace(/\((?:music|upbeat music|electronic music|singing|instrumental|applause)\)/gi, '')
    .replace(/♪/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildCuesFromWhisperOutput(output, totalDuration = 0) {
  if (!output) return [];

  const rawChunks = Array.isArray(output.chunks) ? output.chunks : [];
  const cues = [];

  for (const chunk of rawChunks) {
    const text = cleanCueText(chunk.text);
    if (!text) continue;

    const ts = Array.isArray(chunk.timestamp) ? chunk.timestamp : [0, null];
    const start = Math.max(0, Number(ts[0]) || 0);
    let end = ts[1] !== null && ts[1] !== undefined ? Number(ts[1]) : null;
    if (end === null || !Number.isFinite(end) || end <= start) {
      end = totalDuration > start ? Math.min(totalDuration, start + 4.0) : start + 4.0;
    }

    cues.push({ start, end, text });
  }

  if (cues.length === 0 && output.text) {
    const fallbackText = cleanCueText(output.text);
    if (fallbackText) {
      cues.push({
        start: 0,
        end: totalDuration > 0 ? totalDuration : 5,
        text: fallbackText
      });
    }
  }

  return cues;
}

export function formatCuesAsLrc(cues) {
  return cues
    .map((cue) => {
      const mins = Math.floor(cue.start / 60);
      const secs = Math.floor(cue.start % 60);
      const cs = Math.floor((cue.start - Math.floor(cue.start)) * 100);
      const tag = `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}]`;
      return `${tag}${cue.text}`;
    })
    .join('\n');
}
