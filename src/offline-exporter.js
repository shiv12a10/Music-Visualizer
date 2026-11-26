import { MusicVisualizer, RESOLUTIONS } from './visualizer.js';

const FFT_SIZE = 2048;
const BIN_COUNT = FFT_SIZE / 2;

export function isOfflineExportSupported() {
  return (
    typeof VideoEncoder !== 'undefined' &&
    typeof AudioEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined' &&
    typeof AudioData !== 'undefined'
  );
}

/**
 * Deterministic Cooley-Tukey Radix-2 FFT + Blackman window + beat detector
 * matching Web Audio AnalyserNode behavior for frame-accurate offline rendering.
 */
export class OfflineAudioAnalyzer {
  constructor() {
    this.fftSize = FFT_SIZE;
    this.window = new Float32Array(FFT_SIZE);
    this.re = new Float32Array(FFT_SIZE);
    this.im = new Float32Array(FFT_SIZE);
    this.bitRev = new Uint16Array(FFT_SIZE);

    this.smoothedMag = new Float32Array(BIN_COUNT);
    this.freqData = new Uint8Array(BIN_COUNT);
    this.timeData = new Uint8Array(FFT_SIZE);

    this.bassHistory = new Float32Array(42);
    this.bassHistoryIndex = 0;
    this.beatPulse = 0;
    this.lastBeatAtMs = -1000;

    // Precompute Blackman window (alpha = 0.16, matching Web Audio spec)
    const a0 = 0.42;
    const a1 = 0.5;
    const a2 = 0.08;
    for (let i = 0; i < FFT_SIZE; i += 1) {
      const r = (2 * Math.PI * i) / (FFT_SIZE - 1);
      this.window[i] = a0 - a1 * Math.cos(r) + a2 * Math.cos(2 * r);
    }

    // Precompute bit-reversal indices for 2048 = 2^11
    const bits = 11;
    for (let i = 0; i < FFT_SIZE; i += 1) {
      let rev = 0;
      for (let b = 0; b < bits; b += 1) {
        if ((i >> b) & 1) rev |= 1 << (bits - 1 - b);
      }
      this.bitRev[i] = rev;
    }
  }

  runFft() {
    const n = FFT_SIZE;
    const re = this.re;
    const im = this.im;

    for (let i = 0; i < n; i += 1) {
      const j = this.bitRev[i];
      if (j > i) {
        const tr = re[i];
        re[i] = re[j];
        re[j] = tr;
        const ti = im[i];
        im[i] = im[j];
        im[j] = ti;
      }
    }

    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const stepAngle = (-2 * Math.PI) / size;
      for (let i = 0; i < n; i += size) {
        for (let k = 0; k < half; k += 1) {
          const angle = k * stepAngle;
          const wr = Math.cos(angle);
          const wi = Math.sin(angle);
          const evenIdx = i + k;
          const oddIdx = evenIdx + half;

          const tr = wr * re[oddIdx] - wi * im[oddIdx];
          const ti = wr * im[oddIdx] + wi * re[oddIdx];

          re[oddIdx] = re[evenIdx] - tr;
          im[oddIdx] = im[evenIdx] - ti;
          re[evenIdx] += tr;
          im[evenIdx] += ti;
        }
      }
    }
  }

  sampleFrame(monoSamples, sampleRate, timeSec, sensitivity = 1.15, smoothing = 0.78) {
    const endSample = Math.floor(timeSec * sampleRate);
    const startSample = endSample - FFT_SIZE;

    for (let i = 0; i < FFT_SIZE; i += 1) {
      const idx = startSample + i;
      const s = idx >= 0 && idx < monoSamples.length ? monoSamples[idx] : 0;
      const clamped = Math.max(-1, Math.min(1, s));
      this.timeData[i] = Math.round((clamped * 0.5 + 0.5) * 255);
      this.re[i] = clamped * this.window[i];
      this.im[i] = 0;
    }

    this.runFft();

    const minDb = -100;
    const maxDb = -30;
    const dbRange = maxDb - minDb;
    const invFft = 1 / FFT_SIZE;

    for (let i = 0; i < BIN_COUNT; i += 1) {
      const mag = Math.hypot(this.re[i], this.im[i]) * invFft;
      const smoothed = this.smoothedMag[i] * smoothing + mag * (1 - smoothing);
      this.smoothedMag[i] = smoothed;
      const db = 20 * Math.log10(Math.max(1e-12, smoothed));
      const norm = Math.max(0, Math.min(1, (db - minDb) / dbRange));
      this.freqData[i] = Math.round(norm * 255);
    }

    const nyquist = sampleRate / 2;
    const binHz = nyquist / BIN_COUNT;
    const bandAvg = (minHz, maxHz) => {
      const start = Math.max(0, Math.floor(minHz / binHz));
      const end = Math.min(BIN_COUNT - 1, Math.ceil(maxHz / binHz));
      if (end <= start) return 0;
      let sum = 0;
      for (let i = start; i <= end; i += 1) {
        sum += this.freqData[i];
      }
      return Math.min(1, (sum / ((end - start + 1) * 255)) * sensitivity);
    };

    const bass = bandAvg(24, 140);
    const lowMid = bandAvg(140, 520);
    const highMid = bandAvg(520, 2600);
    const treble = bandAvg(2600, 11000);
    const energy = bass * 0.42 + lowMid * 0.28 + highMid * 0.2 + treble * 0.1;

    let avgBass = 0;
    for (let i = 0; i < this.bassHistory.length; i += 1) {
      avgBass += this.bassHistory[i];
    }
    avgBass /= this.bassHistory.length;

    this.bassHistory[this.bassHistoryIndex] = bass;
    this.bassHistoryIndex = (this.bassHistoryIndex + 1) % this.bassHistory.length;

    const nowMs = timeSec * 1000;
    let isBeat = false;
    if (bass > 0.28 && bass > avgBass * 1.24 && nowMs - this.lastBeatAtMs > 170) {
      isBeat = true;
      this.lastBeatAtMs = nowMs;
      this.beatPulse = Math.min(1, Math.max(this.beatPulse, 0.72 + bass * 0.45));
    }

    this.beatPulse *= 0.88;
    if (this.beatPulse < 0.005) this.beatPulse = 0;

    return {
      freq: this.freqData,
      time: this.timeData,
      bass,
      lowMid,
      highMid,
      treble,
      energy,
      beatPulse: this.beatPulse,
      isBeat
    };
  }
}

async function selectOfflineCodecs({ width, height, fps, videoBitsPerSecond, formatId }) {
  const preferWebm = formatId && formatId.startsWith('webm');
  const preferMp4 = formatId && formatId.startsWith('mp4');

  const tryMp4 = async () => {
    const h264Candidates = ['avc1.64002a', 'avc1.4d002a', 'avc1.42002a', 'avc1.42E01E'];
    let videoCodec = null;
    for (const codec of h264Candidates) {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: videoBitsPerSecond,
        framerate: fps
      });
      if (support.supported) {
        videoCodec = codec;
        break;
      }
    }
    if (!videoCodec) return null;

    const audioSupport = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate: 48000,
      bitrate: 192_000
    });
    if (!audioSupport.supported) return null;

    return {
      container: 'mp4',
      ext: 'mp4',
      mimeType: 'video/mp4',
      videoCodec,
      muxerVideoCodec: 'avc',
      audioCodec: 'mp4a.40.2',
      muxerAudioCodec: 'aac'
    };
  };

  const tryWebm = async () => {
    const webmCandidates = [
      { codec: 'vp09.00.41.08', muxer: 'V_VP9' },
      { codec: 'vp09.00.10.08', muxer: 'V_VP9' },
      { codec: 'vp8', muxer: 'V_VP8' }
    ];
    let matchedVideo = null;
    for (const item of webmCandidates) {
      const support = await VideoEncoder.isConfigSupported({
        codec: item.codec,
        width,
        height,
        bitrate: videoBitsPerSecond,
        framerate: fps
      });
      if (support.supported) {
        matchedVideo = item;
        break;
      }
    }
    if (!matchedVideo) return null;

    const audioSupport = await AudioEncoder.isConfigSupported({
      codec: 'opus',
      numberOfChannels: 2,
      sampleRate: 48000,
      bitrate: 192_000
    });
    if (!audioSupport.supported) return null;

    return {
      container: 'webm',
      ext: 'webm',
      mimeType: 'video/webm',
      videoCodec: matchedVideo.codec,
      muxerVideoCodec: matchedVideo.muxer,
      audioCodec: 'opus',
      muxerAudioCodec: 'A_OPUS'
    };
  };

  if (preferMp4) {
    return (await tryMp4()) || (await tryWebm());
  }
  if (preferWebm) {
    return (await tryWebm()) || (await tryMp4());
  }
  return (await tryMp4()) || (await tryWebm());
}

async function decodeAndPrepareAudio(blobOrFile) {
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

  const targetRate = 48000;
  const targetLength = Math.max(1, Math.ceil(decoded.duration * targetRate));
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const offline = new OfflineCtx(2, targetLength, targetRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const stereoBuffer = await offline.startRendering();

  const left = stereoBuffer.getChannelData(0);
  const right = stereoBuffer.getChannelData(1);
  const mono = new Float32Array(stereoBuffer.length);
  for (let i = 0; i < stereoBuffer.length; i += 1) {
    mono[i] = (left[i] + right[i]) * 0.5;
  }

  return {
    stereoBuffer,
    monoSamples: mono,
    sampleRate: targetRate,
    duration: decoded.duration
  };
}

function waitForEncoderBackpressure(encoder, maxQueue = 6) {
  if (encoder.encodeQueueSize <= maxQueue) return Promise.resolve();
  return new Promise((resolve) => {
    const check = () => {
      if (encoder.encodeQueueSize <= maxQueue) {
        resolve();
      } else {
        setTimeout(check, 4);
      }
    };
    setTimeout(check, 4);
  });
}

export class OfflineVideoExporter {
  constructor() {
    this.isExporting = false;
    this.abortController = null;
  }

  cancel() {
    if (this.abortController) {
      this.abortController.abort();
    }
  }

  async exportTrack({
    audioBlob,
    visualizerSource,
    resolutionKey,
    fps = 60,
    videoBitsPerSecond = 8_000_000,
    formatId = 'auto',
    smoothing = 0.78,
    title = 'visua-music-video',
    onProgress
  }) {
    if (this.isExporting) {
      throw new Error('An offline export is already running.');
    }
    if (!isOfflineExportSupported()) {
      throw new Error('Offline WebCodecs export is not supported in this browser. Use Real-Time Recording instead.');
    }

    this.isExporting = true;
    this.abortController = new AbortController();
    const { signal } = this.abortController;
    const startedAt = performance.now();

    let videoEncoder = null;
    let audioEncoder = null;

    try {
      const resSpec = RESOLUTIONS[resolutionKey] || RESOLUTIONS['1080p-landscape'];
      const width = resSpec.width;
      const height = resSpec.height;

      onProgress?.({ phase: 'audio', pct: 2, label: 'Decoding & resampling audio (48 kHz)…' });
      const { stereoBuffer, monoSamples, sampleRate, duration } = await decodeAndPrepareAudio(audioBlob);
      if (signal.aborted) throw new Error('Export cancelled.');

      onProgress?.({ phase: 'init', pct: 6, label: 'Initializing WebCodecs hardware encoder…' });
      const codecPlan = await selectOfflineCodecs({ width, height, fps, videoBitsPerSecond, formatId });
      if (!codecPlan) {
        throw new Error('No compatible WebCodecs video+audio encoder found. Switch Export Mode to Real-Time Recording.');
      }

      const muxerUrl = codecPlan.container === 'mp4'
        ? 'https://cdn.jsdelivr.net/npm/mp4-muxer/+esm'
        : 'https://cdn.jsdelivr.net/npm/webm-muxer/+esm';
      const { Muxer, ArrayBufferTarget } = await import(muxerUrl);
      if (signal.aborted) throw new Error('Export cancelled.');

      const muxer = new Muxer({
        target: new ArrayBufferTarget(),
        video: {
          codec: codecPlan.muxerVideoCodec,
          width,
          height
        },
        audio: {
          codec: codecPlan.muxerAudioCodec,
          numberOfChannels: 2,
          sampleRate
        },
        fastStart: codecPlan.container === 'mp4' ? 'in-memory' : undefined
      });

      let encoderError = null;

      videoEncoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (err) => {
          encoderError = err;
        }
      });

      videoEncoder.configure({
        codec: codecPlan.videoCodec,
        width,
        height,
        bitrate: videoBitsPerSecond,
        framerate: fps
      });

      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => {
          encoderError = err;
        }
      });

      audioEncoder.configure({
        codec: codecPlan.audioCodec,
        numberOfChannels: 2,
        sampleRate,
        bitrate: 192_000
      });

      // 1. Encode all audio chunks cleanly
      onProgress?.({ phase: 'audio-encode', pct: 10, label: 'Encoding studio audio track…' });
      const leftCh = stereoBuffer.getChannelData(0);
      const rightCh = stereoBuffer.getChannelData(1);
      const chunkFrames = 1024;
      for (let offset = 0; offset < stereoBuffer.length; offset += chunkFrames) {
        if (signal.aborted) throw new Error('Export cancelled.');
        if (encoderError) throw encoderError;

        const frames = Math.min(chunkFrames, stereoBuffer.length - offset);
        const planar = new Float32Array(frames * 2);
        planar.set(leftCh.subarray(offset, offset + frames), 0);
        planar.set(rightCh.subarray(offset, offset + frames), frames);

        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: frames,
          numberOfChannels: 2,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: planar
        });
        audioEncoder.encode(audioData);
        audioData.close();

        if (audioEncoder.encodeQueueSize > 16) {
          await waitForEncoderBackpressure(audioEncoder, 8);
        }
      }
      await audioEncoder.flush();

      // 2. Render & encode video frame-by-frame offline (zero dropped frames)
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = width;
      exportCanvas.height = height;

      const exportViz = new MusicVisualizer(exportCanvas);
      exportViz.updateSettings({ ...visualizerSource.settings });
      exportViz.setCoverImage(visualizerSource.coverImage);
      exportViz.setBackgroundImage(visualizerSource.bgImage);
      exportViz.setCaptions(visualizerSource.captions);
      exportViz.lastFrameTime = 0;

      const analyzer = new OfflineAudioAnalyzer();
      const totalFrames = Math.max(1, Math.ceil(duration * fps));
      const frameDurationUs = Math.round(1_000_000 / fps);

      for (let frameIdx = 0; frameIdx < totalFrames; frameIdx += 1) {
        if (signal.aborted) throw new Error('Export cancelled.');
        if (encoderError) throw encoderError;

        const t = frameIdx / fps;
        const metrics = analyzer.sampleFrame(
          monoSamples,
          sampleRate,
          t,
          exportViz.settings.sensitivity,
          smoothing
        );

        exportViz.render(
          metrics,
          {
            currentTime: t,
            duration,
            isExporting: true
          },
          t * 1000
        );

        const videoFrame = new VideoFrame(exportCanvas, {
          timestamp: Math.round(frameIdx * (1_000_000 / fps)),
          duration: frameDurationUs
        });
        videoEncoder.encode(videoFrame, { keyFrame: frameIdx % (fps * 2) === 0 });
        videoFrame.close();

        if (videoEncoder.encodeQueueSize >= 6) {
          await waitForEncoderBackpressure(videoEncoder, 3);
        }

        if (frameIdx % 2 === 0 || frameIdx === totalFrames - 1) {
          const pct = Math.min(99, Math.round(12 + ((frameIdx + 1) / totalFrames) * 87));
          onProgress?.({
            phase: 'video',
            pct,
            label: `Rendering frame ${frameIdx + 1} / ${totalFrames} (${fps} FPS offline)…`
          });
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      onProgress?.({ phase: 'finalize', pct: 99, label: 'Finalizing video file…' });
      await videoEncoder.flush();
      muxer.finalize();

      const blob = new Blob([muxer.target.buffer], { type: codecPlan.mimeType });
      const url = URL.createObjectURL(blob);
      const safeName = (title || 'visua-music-video')
        .replace(/[^a-z0-9\-_ ]+/gi, '')
        .trim()
        .replace(/\s+/g, '-')
        .toLowerCase() || 'visua-music-video';

      return {
        blob,
        url,
        mimeType: codecPlan.mimeType,
        ext: codecPlan.ext,
        filename: `${safeName}.${codecPlan.ext}`,
        durationMs: duration * 1000,
        renderElapsedMs: performance.now() - startedAt,
        sizeBytes: blob.size
      };
    } finally {
      try {
        if (videoEncoder && videoEncoder.state !== 'closed') videoEncoder.close();
      } catch {}
      try {
        if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
      } catch {}
      this.isExporting = false;
      this.abortController = null;
    }
  }
}
