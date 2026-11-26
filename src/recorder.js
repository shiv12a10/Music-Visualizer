/**
 * Captures the visualizer canvas + Web Audio MediaStreamDestinationNode
 * into a synchronized video+audio file using MediaRecorder.
 */

const CANDIDATE_FORMATS = [
  {
    id: 'mp4-avc-aac',
    label: 'MP4 (H.264 + AAC)',
    mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    ext: 'mp4'
  },
  {
    id: 'mp4-avc1-aac',
    label: 'MP4 (H.264 + AAC)',
    mimeType: 'video/mp4;codecs=avc1,mp4a.40.2',
    ext: 'mp4'
  },
  {
    id: 'webm-vp9-opus',
    label: 'WebM (VP9 + Opus)',
    mimeType: 'video/webm;codecs=vp9,opus',
    ext: 'webm'
  },
  {
    id: 'webm-vp8-opus',
    label: 'WebM (VP8 + Opus)',
    mimeType: 'video/webm;codecs=vp8,opus',
    ext: 'webm'
  },
  {
    id: 'webm-h264-opus',
    label: 'WebM (H.264 + Opus)',
    mimeType: 'video/webm;codecs=h264,opus',
    ext: 'webm'
  },
  {
    id: 'webm-generic',
    label: 'WebM (Default Codecs)',
    mimeType: 'video/webm',
    ext: 'webm'
  }
];

export function getSupportedRecordingFormats() {
  if (typeof MediaRecorder === 'undefined') {
    return [];
  }
  const seenLabels = new Set();
  const supported = [];

  for (const fmt of CANDIDATE_FORMATS) {
    if (MediaRecorder.isTypeSupported(fmt.mimeType)) {
      if (!seenLabels.has(fmt.label)) {
        seenLabels.add(fmt.label);
        supported.push(fmt);
      }
    }
  }
  return supported;
}

export class VideoExporter {
  constructor() {
    this.recorder = null;
    this.chunks = [];
    this.activeFormat = null;
    this.startedAt = 0;
    this.combinedStream = null;
    this.canvasStream = null;
    this.isRecording = false;
  }

  start({ canvas, audioTracks, fps = 60, videoBitsPerSecond = 8_000_000, formatId = 'auto', title = 'visua-export' }) {
    if (this.isRecording) {
      throw new Error('A recording is already in progress.');
    }

    if (typeof MediaRecorder === 'undefined') {
      throw new Error('MediaRecorder is not supported in this browser.');
    }

    if (!audioTracks || audioTracks.length === 0) {
      throw new Error('Audio stream is not ready yet. Start playback or load a track first.');
    }

    const supported = getSupportedRecordingFormats();
    if (supported.length === 0) {
      throw new Error('No supported video+audio recording codecs found in this browser.');
    }

    let chosen = supported[0];
    if (formatId && formatId !== 'auto') {
      const matched = supported.find((f) => f.id === formatId);
      if (matched) chosen = matched;
    } else {
      // Prefer VP9+Opus or MP4 H.264+AAC depending on support; MP4 first if explicitly supported with audio codec
      const mp4WithAudio = supported.find((f) => f.ext === 'mp4' && f.mimeType.includes('codecs='));
      const vp9 = supported.find((f) => f.id === 'webm-vp9-opus');
      chosen = mp4WithAudio || vp9 || supported[0];
    }

    this.canvasStream = canvas.captureStream(fps);
    const videoTracks = this.canvasStream.getVideoTracks();
    if (videoTracks.length === 0) {
      throw new Error('Could not capture video track from canvas.');
    }

    this.combinedStream = new MediaStream([...videoTracks, ...audioTracks]);
    this.chunks = [];
    this.activeFormat = chosen;
    this.baseTitle = title;

    const options = {
      mimeType: chosen.mimeType,
      videoBitsPerSecond,
      audioBitsPerSecond: 192_000
    };

    try {
      this.recorder = new MediaRecorder(this.combinedStream, options);
    } catch {
      this.recorder = new MediaRecorder(this.combinedStream, { mimeType: chosen.mimeType });
    }

    const stopPromise = new Promise((resolve, reject) => {
      this.recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.chunks.push(event.data);
        }
      };

      this.recorder.onerror = (event) => {
        this.cleanupStreams();
        this.isRecording = false;
        reject(event.error || new Error('MediaRecorder encountered a recording error.'));
      };

      this.recorder.onstop = () => {
        const elapsedMs = performance.now() - this.startedAt;
        const blob = new Blob(this.chunks, { type: chosen.mimeType });
        const url = URL.createObjectURL(blob);
        const safeName = (this.baseTitle || 'visua-music-video')
          .replace(/[^a-z0-9\-_ ]+/gi, '')
          .trim()
          .replace(/\s+/g, '-')
          .toLowerCase() || 'visua-music-video';

        this.cleanupStreams();
        this.isRecording = false;

        resolve({
          blob,
          url,
          mimeType: chosen.mimeType,
          ext: chosen.ext,
          filename: `${safeName}.${chosen.ext}`,
          durationMs: elapsedMs,
          sizeBytes: blob.size
        });
      };
    });

    this.startedAt = performance.now();
    this.isRecording = true;
    this.recorder.start(250);
    return stopPromise;
  }

  stop() {
    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.stop();
    }
  }

  cleanupStreams() {
    if (this.canvasStream) {
      this.canvasStream.getTracks().forEach((t) => t.stop());
      this.canvasStream = null;
    }
    this.combinedStream = null;
  }
}
