/**
 * Manages HTMLAudioElement playback, Web Audio API analysis,
 * waveform peak extraction, and a dedicated MediaStreamAudioDestinationNode
 * for synchronized video+audio recording.
 */

export class AudioEngine {
  constructor() {
    this.audioEl = new Audio();
    this.audioEl.preload = 'auto';
    this.audioEl.crossOrigin = 'anonymous';

    this.ctx = null;
    this.sourceNode = null;
    this.analyser = null;
    this.speakerGain = null;
    this.exportGain = null;
    this.streamDest = null;

    this.freqData = null;
    this.timeData = null;

    this.currentObjectUrl = null;
    this.currentSourceBlob = null;
    this.volume = 0.85;
    this.muted = false;
    this.smoothing = 0.78;
    this.sensitivity = 1.15;

    // Beat detector state
    this.bassHistory = new Float32Array(42);
    this.bassHistoryIndex = 0;
    this.beatPulse = 0;
    this.lastBeatAt = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.sourceNode = this.ctx.createMediaElementSource(this.audioEl);

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = this.smoothing;

      this.speakerGain = this.ctx.createGain();
      this.speakerGain.gain.value = this.muted ? 0 : this.volume;

      this.exportGain = this.ctx.createGain();
      this.exportGain.gain.value = 1.0;

      this.streamDest = this.ctx.createMediaStreamDestination();

      this.sourceNode.connect(this.analyser);
      this.analyser.connect(this.speakerGain);
      this.speakerGain.connect(this.ctx.destination);

      // Export stream gets clean, un-attenuated audio regardless of monitor volume
      this.analyser.connect(this.exportGain);
      this.exportGain.connect(this.streamDest);

      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeData = new Uint8Array(this.analyser.fftSize);
    }

    if (this.ctx.state === 'suspended') {
      return this.ctx.resume();
    }
    return Promise.resolve();
  }

  async loadBlobOrFile(blobOrFile) {
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }

    const url = URL.createObjectURL(blobOrFile);
    this.currentObjectUrl = url;
    this.currentSourceBlob = blobOrFile;
    this.audioEl.src = url;
    this.audioEl.load();

    await new Promise((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('Could not decode this audio file in your browser.'));
      };
      const cleanup = () => {
        this.audioEl.removeEventListener('loadedmetadata', onLoaded);
        this.audioEl.removeEventListener('error', onError);
      };
      this.audioEl.addEventListener('loadedmetadata', onLoaded);
      this.audioEl.addEventListener('error', onError);
    });

    this.resetBeatHistory();
    return this.extractWaveformPeaks(blobOrFile, 128);
  }

  async extractWaveformPeaks(blobOrFile, bucketCount = 128) {
    try {
      const arrayBuffer = await blobOrFile.arrayBuffer();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const decodeCtx = this.ctx || new AudioCtx();
      const audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
      const channel = audioBuffer.getChannelData(0);
      const blockSize = Math.max(1, Math.floor(channel.length / bucketCount));
      const peaks = new Float32Array(bucketCount);
      let maxPeak = 0.001;

      for (let i = 0; i < bucketCount; i += 1) {
        const start = i * blockSize;
        const end = Math.min(channel.length, start + blockSize);
        let peak = 0;
        const stride = Math.max(1, Math.floor((end - start) / 64));
        for (let j = start; j < end; j += stride) {
          const val = Math.abs(channel[j]);
          if (val > peak) peak = val;
        }
        peaks[i] = peak;
        if (peak > maxPeak) maxPeak = peak;
      }

      for (let i = 0; i < bucketCount; i += 1) {
        peaks[i] = Math.min(1, peaks[i] / maxPeak);
      }

      if (!this.ctx && typeof decodeCtx.close === 'function') {
        decodeCtx.close().catch(() => {});
      }
      return peaks;
    } catch {
      // Fallback smooth envelope if decodeAudioData fails on a stream/codec
      const fallback = new Float32Array(bucketCount);
      for (let i = 0; i < bucketCount; i += 1) {
        fallback[i] = 0.35 + 0.3 * Math.sin(i * 0.25) * Math.cos(i * 0.11);
      }
      return fallback;
    }
  }

  resetBeatHistory() {
    this.bassHistory.fill(0);
    this.bassHistoryIndex = 0;
    this.beatPulse = 0;
    this.lastBeatAt = 0;
  }

  async play() {
    await this.ensureContext();
    return this.audioEl.play();
  }

  pause() {
    this.audioEl.pause();
  }

  seek(timeSeconds) {
    if (!Number.isFinite(this.audioEl.duration)) return;
    const clamped = Math.max(0, Math.min(this.audioEl.duration, timeSeconds));
    this.audioEl.currentTime = clamped;
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.speakerGain) {
      this.speakerGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.015
      );
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.speakerGain) {
      this.speakerGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.015
      );
    }
  }

  setLoop(loop) {
    this.audioEl.loop = Boolean(loop);
  }

  setSmoothing(value) {
    this.smoothing = Math.max(0, Math.min(0.95, value));
    if (this.analyser) {
      this.analyser.smoothingTimeConstant = this.smoothing;
    }
  }

  setSensitivity(value) {
    this.sensitivity = Math.max(0.4, Math.min(2.5, value));
  }

  getAudioStreamTracks() {
    if (!this.streamDest) return [];
    return this.streamDest.stream.getAudioTracks();
  }

  /**
   * Computes normalized frequency bands, raw FFT/waveform buffers, and adaptive beat pulse.
   */
  sampleMetrics(nowMs) {
    if (!this.analyser || !this.freqData || !this.timeData) {
      return {
        freq: null,
        time: null,
        bass: 0,
        lowMid: 0,
        highMid: 0,
        treble: 0,
        energy: 0,
        beatPulse: 0,
        isBeat: false
      };
    }

    this.analyser.getByteFrequencyData(this.freqData);
    this.analyser.getByteTimeDomainData(this.timeData);

    const sampleRate = this.ctx ? this.ctx.sampleRate : 44100;
    const nyquist = sampleRate / 2;
    const binHz = nyquist / this.freqData.length;

    const bandAvg = (minHz, maxHz) => {
      const start = Math.max(0, Math.floor(minHz / binHz));
      const end = Math.min(this.freqData.length - 1, Math.ceil(maxHz / binHz));
      if (end <= start) return 0;
      let sum = 0;
      for (let i = start; i <= end; i += 1) {
        sum += this.freqData[i];
      }
      return Math.min(1, (sum / ((end - start + 1) * 255)) * this.sensitivity);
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

    let isBeat = false;
    if (bass > 0.28 && bass > avgBass * 1.24 && nowMs - this.lastBeatAt > 170) {
      isBeat = true;
      this.lastBeatAt = nowMs;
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
