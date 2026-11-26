/**
 * Parses .srt, .vtt, .lrc, and plain-text caption/lyric files into
 * sorted cue objects: { start: number, end: number | null, text: string }.
 */

function parseTimestamp(raw) {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 3) {
    const h = Number(parts[0]) || 0;
    const m = Number(parts[1]) || 0;
    const s = Number(parts[2]) || 0;
    return h * 3600 + m * 60 + s;
  }
  if (parts.length === 2) {
    const m = Number(parts[0]) || 0;
    const s = Number(parts[1]) || 0;
    return m * 60 + s;
  }
  return Number(clean) || 0;
}

function stripMarkup(text) {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\{\\[^}]+\}/g, '')
    .trim();
}

export function parseSrtOrVtt(content) {
  const normalized = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/^WEBVTT[^\n]*\n+/i, '');

  const blocks = normalized.split(/\n{2,}/);
  const cues = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd()).filter(Boolean);
    if (lines.length === 0) continue;

    // Skip VTT NOTE/STYLE/REGION blocks
    if (/^(NOTE|STYLE|REGION)\b/i.test(lines[0])) continue;

    let timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx === -1) continue;

    const timeLine = lines[timeLineIdx];
    const match = timeLine.match(
      /(\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?\s*-->\s*(\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?/
    );
    if (!match) continue;

    const [startRaw, endRaw] = timeLine.split('-->').map((s) => s.trim().split(/\s+/)[0]);
    const start = parseTimestamp(startRaw);
    const end = parseTimestamp(endRaw);
    const text = stripMarkup(lines.slice(timeLineIdx + 1).join('\n'));
    if (!text) continue;

    cues.push({
      start,
      end: end > start ? end : start + 3,
      text
    });
  }

  return cues.sort((a, b) => a.start - b.start);
}

export function parseLrc(content) {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const cues = [];
  const meta = { title: '', artist: '' };
  const timeTagRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Extract optional metadata tags
    const tiMatch = line.match(/^\[ti:([^\]]+)\]$/i);
    if (tiMatch) {
      meta.title = tiMatch[1].trim();
      continue;
    }
    const arMatch = line.match(/^\[ar:([^\]]+)\]$/i);
    if (arMatch) {
      meta.artist = arMatch[1].trim();
      continue;
    }

    const timestamps = [];
    let match;
    timeTagRegex.lastIndex = 0;
    while ((match = timeTagRegex.exec(line)) !== null) {
      const mins = Number(match[1]) || 0;
      const secs = Number(match[2]) || 0;
      const fracRaw = match[3] || '0';
      const frac = fracRaw.length === 3 ? Number(fracRaw) / 1000 : Number(fracRaw) / Math.pow(10, fracRaw.length);
      timestamps.push(mins * 60 + secs + frac);
    }

    if (timestamps.length === 0) continue;

    const lyricText = stripMarkup(line.replace(timeTagRegex, '').trim());
    for (const start of timestamps) {
      cues.push({ start, end: null, text: lyricText });
    }
  }

  cues.sort((a, b) => a.start - b.start);

  // Fill LRC end times from the next cue's start time
  for (let i = 0; i < cues.length; i += 1) {
    if (cues[i].end === null) {
      cues[i].end = i + 1 < cues.length ? Math.max(cues[i].start + 0.25, cues[i + 1].start) : null;
    }
  }

  // Filter out trailing empty instrumental-break markers if desired, keeping text cues
  const filtered = cues.filter((c) => c.text.length > 0);
  return { cues: filtered, meta };
}

export function parsePlainTextCaptions(content, totalDuration = 0) {
  const lines = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];
  const span = totalDuration > 1 ? totalDuration : lines.length * 4;
  const perLine = span / lines.length;

  return lines.map((text, idx) => ({
    start: idx * perLine,
    end: (idx + 1) * perLine,
    text
  }));
}

export function parseCaptions(content, filename = '', totalDuration = 0) {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const trimmed = (content || '').trim();
  if (!trimmed) return { cues: [], meta: { title: '', artist: '' }, format: 'empty' };

  if (ext === 'srt' || ext === 'vtt' || trimmed.includes('-->')) {
    return {
      cues: parseSrtOrVtt(trimmed),
      meta: { title: '', artist: '' },
      format: ext === 'vtt' || /^WEBVTT/i.test(trimmed) ? 'vtt' : 'srt'
    };
  }

  if (ext === 'lrc' || /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(trimmed)) {
    const parsed = parseLrc(trimmed);
    return {
      cues: parsed.cues,
      meta: parsed.meta,
      format: 'lrc'
    };
  }

  return {
    cues: parsePlainTextCaptions(trimmed, totalDuration),
    meta: { title: '', artist: '' },
    format: 'txt'
  };
}

export function findActiveCueIndex(cues, currentTime) {
  if (!cues || cues.length === 0) return -1;

  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    const nextStart = i + 1 < cues.length ? cues[i + 1].start : Infinity;
    const effectiveEnd = cue.end !== null ? cue.end : nextStart;
    if (currentTime >= cue.start && currentTime < effectiveEnd) {
      return i;
    }
  }
  return -1;
}

export const DEMO_LRC_CAPTIONS = `[ti:Midnight Horizon (Demo)]
[ar:Visua Synth Engine]
[00:00.40]Neon skies ignite across the midnight line
[00:04.00]Feel the bassline pulse in synchronized time
[00:08.00]Every frequency paints light across the dark
[00:12.00]Drop your track and export your visual art`;
