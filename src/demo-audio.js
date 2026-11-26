/**
 * Synthesizes a 16-second 120 BPM stereo synthwave demo track offline
 * and encodes it as a 16-bit PCM WAV Blob so it runs through the exact
 * same <audio> + MediaElementAudioSourceNode pipeline as uploaded files.
 */

function encodeWavFromAudioBuffer(buffer) {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels = [];
  for (let ch = 0; ch < numChannels; ch += 1) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export async function generateDemoTrackBlob() {
  const sampleRate = 44100;
  const bpm = 120;
  const beatDur = 60 / bpm; // 0.5s
  const totalBeats = 32; // 16s
  const duration = totalBeats * beatDur;

  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new OfflineCtx(2, Math.floor(sampleRate * duration), sampleRate);

  const master = ctx.createGain();
  master.gain.value = 0.85;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 12;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.18;

  master.connect(compressor);
  compressor.connect(ctx.destination);

  // Shared noise buffer for snare & hi-hats
  const noiseBuffer = ctx.createBuffer(1, sampleRate, sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i += 1) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  // Kick drum on every beat
  for (let beat = 0; beat < totalBeats; beat += 1) {
    const t = beat * beatDur;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.09);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.28);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.95, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.34);
  }

  // Snare / clap on beats 2 & 4
  for (let beat = 1; beat < totalBeats; beat += 2) {
    const t = beat * beatDur;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.45, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    noise.start(t);
    noise.stop(t + 0.24);
  }

  // 16th-note hi-hats
  const sixteenth = beatDur / 4;
  for (let step = 0; step < totalBeats * 4; step += 1) {
    const t = step * sixteenth;
    const isOffbeat = step % 4 === 2;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7200;

    const gain = ctx.createGain();
    const amp = isOffbeat ? 0.18 : (step % 2 === 0 ? 0.09 : 0.05);
    const decay = isOffbeat ? 0.09 : 0.04;
    gain.gain.setValueAtTime(amp, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + decay);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    noise.start(t);
    noise.stop(t + decay + 0.01);
  }

  // Chord progression (Am - F - C - G) across 2 bars each, twice
  const progression = [
    { bass: 45, chord: [57, 60, 64, 69] }, // Am
    { bass: 41, chord: [53, 57, 60, 65] }, // F
    { bass: 48, chord: [60, 64, 67, 72] }, // C
    { bass: 43, chord: [55, 59, 62, 67] }  // G
  ];

  for (let bar = 0; bar < 8; bar += 1) {
    const prog = progression[Math.floor(bar / 1) % progression.length];
    const barStart = bar * 4 * beatDur;

    // Warm stereo pad
    prog.chord.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = midiToFreq(midi);
      osc.detune.value = (idx % 2 === 0 ? -7 : 7);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(650, barStart);
      filter.frequency.linearRampToValueAtTime(1450, barStart + 2 * beatDur);
      filter.frequency.linearRampToValueAtTime(750, barStart + 4 * beatDur);

      const panner = ctx.createStereoPanner();
      panner.pan.value = (idx - 1.5) * 0.35;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, barStart);
      gain.gain.linearRampToValueAtTime(0.075, barStart + 0.25);
      gain.gain.setValueAtTime(0.075, barStart + 4 * beatDur - 0.15);
      gain.gain.linearRampToValueAtTime(0.001, barStart + 4 * beatDur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(master);
      osc.start(barStart);
      osc.stop(barStart + 4 * beatDur + 0.02);
    });

    // Driving 8th-note synth bass
    for (let eighth = 0; eighth < 8; eighth += 1) {
      const t = barStart + eighth * (beatDur / 2);
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const octaveJump = eighth % 4 === 3 ? 12 : 0;
      osc.frequency.value = midiToFreq(prog.bass + octaveJump);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 3.5;
      filter.frequency.setValueAtTime(900, t);
      filter.frequency.exponentialRampToValueAtTime(190, t + 0.2);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 0.23);
    }

    // Shimmering 16th-note arpeggio
    const arpPattern = [0, 1, 2, 3, 2, 1, 3, 2];
    for (let step = 0; step < 16; step += 1) {
      const t = barStart + step * sixteenth;
      const noteMidi = prog.chord[arpPattern[step % arpPattern.length]] + (step >= 8 ? 12 : 0);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = midiToFreq(noteMidi);

      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.sin(step * 0.7) * 0.55;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

      osc.connect(gain);
      gain.connect(panner);
      panner.connect(master);
      osc.start(t);
      osc.stop(t + 0.22);
    }
  }

  const rendered = await ctx.startRendering();
  return encodeWavFromAudioBuffer(rendered);
}
