import { AudioEngine } from './audio.js';
import {
  WHISPER_MODELS,
  buildCuesFromWhisperOutput,
  formatCuesAsLrc,
  prepareAudioForTranscription
} from './auto-captions.js';
import { DEMO_LRC_CAPTIONS, parseCaptions } from './captions.js';
import { generateDemoTrackBlob } from './demo-audio.js';
import { COLOR_THEMES, MusicVisualizer, RESOLUTIONS } from './visualizer.js';
import { getSupportedRecordingFormats, VideoExporter } from './recorder.js';
import { OfflineVideoExporter, isOfflineExportSupported } from './offline-exporter.js';

const audio = new AudioEngine();
const exporter = new VideoExporter();
const offlineExporter = new OfflineVideoExporter();

const canvas = document.getElementById('visualizerCanvas');
const visualizer = new MusicVisualizer(canvas);

// DOM elements
const audioFileInput = document.getElementById('audioFileInput');
const loadDemoBtn = document.getElementById('loadDemoBtn');
const recordLiveBtn = document.getElementById('recordLiveBtn');
const recordLiveLabel = document.getElementById('recordLiveLabel');
const exportFullBtn = document.getElementById('exportFullBtn');
const exportFullLabel = document.getElementById('exportFullLabel');

const presetGrid = document.getElementById('presetGrid');
const themePills = document.getElementById('themePills');
const primaryColorInput = document.getElementById('primaryColorInput');
const secondaryColorInput = document.getElementById('secondaryColorInput');
const bgColorInput = document.getElementById('bgColorInput');

const sensitivityInput = document.getElementById('sensitivityInput');
const sensitivityVal = document.getElementById('sensitivityVal');
const smoothingInput = document.getElementById('smoothingInput');
const smoothingVal = document.getElementById('smoothingVal');
const glowInput = document.getElementById('glowInput');
const glowVal = document.getElementById('glowVal');
const particlesInput = document.getElementById('particlesInput');
const particlesVal = document.getElementById('particlesVal');
const barsInput = document.getElementById('barsInput');
const barsVal = document.getElementById('barsVal');
const autoCyclePresetsInput = document.getElementById('autoCyclePresetsInput');
const beatZoomInput = document.getElementById('beatZoomInput');
const beatFlashInput = document.getElementById('beatFlashInput');
const crtScanlinesInput = document.getElementById('crtScanlinesInput');
const bgAnimationSelect = document.getElementById('bgAnimationSelect');
const fullscreenBtn = document.getElementById('fullscreenBtn');
const canvasFrame = document.getElementById('canvasFrame');
const meterBass = document.getElementById('meterBass');
const meterMid = document.getElementById('meterMid');
const meterTreble = document.getElementById('meterTreble');

const titleInput = document.getElementById('titleInput');
const artistInput = document.getElementById('artistInput');
const showOverlayInput = document.getElementById('showOverlayInput');
const showProgressInput = document.getElementById('showProgressInput');
const showSubscribeInput = document.getElementById('showSubscribeInput');
const subscribePositionSelect = document.getElementById('subscribePositionSelect');
const subscribeStyleSelect = document.getElementById('subscribeStyleSelect');
const subscribeTextInput = document.getElementById('subscribeTextInput');

const autoDetectCaptionsBtn = document.getElementById('autoDetectCaptionsBtn');
const autoDetectLabel = document.getElementById('autoDetectLabel');
const whisperModelSelect = document.getElementById('whisperModelSelect');
const vocalFocusInput = document.getElementById('vocalFocusInput');
const autoDetectOnUploadInput = document.getElementById('autoDetectOnUploadInput');
const autoCaptionProgress = document.getElementById('autoCaptionProgress');
const autoCaptionProgressText = document.getElementById('autoCaptionProgressText');
const autoCaptionProgressFill = document.getElementById('autoCaptionProgressFill');

const captionFileInput = document.getElementById('captionFileInput');
const toggleCaptionEditorBtn = document.getElementById('toggleCaptionEditorBtn');
const clearCaptionsBtn = document.getElementById('clearCaptionsBtn');
const captionStatusText = document.getElementById('captionStatusText');
const captionEditor = document.getElementById('captionEditor');
const captionTextarea = document.getElementById('captionTextarea');
const applyCaptionsBtn = document.getElementById('applyCaptionsBtn');
const sampleCaptionsBtn = document.getElementById('sampleCaptionsBtn');
const showCaptionsInput = document.getElementById('showCaptionsInput');
const captionStyleSelect = document.getElementById('captionStyleSelect');
const captionPositionSelect = document.getElementById('captionPositionSelect');
const captionCoordHint = document.getElementById('captionCoordHint');
const captionFontSelect = document.getElementById('captionFontSelect');
const captionAnimationSelect = document.getElementById('captionAnimationSelect');
const captionTextColorInput = document.getElementById('captionTextColorInput');
const captionAccentColorInput = document.getElementById('captionAccentColorInput');
const captionOutlineInput = document.getElementById('captionOutlineInput');
const captionUppercaseInput = document.getElementById('captionUppercaseInput');
const captionSizeInput = document.getElementById('captionSizeInput');
const captionSizeVal = document.getElementById('captionSizeVal');
const captionBgOpacityInput = document.getElementById('captionBgOpacityInput');
const captionBgOpacityVal = document.getElementById('captionBgOpacityVal');

const coverArtInput = document.getElementById('coverArtInput');
const clearCoverBtn = document.getElementById('clearCoverBtn');
const bgArtInput = document.getElementById('bgArtInput');
const clearBgBtn = document.getElementById('clearBgBtn');

const resolutionSelect = document.getElementById('resolutionSelect');
const exportEngineSelect = document.getElementById('exportEngineSelect');
const fpsSelect = document.getElementById('fpsSelect');
const bitrateSelect = document.getElementById('bitrateSelect');
const formatSelect = document.getElementById('formatSelect');
const stageMeta = document.getElementById('stageMeta');

const trackStatusText = document.getElementById('trackStatusText');
const stageDropzone = document.getElementById('stageDropzone');
const dropOverlay = document.getElementById('dropOverlay');
const recordingHud = document.getElementById('recordingHud');
const recordingHudText = document.getElementById('recordingHudText');
const hudStopBtn = document.getElementById('hudStopBtn');
const hudCancelBtn = document.getElementById('hudCancelBtn');

const exportProgressBar = document.getElementById('exportProgressBar');
const exportProgressLabel = document.getElementById('exportProgressLabel');
const exportProgressPct = document.getElementById('exportProgressPct');
const exportProgressFill = document.getElementById('exportProgressFill');
const cancelExportProgressBtn = document.getElementById('cancelExportProgressBtn');

const playPauseBtn = document.getElementById('playPauseBtn');
const playIcon = document.getElementById('playIcon');
const pauseIcon = document.getElementById('pauseIcon');
const restartBtn = document.getElementById('restartBtn');
const loopBtn = document.getElementById('loopBtn');
const muteBtn = document.getElementById('muteBtn');
const volOnIcon = document.getElementById('volOnIcon');
const volOffIcon = document.getElementById('volOffIcon');
const volumeInput = document.getElementById('volumeInput');

const currentTimeLabel = document.getElementById('currentTimeLabel');
const durationLabel = document.getElementById('durationLabel');
const waveformScrubber = document.getElementById('waveformScrubber');
const waveformCanvas = document.getElementById('waveformCanvas');

const exportsList = document.getElementById('exportsList');
const previewModal = document.getElementById('previewModal');
const previewModalMeta = document.getElementById('previewModalMeta');
const previewVideo = document.getElementById('previewVideo');
const modalDownloadLink = document.getElementById('modalDownloadLink');
const closeModalBtn = document.getElementById('closeModalBtn');
const modalCloseSecondaryBtn = document.getElementById('modalCloseSecondaryBtn');
const toastContainer = document.getElementById('toastContainer');

// State
let waveformPeaks = new Float32Array(128).fill(0.2);
let isLooping = false;
let recordingMode = null; // null | 'live' | 'full'
let cancelRequested = false;
let savedLoopBeforeExport = false;
let backgroundTicker = null;
let lastRafAt = performance.now();
let lastScrubberDrawAt = 0;
let lastCurrentTimeStr = '';
let lastDurationStr = '';
let lastRecTimeStr = '';
let cachedScrubberSize = { width: 320, height: 44 };
let usingDemoCaptions = false;
let isTranscribing = false;
let transcribeWorker = null;
const recentExports = [];

function showToast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3800);
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseTrackFilename(filename) {
  const withoutExt = filename.replace(/\.[^/.]+$/, '').trim();
  const dashIdx = withoutExt.indexOf(' - ');
  if (dashIdx > 0) {
    return {
      artist: withoutExt.slice(0, dashIdx).trim(),
      title: withoutExt.slice(dashIdx + 3).trim()
    };
  }
  return {
    artist: '',
    title: withoutExt || 'Untitled Track'
  };
}

function populateFormats() {
  const supported = getSupportedRecordingFormats();
  formatSelect.innerHTML = '';

  const autoOpt = document.createElement('option');
  autoOpt.value = 'auto';
  autoOpt.textContent = supported.length > 0
    ? `Auto (${supported[0].label})`
    : 'Auto (Unsupported)';
  formatSelect.appendChild(autoOpt);

  for (const fmt of supported) {
    const opt = document.createElement('option');
    opt.value = fmt.id;
    opt.textContent = fmt.label;
    formatSelect.appendChild(opt);
  }
}

function buildThemePills() {
  themePills.innerHTML = '';
  Object.entries(COLOR_THEMES).forEach(([key, theme], idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `theme-pill${idx === 0 ? ' active' : ''}`;
    btn.dataset.theme = key;

    const swatch = document.createElement('span');
    swatch.className = 'theme-swatch';
    swatch.style.background = `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`;

    const label = document.createElement('span');
    label.textContent = theme.name;

    btn.appendChild(swatch);
    btn.appendChild(label);
    btn.addEventListener('click', () => {
      document.querySelectorAll('.theme-pill').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      primaryColorInput.value = theme.primary;
      secondaryColorInput.value = theme.secondary;
      bgColorInput.value = theme.bg;
      visualizer.updateSettings({
        primaryColor: theme.primary,
        secondaryColor: theme.secondary,
        bgColor: theme.bg
      });
    });

    themePills.appendChild(btn);
  });
}

function updateStageMeta() {
  const res = RESOLUTIONS[resolutionSelect.value] || RESOLUTIONS['1080p-landscape'];
  stageMeta.textContent = `${res.width} × ${res.height} · ${fpsSelect.value} FPS`;
}

const scrubberObserver = new ResizeObserver((entries) => {
  const entry = entries[0];
  if (entry) {
    cachedScrubberSize = {
      width: Math.max(100, entry.contentRect.width),
      height: Math.max(30, entry.contentRect.height)
    };
    drawWaveformScrubber(true);
  }
});
scrubberObserver.observe(waveformScrubber);

function drawWaveformScrubber(force = false) {
  const now = performance.now();
  if (!force && now - lastScrubberDrawAt < 65) return;
  lastScrubberDrawAt = now;

  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(100, Math.floor(cachedScrubberSize.width * dpr));
  const h = Math.max(30, Math.floor(cachedScrubberSize.height * dpr));

  if (waveformCanvas.width !== w || waveformCanvas.height !== h) {
    waveformCanvas.width = w;
    waveformCanvas.height = h;
  }

  const ctx = waveformCanvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const duration = audio.audioEl.duration || 0;
  const current = audio.audioEl.currentTime || 0;
  const progress = duration > 0 ? current / duration : 0;

  const count = waveformPeaks.length;
  const barStep = w / count;
  const barW = Math.max(2 * dpr, barStep * 0.62);

  for (let i = 0; i < count; i += 1) {
    const t = i / count;
    const peak = waveformPeaks[i] || 0.1;
    const barH = Math.max(4 * dpr, peak * (h * 0.78));
    const x = i * barStep + (barStep - barW) * 0.5;
    const y = (h - barH) * 0.5;

    ctx.fillStyle = t <= progress
      ? visualizer.settings.primaryColor
      : 'rgba(148, 163, 184, 0.28)';
    ctx.fillRect(x, y, barW, barH);
  }

  // Playhead line
  const playX = progress * w;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(Math.max(0, playX - 1), 0, 2 * dpr, h);
}

function updateTransportUI(forceScrubber = false) {
  const isPlaying = !audio.audioEl.paused;
  playIcon.classList.toggle('hidden', isPlaying);
  pauseIcon.classList.toggle('hidden', !isPlaying);

  const cur = audio.audioEl.currentTime || 0;
  const dur = audio.audioEl.duration || 0;
  const curStr = formatTime(cur);
  const durStr = formatTime(dur);
  if (curStr !== lastCurrentTimeStr) {
    lastCurrentTimeStr = curStr;
    currentTimeLabel.textContent = curStr;
  }
  if (durStr !== lastDurationStr) {
    lastDurationStr = durStr;
    durationLabel.textContent = durStr;
  }
  drawWaveformScrubber(forceScrubber);

  if (recordingMode && exporter.isRecording) {
    const recStr = formatTime((performance.now() - exporter.startedAt) / 1000);
    if (recStr !== lastRecTimeStr) {
      lastRecTimeStr = recStr;
      recordingHudText.textContent = `REC ${recStr}`;
    }

    if (recordingMode === 'full' && dur > 0) {
      const pct = Math.min(100, Math.round((cur / dur) * 100));
      exportProgressPct.textContent = `${pct}%`;
      exportProgressFill.style.width = `${pct}%`;
      exportProgressLabel.textContent = `Recording full track (${curStr} / ${durStr})…`;
    }
  }
}

function setRecordingLock(locked, mode = null) {
  recordingMode = mode;
  exportEngineSelect.disabled = locked;
  resolutionSelect.disabled = locked;
  fpsSelect.disabled = locked;
  bitrateSelect.disabled = locked;
  formatSelect.disabled = locked;
  audioFileInput.disabled = locked;
  loadDemoBtn.disabled = locked;

  if (locked && mode === 'live') {
    recordLiveBtn.classList.add('recording');
    recordLiveLabel.textContent = 'Stop Recording';
    exportFullBtn.disabled = true;
  } else if (locked && (mode === 'full' || mode === 'offline')) {
    exportFullBtn.disabled = true;
    exportFullLabel.textContent = mode === 'offline' ? 'Rendering…' : 'Exporting…';
    recordLiveBtn.disabled = true;
  } else {
    recordLiveBtn.classList.remove('recording');
    recordLiveLabel.textContent = 'Record Live';
    recordLiveBtn.disabled = false;
    exportFullBtn.disabled = false;
    exportFullLabel.textContent = 'Export Full Track';
  }

  recordingHud.classList.toggle('hidden', !(locked && (mode === 'live' || mode === 'full')));
  exportProgressBar.classList.toggle('hidden', !(locked && (mode === 'full' || mode === 'offline')));
}

function startBackgroundRecordingTicker(fps) {
  stopBackgroundRecordingTicker();
  const intervalMs = Math.max(16, Math.floor(1000 / fps));
  backgroundTicker = setInterval(() => {
    if (exporter.isRecording && performance.now() - lastRafAt > intervalMs * 1.5) {
      renderFrame(performance.now());
    }
  }, intervalMs);
}

function stopBackgroundRecordingTicker() {
  if (backgroundTicker !== null) {
    clearInterval(backgroundTicker);
    backgroundTicker = null;
  }
}

function renderExportsList() {
  if (recentExports.length === 0) {
    exportsList.innerHTML = '<p class="empty-hint">Rendered videos will appear here for preview &amp; download.</p>';
    return;
  }

  exportsList.innerHTML = '';
  recentExports.forEach((item) => {
    const card = document.createElement('div');
    card.className = 'export-item';

    const title = document.createElement('div');
    title.className = 'export-item-title';
    title.textContent = item.filename;

    const meta = document.createElement('div');
    meta.className = 'export-item-meta';
    meta.textContent = `${formatTime(item.durationMs / 1000)} · ${formatBytes(item.sizeBytes)} · ${item.ext.toUpperCase()}`;

    const actions = document.createElement('div');
    actions.className = 'export-item-actions';

    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'btn btn-secondary btn-sm';
    previewBtn.textContent = 'Preview';
    previewBtn.addEventListener('click', () => openPreviewModal(item));

    const dlLink = document.createElement('a');
    dlLink.className = 'btn btn-primary btn-sm';
    dlLink.href = item.url;
    dlLink.download = item.filename;
    dlLink.textContent = 'Download';

    actions.appendChild(previewBtn);
    actions.appendChild(dlLink);

    card.appendChild(title);
    card.appendChild(meta);
    card.appendChild(actions);
    exportsList.appendChild(card);
  });
}

function openPreviewModal(exportItem) {
  previewVideo.src = exportItem.url;
  previewModalMeta.textContent = `${exportItem.filename} · ${formatTime(exportItem.durationMs / 1000)} · ${formatBytes(exportItem.sizeBytes)}`;
  modalDownloadLink.href = exportItem.url;
  modalDownloadLink.download = exportItem.filename;
  previewModal.classList.remove('hidden');
}

function closePreviewModal() {
  previewVideo.pause();
  previewModal.classList.add('hidden');
}

function triggerDownload(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function loadTrack(blobOrFile, displayTitle, displayArtist, { isDemo = false } = {}) {
  if (exporter.isRecording || offlineExporter.isExporting) {
    showToast('Stop export before switching tracks.', 'error');
    return;
  }

  trackStatusText.textContent = 'Decoding audio…';
  try {
    const peaks = await audio.loadBlobOrFile(blobOrFile);
    waveformPeaks = peaks;

    titleInput.value = displayTitle;
    artistInput.value = displayArtist;
    visualizer.updateSettings({
      title: displayTitle,
      artist: displayArtist
    });

    if (!isDemo && usingDemoCaptions) {
      applyCaptionSource('', '', { isDemo: false, silent: true });
    }

    trackStatusText.textContent = displayArtist
      ? `${displayArtist} — ${displayTitle}`
      : displayTitle;

    updateTransportUI(true);
    showToast(`Loaded "${displayTitle}"`, 'success');

    if (!isDemo && autoDetectOnUploadInput.checked) {
      runAutoCaptionDetection();
    }
  } catch (err) {
    trackStatusText.textContent = 'Failed to load audio';
    showToast(err.message || 'Could not load audio file.', 'error');
  }
}

function getTranscribeWorker() {
  if (!transcribeWorker) {
    transcribeWorker = new Worker(new URL('./transcribe-worker.js', import.meta.url), {
      type: 'module'
    });
  }
  return transcribeWorker;
}

async function runAutoCaptionDetection() {
  if (isTranscribing) return;
  if (!audio.currentSourceBlob) {
    showToast('Load an audio file first.', 'error');
    return;
  }

  isTranscribing = true;
  autoDetectCaptionsBtn.disabled = true;
  autoDetectLabel.textContent = 'Detecting Captions…';
  autoCaptionProgress.classList.remove('hidden');
  autoCaptionProgressText.textContent = 'Decoding & preparing 16 kHz audio…';
  autoCaptionProgressFill.style.width = '12%';

  try {
    const modelSpec = WHISPER_MODELS[whisperModelSelect.value] || WHISPER_MODELS['tiny-en'];
    const { pcm, duration } = await prepareAudioForTranscription(audio.currentSourceBlob, {
      vocalFocus: vocalFocusInput.checked
    });

    const worker = getTranscribeWorker();
    const output = await new Promise((resolve, reject) => {
      const cleanup = () => {
        worker.removeEventListener('message', onMsg);
        worker.removeEventListener('error', onErr);
      };

      const onErr = (err) => {
        cleanup();
        reject(new Error(err.message || 'Transcription worker failed.'));
      };

      const onMsg = (event) => {
        const data = event.data || {};
        if (data.status === 'loading') {
          autoCaptionProgressText.textContent = data.message || 'Loading AI speech model…';
          const pct = Math.max(15, Math.min(85, 15 + (data.progress || 0) * 0.65));
          autoCaptionProgressFill.style.width = `${pct}%`;
        } else if (data.status === 'transcribing') {
          autoCaptionProgressText.textContent = data.message || 'Analyzing audio for speech/lyrics…';
          autoCaptionProgressFill.style.width = '88%';
        } else if (data.status === 'complete') {
          cleanup();
          resolve(data.output);
        } else if (data.status === 'error') {
          cleanup();
          reject(new Error(data.error || 'Transcription error.'));
        }
      };

      worker.addEventListener('message', onMsg);
      worker.addEventListener('error', onErr);

      worker.postMessage(
        {
          type: 'transcribe',
          audio: pcm,
          modelId: modelSpec.id,
          isMultilingual: modelSpec.multilingual
        },
        [pcm.buffer]
      );
    });

    autoCaptionProgressFill.style.width = '100%';
    const cues = buildCuesFromWhisperOutput(output, duration);

    if (cues.length === 0) {
      captionStatusText.textContent = 'No vocals/speech detected (instrumental)';
      showToast('No vocals or speech detected in this audio.', 'info');
    } else {
      const lrcText = formatCuesAsLrc(cues);
      visualizer.setCaptions(cues);
      captionTextarea.value = lrcText;
      usingDemoCaptions = false;
      showCaptionsInput.checked = true;
      visualizer.updateSettings({ showCaptions: true });
      captionStatusText.textContent = `${cues.length} auto-detected cue${cues.length === 1 ? '' : 's'} (AI)`;
      showToast(`Detected ${cues.length} caption cues from audio!`, 'success');
    }
  } catch (err) {
    showToast(err.message || 'Auto-caption detection failed.', 'error');
  } finally {
    isTranscribing = false;
    autoDetectCaptionsBtn.disabled = false;
    autoDetectLabel.textContent = 'Auto-Detect Captions from Audio';
    setTimeout(() => {
      if (!isTranscribing) {
        autoCaptionProgress.classList.add('hidden');
      }
    }, 1500);
  }
}

function applyCaptionSource(rawText, filename = '', { isDemo = false, silent = false } = {}) {
  const duration = Number.isFinite(audio.audioEl.duration) ? audio.audioEl.duration : 0;
  const parsed = parseCaptions(rawText, filename, duration);
  visualizer.setCaptions(parsed.cues);
  captionTextarea.value = rawText;
  usingDemoCaptions = isDemo;

  if (parsed.cues.length === 0) {
    captionStatusText.textContent = 'No captions loaded';
    if (!silent && rawText.trim()) {
      showToast('No valid timed captions or lines found.', 'error');
    }
    return;
  }

  captionStatusText.textContent = `${parsed.cues.length} cue${parsed.cues.length === 1 ? '' : 's'} loaded (${parsed.format.toUpperCase()})`;
  if (!silent) {
    showToast(`Loaded ${parsed.cues.length} caption cues (${parsed.format.toUpperCase()}).`, 'success');
  }
}

async function loadCaptionFile(file) {
  try {
    const text = await file.text();
    applyCaptionSource(text, file.name, { isDemo: false });
  } catch (err) {
    showToast(`Could not read caption file: ${err.message}`, 'error');
  }
}

async function loadBuiltInDemo() {
  try {
    trackStatusText.textContent = 'Synthesizing demo track…';
    const demoBlob = await generateDemoTrackBlob();
    await loadTrack(demoBlob, 'Midnight Horizon (Demo)', 'Visua Synth Engine', { isDemo: true });
    applyCaptionSource(DEMO_LRC_CAPTIONS, 'demo.lrc', { isDemo: true, silent: true });
  } catch (err) {
    showToast(`Demo synth error: ${err.message}`, 'error');
  }
}

async function togglePlayPause() {
  try {
    if (audio.audioEl.paused) {
      await audio.play();
    } else {
      audio.pause();
    }
    updateTransportUI();
  } catch (err) {
    showToast(err.message || 'Playback failed.', 'error');
  }
}

async function startRecordingSession(mode) {
  try {
    await audio.ensureContext();
    cancelRequested = false;

    if (mode === 'full') {
      if (!Number.isFinite(audio.audioEl.duration) || audio.audioEl.duration <= 0) {
        showToast('Load an audio track before exporting.', 'error');
        return;
      }
      savedLoopBeforeExport = isLooping;
      audio.setLoop(false);
      audio.pause();
      audio.seek(0);
      await audio.play();
    } else if (audio.audioEl.paused) {
      await audio.play();
    }

    const fps = Number(fpsSelect.value) || 60;
    const bitrate = Number(bitrateSelect.value) || 8_000_000;
    const formatId = formatSelect.value;

    // Ensure one fresh painted frame before starting captureStream
    renderFrame(performance.now());

    setRecordingLock(true, mode);
    startBackgroundRecordingTicker(fps);

    const stopPromise = exporter.start({
      canvas,
      audioTracks: audio.getAudioStreamTracks(),
      fps,
      videoBitsPerSecond: bitrate,
      formatId,
      title: titleInput.value || 'visua-music-video'
    });

    showToast(
      mode === 'full'
        ? 'Exporting full track video with audio…'
        : 'Live recording started — click Stop when done.',
      'info'
    );

    const result = await stopPromise;
    stopBackgroundRecordingTicker();

    if (mode === 'full') {
      audio.setLoop(savedLoopBeforeExport);
    }

    setRecordingLock(false, null);

    if (cancelRequested) {
      URL.revokeObjectURL(result.url);
      showToast('Recording cancelled.', 'info');
      return;
    }

    recentExports.unshift(result);
    if (recentExports.length > 8) {
      const removed = recentExports.pop();
      URL.revokeObjectURL(removed.url);
    }
    renderExportsList();
    openPreviewModal(result);
    triggerDownload(result.url, result.filename);
    showToast(`Video ready: ${result.filename}`, 'success');
  } catch (err) {
    stopBackgroundRecordingTicker();
    if (mode === 'full') {
      audio.setLoop(savedLoopBeforeExport);
    }
    setRecordingLock(false, null);
    showToast(err.message || 'Video export failed.', 'error');
  }
}

function stopActiveRecording(cancel = false) {
  if (offlineExporter.isExporting) {
    offlineExporter.cancel();
    return;
  }
  if (!exporter.isRecording) return;
  cancelRequested = cancel;
  if (recordingMode === 'full') {
    audio.pause();
  }
  exporter.stop();
}

async function startOfflineExport() {
  if (!audio.currentSourceBlob) {
    showToast('Load an audio track before exporting.', 'error');
    return;
  }
  if (exporter.isRecording || offlineExporter.isExporting) return;

  audio.pause();
  setRecordingLock(true, 'offline');
  exportProgressPct.textContent = '0%';
  exportProgressFill.style.width = '0%';
  exportProgressLabel.textContent = 'Starting zero-lag offline render…';

  try {
    const result = await offlineExporter.exportTrack({
      audioBlob: audio.currentSourceBlob,
      visualizerSource: visualizer,
      resolutionKey: resolutionSelect.value,
      fps: Number(fpsSelect.value) || 60,
      videoBitsPerSecond: Number(bitrateSelect.value) || 8_000_000,
      formatId: formatSelect.value,
      smoothing: audio.smoothing,
      title: titleInput.value || 'visua-music-video',
      onProgress: ({ pct, label }) => {
        exportProgressPct.textContent = `${pct}%`;
        exportProgressFill.style.width = `${pct}%`;
        exportProgressLabel.textContent = label;
      }
    });

    setRecordingLock(false, null);
    recentExports.unshift(result);
    if (recentExports.length > 8) {
      const removed = recentExports.pop();
      URL.revokeObjectURL(removed.url);
    }
    renderExportsList();
    openPreviewModal(result);
    triggerDownload(result.url, result.filename);
    const secs = (result.renderElapsedMs / 1000).toFixed(1);
    showToast(`Zero-lag export ready in ${secs}s: ${result.filename}`, 'success');
  } catch (err) {
    setRecordingLock(false, null);
    if (err.message === 'Export cancelled.') {
      showToast('Offline export cancelled.', 'info');
    } else {
      showToast(err.message || 'Offline export failed. Try Real-Time Recording mode.', 'error');
    }
  }
}

// Render Loop
function renderFrame(nowMs) {
  lastRafAt = nowMs;
  if (offlineExporter.isExporting) return;

  const metrics = audio.sampleMetrics(nowMs);
  visualizer.render(metrics, {
    currentTime: audio.audioEl.currentTime || 0,
    duration: audio.audioEl.duration || 0,
    isExporting: exporter.isRecording
  }, nowMs);
  meterBass.style.height = `${Math.max(15, Math.round(metrics.bass * 100))}%`;
  meterMid.style.height = `${Math.max(15, Math.round(metrics.lowMid * 100))}%`;
  meterTreble.style.height = `${Math.max(15, Math.round(metrics.treble * 100))}%`;
  updateTransportUI();
}

function startRenderLoop() {
  const tick = (nowMs) => {
    renderFrame(nowMs);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// Event Wiring
audioFileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const parsed = parseTrackFilename(file.name);
  await loadTrack(file, parsed.title, parsed.artist);
  audioFileInput.value = '';
});

loadDemoBtn.addEventListener('click', loadBuiltInDemo);

recordLiveBtn.addEventListener('click', () => {
  if (exporter.isRecording) {
    stopActiveRecording(false);
  } else {
    startRecordingSession('live');
  }
});

exportFullBtn.addEventListener('click', () => {
  if (exporter.isRecording || offlineExporter.isExporting) return;
  if (exportEngineSelect.value === 'offline' && isOfflineExportSupported()) {
    startOfflineExport();
  } else {
    startRecordingSession('full');
  }
});

hudStopBtn.addEventListener('click', () => stopActiveRecording(false));
hudCancelBtn.addEventListener('click', () => stopActiveRecording(true));
cancelExportProgressBtn.addEventListener('click', () => stopActiveRecording(true));

audio.audioEl.addEventListener('ended', () => {
  if (recordingMode === 'full' && exporter.isRecording) {
    exporter.stop();
  }
  updateTransportUI();
});

playPauseBtn.addEventListener('click', togglePlayPause);

restartBtn.addEventListener('click', () => {
  audio.seek(0);
  updateTransportUI();
});

loopBtn.addEventListener('click', () => {
  isLooping = !isLooping;
  audio.setLoop(isLooping);
  loopBtn.classList.toggle('active', isLooping);
});

muteBtn.addEventListener('click', () => {
  const nextMuted = !audio.muted;
  audio.setMuted(nextMuted);
  volOnIcon.classList.toggle('hidden', nextMuted);
  volOffIcon.classList.toggle('hidden', !nextMuted);
});

volumeInput.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  audio.setVolume(val);
  if (val > 0 && audio.muted) {
    audio.setMuted(false);
    volOnIcon.classList.remove('hidden');
    volOffIcon.classList.add('hidden');
  }
});

// Scrubber seek (click & drag)
let isScrubbing = false;
function scrubToPointer(clientX) {
  const rect = waveformScrubber.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
  if (Number.isFinite(audio.audioEl.duration) && audio.audioEl.duration > 0) {
    audio.seek(ratio * audio.audioEl.duration);
    updateTransportUI();
  }
}

waveformScrubber.addEventListener('pointerdown', (e) => {
  if (recordingMode === 'full') return;
  isScrubbing = true;
  waveformScrubber.setPointerCapture(e.pointerId);
  scrubToPointer(e.clientX);
});

waveformScrubber.addEventListener('pointermove', (e) => {
  if (!isScrubbing) return;
  scrubToPointer(e.clientX);
});

waveformScrubber.addEventListener('pointerup', () => {
  isScrubbing = false;
});

// Presets & Visual Controls
presetGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.preset-card');
  if (!btn) return;
  document.querySelectorAll('.preset-card').forEach((c) => c.classList.remove('active'));
  btn.classList.add('active');
  visualizer.updateSettings({ preset: btn.dataset.preset });
});

[primaryColorInput, secondaryColorInput, bgColorInput].forEach((input) => {
  input.addEventListener('input', () => {
    document.querySelectorAll('.theme-pill').forEach((p) => p.classList.remove('active'));
    visualizer.updateSettings({
      primaryColor: primaryColorInput.value,
      secondaryColor: secondaryColorInput.value,
      bgColor: bgColorInput.value
    });
  });
});

sensitivityInput.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  sensitivityVal.textContent = `${val.toFixed(2)}×`;
  audio.setSensitivity(val);
  visualizer.updateSettings({ sensitivity: val });
});

smoothingInput.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  smoothingVal.textContent = val.toFixed(2);
  audio.setSmoothing(val);
});

glowInput.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  glowVal.textContent = `${Math.round(val * 100)}%`;
  visualizer.updateSettings({ glowIntensity: val });
});

particlesInput.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  particlesVal.textContent = `${Math.round(val * 100)}%`;
  visualizer.updateSettings({ particleDensity: val });
});

barsInput.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  barsVal.textContent = String(val);
  visualizer.updateSettings({ barCount: val });
});

autoCyclePresetsInput.addEventListener('change', (e) => {
  visualizer.updateSettings({ autoCyclePresets: e.target.checked });
});

beatZoomInput.addEventListener('change', (e) => {
  visualizer.updateSettings({ beatZoom: e.target.checked });
});

beatFlashInput.addEventListener('change', (e) => {
  visualizer.updateSettings({ beatFlash: e.target.checked });
});

crtScanlinesInput.addEventListener('change', (e) => {
  visualizer.updateSettings({ crtScanlines: e.target.checked });
});

bgAnimationSelect.addEventListener('change', (e) => {
  visualizer.updateSettings({ bgAnimation: e.target.value });
});

function toggleFullscreenStage() {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else if (canvasFrame.requestFullscreen) {
    canvasFrame.requestFullscreen().catch(() => {});
  }
}

fullscreenBtn.addEventListener('click', toggleFullscreenStage);

titleInput.addEventListener('input', (e) => {
  visualizer.updateSettings({ title: e.target.value });
});

artistInput.addEventListener('input', (e) => {
  visualizer.updateSettings({ artist: e.target.value });
});

showOverlayInput.addEventListener('change', (e) => {
  visualizer.updateSettings({ showOverlay: e.target.checked });
});

showProgressInput.addEventListener('change', (e) => {
  visualizer.updateSettings({ showProgressBar: e.target.checked });
});

showSubscribeInput.addEventListener('change', (e) => {
  visualizer.updateSettings({ showSubscribe: e.target.checked });
});

subscribePositionSelect.addEventListener('change', (e) => {
  visualizer.updateSettings({ subscribePosition: e.target.value });
});

subscribeStyleSelect.addEventListener('change', (e) => {
  visualizer.updateSettings({ subscribeStyle: e.target.value });
});

subscribeTextInput.addEventListener('input', (e) => {
  visualizer.updateSettings({ subscribeText: e.target.value });
});

function loadImageFile(file, callback) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    callback(img);
    URL.revokeObjectURL(url);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    showToast('Could not read image file.', 'error');
  };
  img.src = url;
}

coverArtInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  loadImageFile(file, (img) => {
    visualizer.setCoverImage(img);
    showToast('Center cover artwork applied.', 'success');
  });
  coverArtInput.value = '';
});

clearCoverBtn.addEventListener('click', () => {
  visualizer.setCoverImage(null);
});

bgArtInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  loadImageFile(file, (img) => {
    visualizer.setBackgroundImage(img);
    showToast('Backdrop image applied.', 'success');
  });
  bgArtInput.value = '';
});

clearBgBtn.addEventListener('click', () => {
  visualizer.setBackgroundImage(null);
});

// Caption Controls
autoDetectCaptionsBtn.addEventListener('click', runAutoCaptionDetection);

captionFileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  await loadCaptionFile(file);
  captionFileInput.value = '';
});

toggleCaptionEditorBtn.addEventListener('click', () => {
  captionEditor.classList.toggle('hidden');
});

clearCaptionsBtn.addEventListener('click', () => {
  applyCaptionSource('', '', { isDemo: false, silent: true });
  showToast('Captions cleared.', 'info');
});

applyCaptionsBtn.addEventListener('click', () => {
  applyCaptionSource(captionTextarea.value, '', { isDemo: false });
});

sampleCaptionsBtn.addEventListener('click', () => {
  applyCaptionSource(DEMO_LRC_CAPTIONS, 'sample.lrc', { isDemo: true });
});

showCaptionsInput.addEventListener('change', (e) => {
  visualizer.updateSettings({ showCaptions: e.target.checked });
});

captionStyleSelect.addEventListener('change', (e) => {
  visualizer.updateSettings({ captionStyle: e.target.value });
});

function updateCaptionCoordHint() {
  const { x, y } = visualizer.getCaptionAnchor(canvas.width, canvas.height);
  const pctX = Math.round((x / Math.max(1, canvas.width)) * 100);
  const pctY = Math.round((y / Math.max(1, canvas.height)) * 100);
  captionCoordHint.textContent = `Drag captions on the video to move · X ${pctX}% · Y ${pctY}%`;
}

captionPositionSelect.addEventListener('change', (e) => {
  const pos = e.target.value;
  if (pos === 'top') {
    visualizer.updateSettings({ captionPosition: 'top', captionX: 0.5, captionY: 0.11 });
  } else if (pos === 'center') {
    visualizer.updateSettings({ captionPosition: 'center', captionX: 0.5, captionY: 0.5 });
  } else if (pos === 'bottom') {
    visualizer.updateSettings({ captionPosition: 'bottom', captionX: 0.5, captionY: 0.74 });
  } else {
    visualizer.updateSettings({ captionPosition: 'custom' });
  }
  updateCaptionCoordHint();
});

// Direct canvas drag-to-move for captions
let captionDragState = null;

function getCanvasPoint(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
    y: ((clientY - rect.top) / Math.max(1, rect.height)) * canvas.height
  };
}

function isPointInCaptionBox(pt) {
  if (!visualizer.settings.showCaptions || visualizer.captions.length === 0) return false;
  const b = visualizer.lastCaptionBounds;
  if (!b) return false;
  const pad = Math.min(canvas.width, canvas.height) * 0.025;
  return (
    pt.x >= b.x - pad &&
    pt.x <= b.x + b.width + pad &&
    pt.y >= b.y - pad &&
    pt.y <= b.y + b.height + pad
  );
}

canvas.addEventListener('pointerdown', (e) => {
  if (recordingMode === 'full') return;
  const pt = getCanvasPoint(e.clientX, e.clientY);
  if (!isPointInCaptionBox(pt)) return;

  const anchor = visualizer.getCaptionAnchor(canvas.width, canvas.height);
  captionDragState = {
    pointerId: e.pointerId,
    offsetX: anchor.x - pt.x,
    offsetY: anchor.y - pt.y
  };
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.remove('can-grab');
  canvas.classList.add('grabbing');
  visualizer.setCaptionInteraction({ hovering: true, dragging: true });
});

canvas.addEventListener('pointermove', (e) => {
  const pt = getCanvasPoint(e.clientX, e.clientY);

  if (captionDragState && e.pointerId === captionDragState.pointerId) {
    let normX = (pt.x + captionDragState.offsetX) / Math.max(1, canvas.width);
    let normY = (pt.y + captionDragState.offsetY) / Math.max(1, canvas.height);

    // Gentle snap to horizontal / vertical center
    if (Math.abs(normX - 0.5) < 0.015) normX = 0.5;
    if (Math.abs(normY - 0.5) < 0.015) normY = 0.5;

    normX = Math.max(0.08, Math.min(0.92, normX));
    normY = Math.max(0.06, Math.min(0.94, normY));

    captionPositionSelect.value = 'custom';
    visualizer.updateSettings({
      captionPosition: 'custom',
      captionX: normX,
      captionY: normY
    });
    updateCaptionCoordHint();
    return;
  }

  const hovering = isPointInCaptionBox(pt);
  canvas.classList.toggle('can-grab', hovering);
  visualizer.setCaptionInteraction({ hovering, dragging: false });
});

function endCaptionDrag(e) {
  if (captionDragState && (!e || e.pointerId === captionDragState.pointerId)) {
    captionDragState = null;
    canvas.classList.remove('grabbing');
    const hovering = e ? isPointInCaptionBox(getCanvasPoint(e.clientX, e.clientY)) : false;
    canvas.classList.toggle('can-grab', hovering);
    visualizer.setCaptionInteraction({ hovering, dragging: false });
  }
}

canvas.addEventListener('pointerup', endCaptionDrag);
canvas.addEventListener('pointercancel', endCaptionDrag);
canvas.addEventListener('pointerleave', () => {
  if (!captionDragState) {
    canvas.classList.remove('can-grab');
    visualizer.setCaptionInteraction({ hovering: false, dragging: false });
  }
});

captionFontSelect.addEventListener('change', (e) => {
  visualizer.updateSettings({ captionFont: e.target.value });
});

captionAnimationSelect.addEventListener('change', (e) => {
  visualizer.updateSettings({ captionAnimation: e.target.value });
});

captionTextColorInput.addEventListener('input', (e) => {
  visualizer.updateSettings({ captionTextColor: e.target.value });
});

captionAccentColorInput.addEventListener('input', (e) => {
  visualizer.updateSettings({ captionAccentColor: e.target.value });
});

captionOutlineInput.addEventListener('change', (e) => {
  visualizer.updateSettings({ captionOutline: e.target.checked });
});

captionUppercaseInput.addEventListener('change', (e) => {
  visualizer.updateSettings({ captionUppercase: e.target.checked });
});

captionSizeInput.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  captionSizeVal.textContent = `${val.toFixed(2)}×`;
  visualizer.updateSettings({ captionSize: val });
});

captionBgOpacityInput.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  captionBgOpacityVal.textContent = `${Math.round(val * 100)}%`;
  visualizer.updateSettings({ captionBgOpacity: val });
});

resolutionSelect.addEventListener('change', () => {
  visualizer.setResolution(resolutionSelect.value);
  updateStageMeta();
});

fpsSelect.addEventListener('change', updateStageMeta);

// Drag-and-drop audio anywhere on window
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth += 1;
  dropOverlay.classList.remove('hidden');
});

window.addEventListener('dragleave', (e) => {
  e.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropOverlay.classList.add('hidden');
});

window.addEventListener('dragover', (e) => {
  e.preventDefault();
});

window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  dropOverlay.classList.add('hidden');
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (['srt', 'vtt', 'lrc', 'txt'].includes(ext)) {
    await loadCaptionFile(file);
    return;
  }
  if (file.type.startsWith('image/')) {
    loadImageFile(file, (img) => {
      visualizer.setCoverImage(img);
      showToast('Cover artwork updated.', 'success');
    });
    return;
  }
  const parsed = parseTrackFilename(file.name);
  await loadTrack(file, parsed.title, parsed.artist);
});

// Spacebar play/pause & F fullscreen when not typing in an input
window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlayPause();
  } else if (e.code === 'KeyF') {
    e.preventDefault();
    toggleFullscreenStage();
  }
});

closeModalBtn.addEventListener('click', closePreviewModal);
modalCloseSecondaryBtn.addEventListener('click', closePreviewModal);
previewModal.addEventListener('click', (e) => {
  if (e.target === previewModal) closePreviewModal();
});

// Initialize
buildThemePills();
populateFormats();
if (!isOfflineExportSupported()) {
  exportEngineSelect.value = 'realtime';
  exportEngineSelect.querySelector('option[value="offline"]').disabled = true;
}
visualizer.setResolution(resolutionSelect.value);
updateStageMeta();
startRenderLoop();
loadBuiltInDemo();
