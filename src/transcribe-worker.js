import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2';

env.allowLocalModels = false;

let activeModelId = null;
let transcriber = null;

async function createPipeline(modelId, progressCallback) {
  const hasWebGpu = typeof navigator !== 'undefined' && Boolean(navigator.gpu);

  if (hasWebGpu) {
    try {
      return await pipeline('automatic-speech-recognition', modelId, {
        device: 'webgpu',
        dtype: {
          encoder_model: 'fp32',
          decoder_model_merged: 'q4'
        },
        progress_callback: progressCallback
      });
    } catch {
      // Fall back cleanly to WASM if WebGPU initialization fails
    }
  }

  return pipeline('automatic-speech-recognition', modelId, {
    device: 'wasm',
    dtype: 'q8',
    progress_callback: progressCallback
  });
}

async function ensureTranscriber(modelId) {
  if (transcriber && activeModelId === modelId) {
    return transcriber;
  }

  transcriber = null;
  activeModelId = modelId;

  const loadedFiles = new Map();
  transcriber = await createPipeline(modelId, (info) => {
    if (!info) return;
    if (info.status === 'progress' && info.file) {
      loadedFiles.set(info.file, info.progress || 0);
      let total = 0;
      loadedFiles.forEach((p) => {
        total += p;
      });
      const avg = loadedFiles.size > 0 ? total / loadedFiles.size : 0;
      self.postMessage({
        status: 'loading',
        progress: Math.round(avg),
        message: `Loading AI speech model (${Math.round(avg)}%)…`
      });
    } else if (info.status === 'initiate') {
      self.postMessage({
        status: 'loading',
        progress: 0,
        message: 'Preparing AI speech model…'
      });
    }
  });

  return transcriber;
}

self.onmessage = async (event) => {
  const { type, audio, modelId, isMultilingual } = event.data || {};
  if (type !== 'transcribe') return;

  try {
    const model = modelId || 'onnx-community/whisper-tiny.en';
    self.postMessage({ status: 'loading', progress: 0, message: 'Initializing Whisper AI…' });

    const asr = await ensureTranscriber(model);

    self.postMessage({
      status: 'transcribing',
      message: 'Listening to music & detecting vocals/captions…'
    });

    const options = {
      return_timestamps: true,
      chunk_length_s: 30,
      stride_length_s: 5
    };

    if (isMultilingual) {
      options.task = 'transcribe';
    }

    const output = await asr(audio, options);
    self.postMessage({ status: 'complete', output });
  } catch (err) {
    self.postMessage({
      status: 'error',
      error: err?.message || 'Auto-transcription failed.'
    });
  }
};
