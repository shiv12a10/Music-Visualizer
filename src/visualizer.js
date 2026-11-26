/**
 * Canvas 2D music visualizer renderer supporting multiple studio presets,
 * logarithmic spectrum binning, beat-reactive particles, cover art,
 * custom typography overlay, burned-in captions, and resolution-independent scaling.
 */

import { findActiveCueIndex } from './captions.js';

export const COLOR_THEMES = {
  cyber: {
    name: 'Cyber Cyan',
    primary: '#38bdf8',
    secondary: '#a855f7',
    bg: '#070913'
  },
  solar: {
    name: 'Solar Flare',
    primary: '#fb923c',
    secondary: '#f43f5e',
    bg: '#10070c'
  },
  emerald: {
    name: 'Emerald Pulse',
    primary: '#34d399',
    secondary: '#22d3ee',
    bg: '#050e0c'
  },
  gold: {
    name: 'Gold Vinyl',
    primary: '#fbbf24',
    secondary: '#f97316',
    bg: '#0c0a07'
  },
  crimson: {
    name: 'Crimson Rock',
    primary: '#ef4444',
    secondary: '#f59e0b',
    bg: '#110406'
  },
  violet: {
    name: 'Electric Stage',
    primary: '#c084fc',
    secondary: '#ec4899',
    bg: '#0b0414'
  },
  toxic: {
    name: 'Toxic Neon',
    primary: '#a3e635',
    secondary: '#06b6d4',
    bg: '#050d07'
  },
  mono: {
    name: 'Monochrome Studio',
    primary: '#f8fafc',
    secondary: '#94a3b8',
    bg: '#09090b'
  }
};

export const RESOLUTIONS = {
  '1080p-landscape': { width: 1920, height: 1080, label: '1080p Landscape (16:9)' },
  '720p-landscape': { width: 1280, height: 720, label: '720p HD (16:9)' },
  '1080p-vertical': { width: 1080, height: 1920, label: '1080p Vertical (9:16)' },
  '1080p-square': { width: 1080, height: 1080, label: '1080p Square (1:1)' }
};

function hexToRgb(hex) {
  const clean = (hex || '#38bdf8').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export class MusicVisualizer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });

    this.settings = {
      preset: 'radial-halo',
      primaryColor: COLOR_THEMES.cyber.primary,
      secondaryColor: COLOR_THEMES.cyber.secondary,
      bgColor: COLOR_THEMES.cyber.bg,
      glowIntensity: 0.8,
      particleDensity: 0.75,
      barCount: 72,
      showOverlay: true,
      showProgressBar: true,
      title: 'Midnight Horizon (Demo)',
      artist: 'Visua Synth Engine',
      sensitivity: 1.15,
      showCaptions: true,
      captionStyle: 'karaoke',
      captionFont: 'modern',
      captionAnimation: 'fade-up',
      captionPosition: 'bottom',
      captionX: 0.5,
      captionY: 0.74,
      captionSize: 1.0,
      captionTextColor: '#ffffff',
      captionAccentColor: '#38bdf8',
      captionBgOpacity: 0.76,
      captionOutline: true,
      captionUppercase: false,
      showSubscribe: true,
      subscribePosition: 'bottom-right',
      subscribeStyle: 'youtube',
      subscribeText: 'SUBSCRIBE',
      beatZoom: true,
      beatFlash: false,
      crtScanlines: false,
      autoCyclePresets: false,
      bgAnimation: 'arcade-grid'
    };

    this.captions = [];
    this.coverImage = null;
    this.bgImage = null;
    this.cachedBgCanvas = null;
    this.cachedBgKey = '';
    this.isHoveringCaption = false;
    this.isDraggingCaption = false;
    this.lastCaptionBounds = null;

    this.peakCaps = new Float32Array(128);
    this.smoothedBins = new Float32Array(128);
    this.shockwaves = [];
    this.particles = [];
    this.stars = [];
    this.embers = [];
    this.tunnelRings = [];
    this.bgScroll = 0;
    this.bgLasers = [];
    this.bgEnemies = [];
    this.bgSparks = [];
    this.bgBuildings = [];
    this.bgDrops = [];
    this.rotation = 0;
    this.lastFrameTime = performance.now();

    this.initParticles(140);
    this.initStars(220);
    this.initEmbers(120);
    this.initTunnelRings(12);
    this.initBgGameEntities();
  }

  setResolution(resKey) {
    const spec = RESOLUTIONS[resKey] || RESOLUTIONS['1080p-landscape'];
    this.canvas.width = spec.width;
    this.canvas.height = spec.height;
    this.canvas.style.aspectRatio = `${spec.width} / ${spec.height}`;
    this.cachedBgCanvas = null;
  }

  updateSettings(partial) {
    Object.assign(this.settings, partial);
  }

  setCoverImage(img) {
    this.coverImage = img || null;
  }

  setBackgroundImage(img) {
    this.bgImage = img || null;
    this.cachedBgCanvas = null;
    this.cachedBgKey = '';
  }

  ensureBlurredBgCache(w, h) {
    if (!this.bgImage) return null;
    const key = `${w}x${h}`;
    if (this.cachedBgCanvas && this.cachedBgKey === key) {
      return this.cachedBgCanvas;
    }

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d', { alpha: false });
    octx.fillStyle = this.settings.bgColor;
    octx.fillRect(0, 0, w, h);

    const imgAspect = this.bgImage.width / Math.max(1, this.bgImage.height);
    const canvasAspect = w / h;
    let drawW = w;
    let drawH = h;
    if (imgAspect > canvasAspect) {
      drawH = h;
      drawW = h * imgAspect;
    } else {
      drawW = w;
      drawH = w / imgAspect;
    }

    octx.save();
    octx.globalAlpha = 0.36;
    octx.filter = 'blur(18px) saturate(1.25)';
    octx.drawImage(this.bgImage, (w - drawW * 1.06) / 2, (h - drawH * 1.06) / 2, drawW * 1.06, drawH * 1.06);
    octx.restore();

    this.cachedBgCanvas = off;
    this.cachedBgKey = key;
    return off;
  }

  setCaptions(cues) {
    this.captions = Array.isArray(cues) ? cues : [];
  }

  setCaptionInteraction({ hovering = false, dragging = false } = {}) {
    this.isHoveringCaption = Boolean(hovering);
    this.isDraggingCaption = Boolean(dragging);
  }

  getCaptionAnchor(w, h) {
    const { captionPosition, captionX, captionY, showOverlay } = this.settings;
    if (captionPosition === 'custom') {
      return {
        x: w * Math.max(0.08, Math.min(0.92, captionX ?? 0.5)),
        y: h * Math.max(0.06, Math.min(0.94, captionY ?? 0.74))
      };
    }
    if (captionPosition === 'top') {
      return { x: w * 0.5, y: h * 0.11 };
    }
    if (captionPosition === 'center') {
      return { x: w * 0.5, y: h * 0.5 };
    }
    const isPortrait = h > w;
    return {
      x: w * 0.5,
      y: showOverlay ? h * (isPortrait ? 0.77 : 0.74) : h * 0.86
    };
  }

  initParticles(count) {
    this.particles = [];
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        angle: Math.random() * Math.PI * 2,
        radiusFactor: 0.18 + Math.random() * 0.42,
        speed: (0.12 + Math.random() * 0.35) * (Math.random() < 0.5 ? 1 : -1),
        size: 1.2 + Math.random() * 2.8,
        alpha: 0.2 + Math.random() * 0.7,
        hueMix: Math.random()
      });
    }
  }

  initStars(count) {
    this.stars = [];
    for (let i = 0; i < count; i += 1) {
      this.stars.push({
        x: (Math.random() * 2 - 1),
        y: (Math.random() * 2 - 1),
        z: Math.random(),
        pz: 1,
        hueMix: Math.random()
      });
    }
  }

  initEmbers(count) {
    this.embers = [];
    for (let i = 0; i < count; i += 1) {
      this.embers.push({
        x: Math.random(),
        y: Math.random(),
        vy: 0.14 + Math.random() * 0.34,
        vx: (Math.random() - 0.5) * 0.08,
        size: 1.5 + Math.random() * 3.2,
        alpha: 0.3 + Math.random() * 0.7,
        hueMix: Math.random()
      });
    }
  }

  initTunnelRings(count) {
    this.tunnelRings = [];
    for (let i = 0; i < count; i += 1) {
      this.tunnelRings.push({
        z: i / count,
        rot: i * 0.14
      });
    }
  }

  initBgGameEntities() {
    this.bgEnemies = [];
    for (let i = 0; i < 10; i += 1) {
      this.bgEnemies.push({
        x: 0.1 + Math.random() * 0.8,
        y: Math.random() * 0.55,
        speed: 0.04 + Math.random() * 0.08,
        size: 0.018 + Math.random() * 0.016,
        rot: Math.random() * Math.PI * 2,
        sides: i % 2 === 0 ? 4 : 6,
        hueMix: Math.random()
      });
    }
    this.bgLasers = [];
    this.bgSparks = [];

    this.bgBuildings = [];
    for (let layer = 0; layer < 2; layer += 1) {
      const count = layer === 0 ? 18 : 14;
      for (let i = 0; i < count; i += 1) {
        this.bgBuildings.push({
          layer,
          x: i / count,
          w: (1 / count) * (0.78 + Math.random() * 0.35),
          h: layer === 0 ? 0.18 + Math.random() * 0.28 : 0.1 + Math.random() * 0.2,
          seed: Math.floor(Math.random() * 1000)
        });
      }
    }

    this.bgDrops = [];
    for (let i = 0; i < 42; i += 1) {
      this.bgDrops.push({
        x: (i + 0.5) / 42,
        y: Math.random(),
        speed: 0.12 + Math.random() * 0.26,
        kind: i % 4,
        hueMix: Math.random()
      });
    }
  }

  drawBackgroundGameAnimation(ctx, w, h, minDim, bass, energy, beatPulse, isBeat, dt) {
    const mode = this.settings.bgAnimation;
    if (mode === 'arcade-grid') {
      this.drawBgArcadeGrid(ctx, w, h, minDim, bass, energy, beatPulse, dt);
    } else if (mode === 'space-battle') {
      this.drawBgSpaceBattle(ctx, w, h, minDim, bass, energy, beatPulse, isBeat, dt);
    } else if (mode === 'cyber-city') {
      this.drawBgCyberCity(ctx, w, h, minDim, bass, energy, beatPulse, dt);
    } else if (mode === 'matrix-arcade') {
      this.drawBgMatrixArcade(ctx, w, h, minDim, bass, energy, beatPulse, dt);
    }
  }

  drawBgArcadeGrid(ctx, w, h, minDim, bass, energy, beatPulse, dt) {
    const { primaryColor, secondaryColor } = this.settings;
    const horizonY = h * 0.56;
    this.bgScroll = (this.bgScroll + dt * (0.55 + bass * 1.9 + beatPulse * 1.2)) % 1;

    ctx.save();

    // Retro striped synthwave sun behind horizon
    const sunR = minDim * (0.19 + beatPulse * 0.022);
    const sunCx = w * 0.5;
    const sunCy = horizonY - sunR * 0.12;
    const sunGrad = ctx.createLinearGradient(0, sunCy - sunR, 0, sunCy + sunR);
    sunGrad.addColorStop(0, rgba(secondaryColor, 0.55));
    sunGrad.addColorStop(0.55, rgba(primaryColor, 0.42));
    sunGrad.addColorStop(1, rgba(primaryColor, 0.06));

    ctx.save();
    ctx.beginPath();
    ctx.arc(sunCx, sunCy, sunR, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = sunGrad;
    ctx.fillRect(sunCx - sunR, sunCy - sunR, sunR * 2, sunR * 2);

    // Cut retro scan stripes across lower half of sun
    ctx.fillStyle = rgba(this.settings.bgColor, 0.88);
    for (let s = 0; s < 6; s += 1) {
      const sy = sunCy + sunR * (0.08 + s * 0.14);
      const sh = sunR * (0.028 + s * 0.008);
      ctx.fillRect(sunCx - sunR, sy, sunR * 2, sh);
    }
    ctx.restore();

    // Scrolling wireframe mountain silhouettes along horizon
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    const peaks = 24;
    for (let i = 0; i <= peaks; i += 1) {
      const t = i / peaks;
      const x = t * w;
      const distCenter = Math.abs(t - 0.5) * 2;
      const ridge = (Math.sin(t * 17 + this.rotation * 0.35) * 0.5 + 0.5) * 0.6
        + (Math.cos(t * 31 - this.rotation * 0.2) * 0.5 + 0.5) * 0.4;
      const peakH = h * (0.03 + ridge * 0.095 * (0.35 + distCenter * 0.85)) * (1 + bass * 0.25);
      ctx.lineTo(x, horizonY - peakH);
    }
    ctx.lineTo(w, horizonY);
    ctx.closePath();
    ctx.fillStyle = rgba(this.settings.bgColor, 0.82);
    ctx.fill();
    ctx.strokeStyle = rgba(secondaryColor, 0.48);
    ctx.lineWidth = Math.max(1.5, minDim * 0.002);
    ctx.stroke();

    // Infinite 3D scrolling floor grid
    const floorH = h - horizonY;
    ctx.strokeStyle = rgba(primaryColor, 0.26 + beatPulse * 0.22);
    ctx.lineWidth = Math.max(1, minDim * 0.0018);

    // Perspective vertical lanes
    const lanes = 16;
    for (let i = -lanes; i <= lanes; i += 1) {
      const topX = w * 0.5 + i * (w * 0.025);
      const botX = w * 0.5 + i * (w * 0.115);
      ctx.beginPath();
      ctx.moveTo(topX, horizonY);
      ctx.lineTo(botX, h);
      ctx.stroke();
    }

    // Horizontal scrolling grid lines
    const hLines = 12;
    for (let i = 0; i < hLines; i += 1) {
      const t = (i / hLines + this.bgScroll / hLines) % 1;
      const y = horizonY + Math.pow(t, 2.2) * floorH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Bright horizon line
    ctx.strokeStyle = rgba(primaryColor, 0.65 + energy * 0.3);
    ctx.lineWidth = Math.max(2, minDim * 0.0026);
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();

    ctx.restore();
  }

  drawBgSpaceBattle(ctx, w, h, minDim, bass, energy, beatPulse, isBeat, dt) {
    const { primaryColor, secondaryColor } = this.settings;
    ctx.save();

    // Two agile arcade starfighters weaving near the bottom
    const ships = [
      {
        x: w * (0.28 + Math.sin(this.rotation * 1.4) * 0.14),
        y: h * (0.82 + Math.cos(this.rotation * 2.1) * 0.03),
        color: primaryColor
      },
      {
        x: w * (0.72 + Math.cos(this.rotation * 1.3) * 0.14),
        y: h * (0.82 + Math.sin(this.rotation * 2.0) * 0.03),
        color: secondaryColor
      }
    ];

    // Spawn lasers on beats or steady arcade fire
    if (isBeat || (Math.random() < dt * (2.5 + energy * 5) && this.bgLasers.length < 28)) {
      ships.forEach((ship) => {
        this.bgLasers.push({
          x: ship.x / w,
          y: (ship.y - minDim * 0.02) / h,
          vy: 0.72 + bass * 0.45,
          color: ship.color
        });
      });
    }

    // Draw & update descending target polygons
    for (let i = 0; i < this.bgEnemies.length; i += 1) {
      const en = this.bgEnemies[i];
      en.y += en.speed * dt * (0.8 + energy * 1.4);
      en.rot += dt * 1.1;
      if (en.y > 0.78) {
        en.y = -0.05;
        en.x = 0.08 + Math.random() * 0.84;
      }

      const ex = en.x * w;
      const ey = en.y * h;
      const er = minDim * en.size * (1 + beatPulse * 0.18);
      const col = en.hueMix > 0.5 ? secondaryColor : primaryColor;

      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(en.rot);
      ctx.strokeStyle = rgba(col, 0.48);
      ctx.fillStyle = rgba(col, 0.1);
      ctx.lineWidth = Math.max(1.5, minDim * 0.0022);
      ctx.beginPath();
      for (let s = 0; s <= en.sides; s += 1) {
        const a = (s / en.sides) * Math.PI * 2;
        const px = Math.cos(a) * er;
        const py = Math.sin(a) * er;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Update lasers & check hits against targets
    for (let i = this.bgLasers.length - 1; i >= 0; i -= 1) {
      const laser = this.bgLasers[i];
      laser.y -= laser.vy * dt;
      if (laser.y < -0.05) {
        this.bgLasers.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let j = 0; j < this.bgEnemies.length; j += 1) {
        const en = this.bgEnemies[j];
        const dx = (laser.x - en.x) * w;
        const dy = (laser.y - en.y) * h;
        const hitR = minDim * (en.size + 0.015);
        if (dx * dx + dy * dy < hitR * hitR) {
          hit = true;
          for (let sp = 0; sp < 7; sp += 1) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 0.08 + Math.random() * 0.22;
            this.bgSparks.push({
              x: en.x,
              y: en.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 0.45,
              color: laser.color
            });
          }
          en.y = -0.06;
          en.x = 0.08 + Math.random() * 0.84;
          break;
        }
      }
      if (hit) {
        this.bgLasers.splice(i, 1);
        continue;
      }

      const lx = laser.x * w;
      const ly = laser.y * h;
      ctx.strokeStyle = rgba(laser.color, 0.72);
      ctx.lineWidth = Math.max(2, minDim * 0.003);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx, ly + minDim * 0.032);
      ctx.stroke();
    }

    // Update pixel explosion sparks
    for (let i = this.bgSparks.length - 1; i >= 0; i -= 1) {
      const sp = this.bgSparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      if (sp.life <= 0) {
        this.bgSparks.splice(i, 1);
        continue;
      }
      ctx.fillStyle = rgba(sp.color, sp.life * 1.6);
      const sz = Math.max(2.5, minDim * 0.004);
      ctx.fillRect(sp.x * w - sz * 0.5, sp.y * h - sz * 0.5, sz, sz);
    }

    // Draw starfighters
    ships.forEach((ship) => {
      const r = minDim * (0.022 + beatPulse * 0.004);
      ctx.save();
      ctx.translate(ship.x, ship.y);
      ctx.fillStyle = rgba(ship.color, 0.45);
      ctx.strokeStyle = rgba('#ffffff', 0.75);
      ctx.lineWidth = Math.max(1.5, minDim * 0.002);
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.2);
      ctx.lineTo(r * 0.95, r * 0.9);
      ctx.lineTo(0, r * 0.45);
      ctx.lineTo(-r * 0.95, r * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    ctx.restore();
  }

  drawBgCyberCity(ctx, w, h, minDim, bass, energy, beatPulse, dt) {
    const { primaryColor, secondaryColor } = this.settings;
    ctx.save();
    const groundY = h * 0.88;

    for (let layer = 0; layer < 2; layer += 1) {
      const speed = layer === 0 ? 0.025 : 0.065;
      const shift = (this.rotation * speed * (1 + bass * 0.8)) % 1;
      const col = layer === 0 ? secondaryColor : primaryColor;
      const alpha = layer === 0 ? 0.22 : 0.36;

      for (let i = 0; i < this.bgBuildings.length; i += 1) {
        const b = this.bgBuildings[i];
        if (b.layer !== layer) continue;
        let bx = (b.x - shift + 1) % 1;
        const x = bx * w - b.w * w * 0.15;
        const bw = b.w * w;
        const bh = b.h * h * (1 + (layer === 1 ? beatPulse * 0.04 : 0));
        const by = groundY - bh;

        ctx.fillStyle = rgba(this.settings.bgColor, layer === 0 ? 0.55 : 0.78);
        ctx.fillRect(x, by, bw, bh);

        ctx.strokeStyle = rgba(col, alpha);
        ctx.lineWidth = Math.max(1, minDim * 0.0016);
        ctx.strokeRect(x, by, bw, bh);

        // Lit arcade windows
        const cols = 3;
        const rows = Math.max(2, Math.floor(bh / (minDim * 0.032)));
        const winW = bw / (cols * 2.2);
        const winH = minDim * 0.009;
        ctx.fillStyle = rgba(col, alpha * (0.85 + energy * 0.5));
        for (let r = 0; r < rows; r += 1) {
          for (let c = 0; c < cols; c += 1) {
            if (((b.seed + r * 7 + c * 13) % 5) === 0) continue;
            const wx = x + bw * 0.18 + c * (bw * 0.26);
            const wy = by + minDim * 0.018 + r * (minDim * 0.028);
            if (wy + winH < groundY - 4) {
              ctx.fillRect(wx, wy, winW, winH);
            }
          }
        }
      }
    }

    // Neon highway light streaks at bottom
    ctx.fillStyle = rgba(primaryColor, 0.35 + beatPulse * 0.35);
    ctx.fillRect(0, groundY, w, Math.max(2, minDim * 0.003));
    for (let k = 0; k < 6; k += 1) {
      const carX = ((this.rotation * (0.28 + k * 0.07) + k * 0.17) % 1.2 - 0.1) * w;
      const carY = groundY + (h - groundY) * (0.28 + (k % 3) * 0.24);
      const streakW = w * (0.045 + bass * 0.05);
      ctx.fillStyle = rgba(k % 2 === 0 ? primaryColor : secondaryColor, 0.65);
      ctx.fillRect(carX, carY, streakW, Math.max(2, minDim * 0.0035));
    }

    ctx.restore();
  }

  drawBgMatrixArcade(ctx, w, h, minDim, bass, energy, beatPulse, dt) {
    const { primaryColor, secondaryColor } = this.settings;
    ctx.save();
    const cell = Math.max(10, Math.round(minDim * 0.018));

    for (let i = 0; i < this.bgDrops.length; i += 1) {
      const d = this.bgDrops[i];
      d.y += d.speed * dt * (0.8 + bass * 1.8 + beatPulse * 1.2);
      if (d.y > 1.12) {
        d.y = -0.1;
      }

      const px = Math.floor(d.x * w);
      const py = Math.floor(d.y * h);
      const color = d.hueMix > 0.5 ? primaryColor : secondaryColor;

      // Falling arcade pixel trail
      for (let t = 0; t < 4; t += 1) {
        const alpha = (1 - t * 0.24) * (0.24 + energy * 0.35);
        ctx.fillStyle = t === 0 ? rgba('#ffffff', alpha * 1.15) : rgba(color, alpha);
        const offsetX = d.kind === 1 && t === 1 ? cell : 0;
        ctx.fillRect(px + offsetX, py - t * (cell + 2), cell - 2, cell - 2);
      }
    }

    ctx.restore();
  }

  /**
   * Maps linear FFT bins into perceptually spaced logarithmic spectrum bars.
   */
  extractLogBins(freq, count, sensitivity) {
    const out = this.smoothedBins;
    if (!freq) {
      for (let i = 0; i < count; i += 1) {
        out[i] *= 0.88;
      }
      return out;
    }

    const maxBin = Math.min(freq.length - 1, 680);
    const minBin = 1;

    for (let i = 0; i < count; i += 1) {
      const t0 = i / count;
      const t1 = (i + 1) / count;
      const start = Math.floor(minBin * Math.pow(maxBin / minBin, t0));
      const end = Math.max(start + 1, Math.floor(minBin * Math.pow(maxBin / minBin, t1)));

      let peak = 0;
      let sum = 0;
      const span = Math.max(1, end - start);
      for (let b = start; b < end && b < freq.length; b += 1) {
        const v = freq[b] / 255;
        if (v > peak) peak = v;
        sum += v;
      }
      const val = Math.min(1, ((sum / span) * 0.55 + peak * 0.45) * sensitivity);
      out[i] = out[i] * 0.45 + val * 0.55;
    }

    return out;
  }

  render(metrics, playbackInfo, nowMs = performance.now()) {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameTime) / 1000));
    this.lastFrameTime = nowMs;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const minDim = Math.min(w, h);
    const { primaryColor, secondaryColor, bgColor, glowIntensity, preset, barCount, sensitivity } = this.settings;

    const bass = metrics ? metrics.bass : 0;
    const energy = metrics ? metrics.energy : 0;
    const beatPulse = metrics ? metrics.beatPulse : 0;
    const isBeat = metrics ? metrics.isBeat : false;

    if (isBeat && (preset === 'radial-halo' || preset === 'starfield' || preset === 'mirrored-eq')) {
      this.shockwaves.push({ radius: 0.14, alpha: 0.65 });
    }

    this.rotation += dt * (0.18 + energy * 0.65);

    // 1. Background fill + optional background artwork + beat aura
    ctx.save();
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);

    if (this.bgImage) {
      const cachedBg = this.ensureBlurredBgCache(w, h);
      if (cachedBg) {
        const zoom = 1 + beatPulse * 0.028;
        ctx.drawImage(
          cachedBg,
          (w - w * zoom) / 2,
          (h - h * zoom) / 2,
          w * zoom,
          h * zoom
        );
      }
      ctx.fillStyle = rgba(bgColor, 0.36);
      ctx.fillRect(0, 0, w, h);
    }

    // Ambient radial gradient wash reacting to bass
    const aura = ctx.createRadialGradient(w * 0.5, h * 0.48, minDim * 0.02, w * 0.5, h * 0.48, minDim * (0.62 + beatPulse * 0.15));
    aura.addColorStop(0, rgba(primaryColor, 0.16 + beatPulse * 0.18));
    aura.addColorStop(0.48, rgba(secondaryColor, 0.09 + energy * 0.1));
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // 1b. Game-type animated background scene
    if (this.settings.bgAnimation && this.settings.bgAnimation !== 'none') {
      this.drawBackgroundGameAnimation(ctx, w, h, minDim, bass, energy, beatPulse, isBeat, dt);
    }

    const bins = this.extractLogBins(metrics ? metrics.freq : null, barCount, sensitivity);

    const cycleList = [
      'radial-halo',
      'mirrored-eq',
      'electric-lightning',
      'flame-reactor',
      'cyber-tunnel',
      'dna-helix',
      'kaleidoscope',
      'neon-bars',
      'oscilloscope',
      'starfield'
    ];
    const activePreset = this.settings.autoCyclePresets && playbackInfo
      ? cycleList[Math.floor(Math.max(0, playbackInfo.currentTime || 0) / 8) % cycleList.length]
      : preset;

    // Beat FX: Kick-drum camera zoom punch around center
    ctx.save();
    if (this.settings.beatZoom && beatPulse > 0.005) {
      const camScale = 1 + beatPulse * 0.042;
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(camScale, camScale);
      ctx.translate(-w * 0.5, -h * 0.5);
    }

    if (activePreset === 'radial-halo') {
      this.drawRadialHalo(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glowIntensity);
    } else if (activePreset === 'neon-bars') {
      this.drawNeonBars(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glowIntensity);
    } else if (activePreset === 'oscilloscope') {
      this.drawOscilloscope(ctx, w, h, minDim, metrics ? metrics.time : null, bins, barCount, bass, energy, beatPulse, glowIntensity);
    } else if (activePreset === 'starfield') {
      this.drawStarfield(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glowIntensity);
    } else if (activePreset === 'mirrored-eq') {
      this.drawMirroredEq(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glowIntensity);
    } else if (activePreset === 'electric-lightning') {
      this.drawElectricLightning(ctx, w, h, minDim, metrics ? metrics.time : null, bins, barCount, bass, energy, beatPulse, dt, glowIntensity);
    } else if (activePreset === 'flame-reactor') {
      this.drawFlameReactor(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glowIntensity);
    } else if (activePreset === 'cyber-tunnel') {
      this.drawCyberTunnel(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glowIntensity);
    } else if (activePreset === 'dna-helix') {
      this.drawDnaHelix(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, glowIntensity);
    } else if (activePreset === 'kaleidoscope') {
      this.drawKaleidoscope(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, glowIntensity);
    }
    ctx.restore();

    // Beat FX: Strobe beat flash
    if (this.settings.beatFlash && beatPulse > 0.12) {
      ctx.fillStyle = rgba(primaryColor, Math.min(0.2, beatPulse * 0.16));
      ctx.fillRect(0, 0, w, h);
    }

    // Beat FX: Retro CRT scanlines
    if (this.settings.crtScanlines) {
      this.drawScanlines(ctx, w, h);
    }

    // Subtle vignette for cinema contrast
    const vignette = ctx.createRadialGradient(w / 2, h / 2, minDim * 0.32, w / 2, h / 2, Math.max(w, h) * 0.78);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.56)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);

    // 2. Title / Artist / Progress overlay
    if (this.settings.showOverlay) {
      this.drawOverlay(ctx, w, h, minDim, playbackInfo, beatPulse);
    }

    // 2b. Subscribe Badge
    if (this.settings.showSubscribe) {
      this.drawSubscribeBadge(ctx, w, h, minDim, beatPulse);
    }

    // 3. Synchronized Captions / Lyrics
    if (this.settings.showCaptions && this.captions.length > 0 && playbackInfo) {
      this.drawCaptions(
        ctx,
        w,
        h,
        minDim,
        playbackInfo.currentTime || 0,
        beatPulse,
        Boolean(playbackInfo.isExporting)
      );
    } else {
      this.lastCaptionBounds = null;
    }

    ctx.restore();
  }

  drawRadialHalo(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glow) {
    const { primaryColor, secondaryColor, bgColor, particleDensity } = this.settings;
    const cx = w * 0.5;
    const cy = h * (this.settings.showOverlay ? 0.45 : 0.5);
    const baseRadius = minDim * (0.165 + beatPulse * 0.025);

    // Orbiting reactive particles
    const activeParticles = Math.floor(this.particles.length * particleDensity);
    for (let i = 0; i < activeParticles; i += 1) {
      const p = this.particles[i];
      p.angle += p.speed * dt * (0.6 + bass * 2.2);
      const r = minDim * p.radiusFactor * (1 + beatPulse * 0.14);
      const px = cx + Math.cos(p.angle) * r;
      const py = cy + Math.sin(p.angle) * r;
      ctx.fillStyle = rgba(p.hueMix > 0.5 ? primaryColor : secondaryColor, p.alpha * (0.4 + energy * 0.6));
      ctx.beginPath();
      ctx.arc(px, py, p.size * (minDim / 1080) * (1 + beatPulse * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }

    // Expanding beat shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
      const wave = this.shockwaves[i];
      wave.radius += dt * 0.38;
      wave.alpha -= dt * 0.72;
      if (wave.alpha <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = rgba(primaryColor, wave.alpha * 0.45);
      ctx.lineWidth = Math.max(1.5, minDim * 0.0028);
      ctx.beginPath();
      ctx.arc(cx, cy, minDim * wave.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer frequency bars
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.rotation * 0.35);

    const maxBarLen = minDim * 0.22;
    const barWidth = Math.max(2, (Math.PI * 2 * baseRadius) / (barCount * 1.65));

    const radialGradA = ctx.createRadialGradient(0, 0, baseRadius, 0, 0, baseRadius + maxBarLen);
    radialGradA.addColorStop(0, rgba(primaryColor, 0.92));
    radialGradA.addColorStop(1, rgba(secondaryColor, 0.96));

    const radialGradB = ctx.createRadialGradient(0, 0, baseRadius, 0, 0, baseRadius + maxBarLen);
    radialGradB.addColorStop(0, rgba(secondaryColor, 0.92));
    radialGradB.addColorStop(1, rgba(primaryColor, 0.96));

    // Fast soft glow pass (avoids expensive per-bar shadowBlur)
    if (glow > 0.05) {
      ctx.save();
      ctx.strokeStyle = rgba(primaryColor, 0.16 * Math.min(1.2, glow));
      ctx.lineWidth = barWidth * 2.15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < barCount; i += 1) {
        const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2;
        const barLen = Math.max(minDim * 0.008, bins[i] * maxBarLen);
        const r1 = baseRadius + minDim * 0.012;
        const r2 = r1 + barLen;
        ctx.moveTo(Math.cos(angle) * r1, Math.sin(angle) * r1);
        ctx.lineTo(Math.cos(angle) * r2, Math.sin(angle) * r2);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.lineWidth = barWidth;
    ctx.lineCap = 'round';
    for (let parity = 0; parity < 2; parity += 1) {
      ctx.strokeStyle = parity === 0 ? radialGradA : radialGradB;
      ctx.beginPath();
      for (let i = parity; i < barCount; i += 2) {
        const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2;
        const barLen = Math.max(minDim * 0.008, bins[i] * maxBarLen);
        const r1 = baseRadius + minDim * 0.012;
        const r2 = r1 + barLen;
        ctx.moveTo(Math.cos(angle) * r1, Math.sin(angle) * r1);
        ctx.lineTo(Math.cos(angle) * r2, Math.sin(angle) * r2);
      }
      ctx.stroke();
    }

    // Inner mirrored harmonic contour
    ctx.beginPath();
    for (let i = 0; i <= barCount; i += 1) {
      const idx = i % barCount;
      const angle = (idx / barCount) * Math.PI * 2;
      const r = baseRadius * (0.72 + bins[idx] * 0.22);
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = rgba(secondaryColor, 0.65);
    ctx.lineWidth = Math.max(1.5, minDim * 0.0025);
    ctx.stroke();
    ctx.restore();

    // Center disc (Cover art or geometric vinyl hub)
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius * 0.96, 0, Math.PI * 2);
    ctx.clip();

    if (this.coverImage) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.rotation * 0.25);
      const size = baseRadius * 2;
      const imgAspect = this.coverImage.width / Math.max(1, this.coverImage.height);
      const dw = imgAspect >= 1 ? size * imgAspect : size;
      const dh = imgAspect >= 1 ? size : size / imgAspect;
      ctx.drawImage(this.coverImage, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    } else {
      const hubGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseRadius);
      hubGrad.addColorStop(0, rgba(primaryColor, 0.35 + beatPulse * 0.25));
      hubGrad.addColorStop(0.55, rgba(secondaryColor, 0.18));
      hubGrad.addColorStop(1, rgba(bgColor, 0.95));
      ctx.fillStyle = hubGrad;
      ctx.fillRect(cx - baseRadius, cy - baseRadius, baseRadius * 2, baseRadius * 2);

      // Subtle concentric rings
      ctx.strokeStyle = rgba('#ffffff', 0.14);
      ctx.lineWidth = Math.max(1, minDim * 0.0018);
      for (let r = 0.28; r <= 0.78; r += 0.25) {
        ctx.beginPath();
        ctx.arc(cx, cy, baseRadius * r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Crisp luminous rim around center disc
    ctx.save();
    ctx.strokeStyle = rgba('#ffffff', 0.38 + beatPulse * 0.4);
    ctx.lineWidth = Math.max(2, minDim * 0.003);
    if (glow > 0.05) {
      ctx.shadowBlur = 16 * glow;
      ctx.shadowColor = primaryColor;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius * 0.97, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawNeonBars(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glow) {
    const { primaryColor, secondaryColor } = this.settings;
    const sideMargin = w * 0.08;
    const usableW = w - sideMargin * 2;
    const baselineY = h * (this.settings.showOverlay ? 0.62 : 0.66);
    const maxH = h * 0.42;

    // Subtle perspective floor grid
    ctx.save();
    ctx.strokeStyle = rgba(primaryColor, 0.09 + beatPulse * 0.08);
    ctx.lineWidth = 1;
    const gridLines = 7;
    for (let i = 0; i <= gridLines; i += 1) {
      const t = i / gridLines;
      const y = baselineY + Math.pow(t, 1.55) * (h - baselineY);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();

    const step = usableW / barCount;
    const barW = Math.max(3, step * 0.66);
    const barRadius = Math.min(barW * 0.45, 8);
    const reflRadius = Math.min(barW * 0.4, 6);

    const barGrad = ctx.createLinearGradient(0, baselineY, 0, baselineY - maxH);
    barGrad.addColorStop(0, primaryColor);
    barGrad.addColorStop(1, secondaryColor);

    const reflGrad = ctx.createLinearGradient(0, baselineY, 0, baselineY + maxH * 0.36);
    reflGrad.addColorStop(0, rgba(primaryColor, 0.26));
    reflGrad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.save();

    for (let i = 0; i < barCount; i += 1) {
      const val = bins[i];
      const barH = Math.max(4, val * maxH);
      const x = sideMargin + i * step + (step - barW) * 0.5;
      const y = baselineY - barH;

      if (val > this.peakCaps[i]) {
        this.peakCaps[i] = val;
      } else {
        this.peakCaps[i] = Math.max(val, this.peakCaps[i] - dt * 0.45);
      }

      if (glow > 0.05) {
        ctx.fillStyle = rgba(primaryColor, 0.14 * Math.min(1.2, glow));
        this.roundRect(ctx, x - barW * 0.2, y - 3, barW * 1.4, barH + 6, barRadius + 2);
        ctx.fill();
      }

      ctx.fillStyle = barGrad;
      this.roundRect(ctx, x, y, barW, barH, barRadius);
      ctx.fill();

      ctx.fillStyle = reflGrad;
      this.roundRect(ctx, x, baselineY + 4, barW, barH * 0.36, reflRadius);
      ctx.fill();

      const capY = baselineY - this.peakCaps[i] * maxH - Math.max(5, minDim * 0.008);
      ctx.fillStyle = rgba('#ffffff', 0.85);
      ctx.fillRect(x, capY, barW, Math.max(2, minDim * 0.003));
    }

    // Horizon laser line
    ctx.fillStyle = rgba('#ffffff', 0.25 + energy * 0.35);
    ctx.fillRect(sideMargin * 0.6, baselineY, w - sideMargin * 1.2, Math.max(1.5, minDim * 0.002));
    ctx.restore();
  }

  drawOscilloscope(ctx, w, h, minDim, timeData, bins, barCount, bass, energy, beatPulse, glow) {
    const { primaryColor, secondaryColor } = this.settings;
    const cy = h * (this.settings.showOverlay ? 0.46 : 0.5);

    // Subtle background frequency halo bars
    ctx.save();
    const step = w / barCount;
    for (let i = 0; i < barCount; i += 1) {
      const bh = bins[i] * h * 0.36;
      ctx.fillStyle = rgba(i % 2 === 0 ? primaryColor : secondaryColor, 0.09);
      ctx.fillRect(i * step + step * 0.2, cy - bh * 0.5, step * 0.6, bh);
    }
    ctx.restore();

    const drawRibbon = (offsetScale, ampScale, color, width, alpha, blur) => {
      ctx.save();
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (glow > 0.05 && blur > 0) {
        ctx.shadowBlur = blur * glow;
        ctx.shadowColor = color;
      }

      ctx.beginPath();
      const samples = timeData ? 256 : 128;
      const stride = timeData ? Math.floor(timeData.length / samples) : 1;

      for (let i = 0; i < samples; i += 1) {
        const t = i / (samples - 1);
        const x = t * w;
        const windowEnv = Math.sin(t * Math.PI); // taper smoothly at screen edges
        let v = 0;
        if (timeData) {
          v = (timeData[i * stride] - 128) / 128;
        } else {
          v = Math.sin(t * 14 + this.rotation * 3) * 0.06;
        }
        const y = cy + v * h * ampScale * windowEnv * (0.75 + this.settings.sensitivity * 0.45) + offsetScale * Math.sin(t * 8 + this.rotation * 2);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };

    drawRibbon(minDim * 0.015 * (0.4 + bass), 0.32, secondaryColor, Math.max(3, minDim * 0.0055), 0.55, 22);
    drawRibbon(-minDim * 0.012 * (0.4 + bass), 0.36, primaryColor, Math.max(3.5, minDim * 0.0065), 0.85, 24);
    drawRibbon(0, 0.34, '#ffffff', Math.max(1.5, minDim * 0.0024), 0.9, 10);
  }

  drawStarfield(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glow) {
    const { primaryColor, secondaryColor, particleDensity } = this.settings;
    const cx = w * 0.5;
    const cy = h * (this.settings.showOverlay ? 0.46 : 0.5);
    const speed = dt * (0.18 + bass * 1.45 + beatPulse * 0.9);
    const activeStars = Math.floor(this.stars.length * (0.35 + particleDensity * 0.65));

    ctx.save();
    for (let i = 0; i < activeStars; i += 1) {
      const s = this.stars[i];
      s.pz = s.z;
      s.z -= speed;
      if (s.z <= 0.02) {
        s.x = Math.random() * 2 - 1;
        s.y = Math.random() * 2 - 1;
        s.z = 1;
        s.pz = 1;
      }

      const sx = cx + (s.x / s.z) * w * 0.48;
      const sy = cy + (s.y / s.z) * h * 0.48;
      const px = cx + (s.x / s.pz) * w * 0.48;
      const py = cy + (s.y / s.pz) * h * 0.48;

      if (sx < -50 || sx > w + 50 || sy < -50 || sy > h + 50) continue;

      const depth = 1 - s.z;
      const color = s.hueMix > 0.5 ? primaryColor : secondaryColor;
      ctx.strokeStyle = rgba(color, Math.min(1, depth * 1.1));
      ctx.lineWidth = Math.max(1, depth * (minDim / 260) * (1 + beatPulse));
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }
    ctx.restore();

    // Central pulsing frequency ring
    const ringRadius = minDim * (0.15 + beatPulse * 0.035);
    ctx.save();
    if (glow > 0.05) {
      ctx.shadowBlur = 22 * glow;
      ctx.shadowColor = primaryColor;
    }

    ctx.beginPath();
    for (let i = 0; i <= barCount; i += 1) {
      const idx = i % barCount;
      const angle = (idx / barCount) * Math.PI * 2 + this.rotation * 0.3;
      const r = ringRadius + bins[idx] * minDim * 0.14;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(cx - ringRadius, cy - ringRadius, cx + ringRadius, cy + ringRadius);
    grad.addColorStop(0, primaryColor);
    grad.addColorStop(1, secondaryColor);
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(2.5, minDim * 0.0045);
    ctx.stroke();

    ctx.fillStyle = rgba(primaryColor, 0.07 + energy * 0.1);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Preset 5: Stage Mirrored EQ — symmetrical concert LED wall radiating from center.
   */
  drawMirroredEq(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glow) {
    const { primaryColor, secondaryColor } = this.settings;
    const cx = w * 0.5;
    const cy = h * (this.settings.showOverlay ? 0.45 : 0.5);
    const halfCount = Math.max(12, Math.floor(barCount / 2));
    const maxW = w * 0.44;
    const step = maxW / halfCount;
    const barW = Math.max(3, step * 0.66);
    const maxBarH = h * 0.34;
    const barRadius = Math.min(barW * 0.45, 7);

    // Beat shockwave rings behind EQ
    for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
      const wave = this.shockwaves[i];
      wave.radius += dt * 0.48;
      wave.alpha -= dt * 0.85;
      if (wave.alpha <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = rgba(secondaryColor, wave.alpha * 0.35);
      ctx.lineWidth = Math.max(2, minDim * 0.003);
      ctx.beginPath();
      ctx.arc(cx, cy, minDim * wave.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    const gradUp = ctx.createLinearGradient(0, cy, 0, cy - maxBarH);
    gradUp.addColorStop(0, primaryColor);
    gradUp.addColorStop(1, secondaryColor);

    const gradDown = ctx.createLinearGradient(0, cy, 0, cy + maxBarH);
    gradDown.addColorStop(0, primaryColor);
    gradDown.addColorStop(1, secondaryColor);

    ctx.save();
    for (let i = 0; i < halfCount; i += 1) {
      const val = bins[i];
      const bh = Math.max(minDim * 0.006, val * maxBarH);
      const offset = i * step + step * 0.18;

      if (val > this.peakCaps[i]) {
        this.peakCaps[i] = val;
      } else {
        this.peakCaps[i] = Math.max(val, this.peakCaps[i] - dt * 0.55);
      }
      const capDist = this.peakCaps[i] * maxBarH + minDim * 0.012;

      const xRight = cx + offset;
      const xLeft = cx - offset - barW;

      if (glow > 0.05) {
        ctx.fillStyle = rgba(primaryColor, 0.15 * Math.min(1.2, glow));
        this.roundRect(ctx, xRight - 2, cy - bh - 3, barW + 4, bh * 2 + 6, barRadius + 2);
        ctx.fill();
        this.roundRect(ctx, xLeft - 2, cy - bh - 3, barW + 4, bh * 2 + 6, barRadius + 2);
        ctx.fill();
      }

      // Upper bars (right & left)
      ctx.fillStyle = gradUp;
      this.roundRect(ctx, xRight, cy - bh, barW, bh, barRadius);
      ctx.fill();
      this.roundRect(ctx, xLeft, cy - bh, barW, bh, barRadius);
      ctx.fill();

      // Lower bars (right & left)
      ctx.fillStyle = gradDown;
      this.roundRect(ctx, xRight, cy, barW, bh, barRadius);
      ctx.fill();
      this.roundRect(ctx, xLeft, cy, barW, bh, barRadius);
      ctx.fill();

      // Symmetric peak dots
      ctx.fillStyle = rgba('#ffffff', 0.9);
      const dotH = Math.max(2, minDim * 0.003);
      ctx.fillRect(xRight, cy - capDist, barW, dotH);
      ctx.fillRect(xLeft, cy - capDist, barW, dotH);
      ctx.fillRect(xRight, cy + capDist - dotH, barW, dotH);
      ctx.fillRect(xLeft, cy + capDist - dotH, barW, dotH);
    }

    // Center laser beam
    ctx.fillStyle = rgba('#ffffff', 0.45 + beatPulse * 0.55);
    ctx.fillRect(w * 0.04, cy - 1.5, w * 0.92, 3);

    // Optional center cover disc
    if (this.coverImage) {
      const hubR = minDim * (0.095 + beatPulse * 0.018);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
      ctx.clip();
      const size = hubR * 2;
      const imgAspect = this.coverImage.width / Math.max(1, this.coverImage.height);
      const dw = imgAspect >= 1 ? size * imgAspect : size;
      const dh = imgAspect >= 1 ? size : size / imgAspect;
      ctx.drawImage(this.coverImage, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();

      ctx.strokeStyle = rgba('#ffffff', 0.75);
      ctx.lineWidth = Math.max(2, minDim * 0.003);
      ctx.beginPath();
      ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Preset 6: Electric Lightning — rock-stage plasma arcs + guitar/snare sparks.
   */
  drawElectricLightning(ctx, w, h, minDim, timeData, bins, barCount, bass, energy, beatPulse, dt, glow) {
    const { primaryColor, secondaryColor, particleDensity } = this.settings;
    const cy = h * (this.settings.showOverlay ? 0.45 : 0.5);

    // Subtle rock-stage floodlight cones from top corners on beats
    ctx.save();
    const beamAlpha = 0.06 + beatPulse * 0.14 + bass * 0.08;
    const drawBeam = (sx, ex1, ex2, color) => {
      const g = ctx.createLinearGradient(sx, 0, (ex1 + ex2) * 0.5, h);
      g.addColorStop(0, rgba(color, beamAlpha * 1.4));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(ex1, h);
      ctx.lineTo(ex2, h);
      ctx.closePath();
      ctx.fill();
    };
    const sweep = Math.sin(this.rotation * 1.1) * w * 0.14;
    drawBeam(w * 0.12, w * 0.25 + sweep, w * 0.52 + sweep, primaryColor);
    drawBeam(w * 0.88, w * 0.48 - sweep, w * 0.75 - sweep, secondaryColor);
    ctx.restore();

    // Background low-profile spectrum horizon
    ctx.save();
    const step = w / barCount;
    for (let i = 0; i < barCount; i += 1) {
      const bh = bins[i] * h * 0.22;
      ctx.fillStyle = rgba(i % 2 === 0 ? primaryColor : secondaryColor, 0.14);
      ctx.fillRect(i * step + step * 0.15, h - bh, step * 0.7, bh);
    }
    ctx.restore();

    // Jagged electric plasma arcs across the stage
    const boltCount = 3;
    const segments = 46;
    for (let b = 0; b < boltCount; b += 1) {
      const boltColor = b === 0 ? primaryColor : b === 1 ? secondaryColor : '#ffffff';
      const amp = minDim * (0.11 + bass * 0.18 + beatPulse * 0.09) * (b === 2 ? 0.65 : 1);
      const phase = this.rotation * (3.2 + b * 1.7);
      const pts = [];

      for (let i = 0; i <= segments; i += 1) {
        const t = i / segments;
        const x = t * w;
        const env = Math.sin(t * Math.PI);
        const binVal = bins[Math.min(barCount - 1, Math.floor(t * barCount))];
        let waveSample = 0;
        if (timeData) {
          const idx = Math.min(timeData.length - 1, Math.floor(t * (timeData.length - 1)));
          waveSample = (timeData[idx] - 128) / 128;
        }
        const jag = Math.sin(i * 19.3 + phase * 5.2 + b * 7) * (0.35 + binVal * 0.95 + beatPulse * 0.6);
        const y = cy + (waveSample * 0.65 + jag * 0.55) * amp * env + (b - 1) * minDim * 0.028;
        pts.push([x, y]);
      }

      // Outer plasma glow pass (fast wide stroke)
      if (glow > 0.05 && b < 2) {
        ctx.save();
        ctx.strokeStyle = rgba(boltColor, 0.22 * Math.min(1.2, glow));
        ctx.lineWidth = Math.max(8, minDim * 0.015);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();
        ctx.restore();
      }

      // Crisp lightning core
      ctx.save();
      ctx.strokeStyle = b === 2 ? rgba('#ffffff', 0.92) : boltColor;
      ctx.lineWidth = b === 2 ? Math.max(1.5, minDim * 0.0024) : Math.max(3, minDim * 0.0048);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      ctx.restore();
    }

    // High-velocity upward sparks on beats
    const activeEmbers = Math.floor(this.embers.length * particleDensity);
    ctx.save();
    for (let i = 0; i < activeEmbers; i += 1) {
      const e = this.embers[i];
      e.y -= e.vy * dt * (0.9 + energy * 2.5 + beatPulse * 2.2);
      e.x += e.vx * dt;
      if (e.y < -0.05) {
        e.y = 1.04;
        e.x = Math.random();
      }
      if (e.x < 0) e.x = 1;
      if (e.x > 1) e.x = 0;

      const px = e.x * w;
      const py = e.y * h;
      const streak = minDim * (0.012 + beatPulse * 0.032);
      ctx.strokeStyle = rgba(e.hueMix > 0.5 ? primaryColor : secondaryColor, e.alpha * (0.5 + energy * 0.5));
      ctx.lineWidth = Math.max(1.5, e.size * (minDim / 1080));
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py + streak);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Preset 7: Inferno Reactor — roaring layered flame spectrum waves + rising embers.
   */
  drawFlameReactor(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glow) {
    const { primaryColor, secondaryColor, particleDensity } = this.settings;
    const baseLine = h;

    // 3 blazing layered wave sheets from back to front
    const layers = [
      { scale: 0.52, color: primaryColor, alpha: 0.42, phase: 0.4 },
      { scale: 0.39, color: secondaryColor, alpha: 0.65, phase: 1.8 },
      { scale: 0.24, color: '#fff7ed', alpha: 0.72, phase: 3.1 }
    ];

    layers.forEach((layer) => {
      ctx.save();
      const grad = ctx.createLinearGradient(0, h * (1 - layer.scale - 0.15), 0, baseLine);
      grad.addColorStop(0, rgba(layer.color, layer.alpha));
      grad.addColorStop(1, rgba(primaryColor, layer.alpha * 0.35));

      ctx.beginPath();
      ctx.moveTo(0, baseLine);
      const ptsCount = Math.min(64, barCount);
      for (let i = 0; i <= ptsCount; i += 1) {
        const t = i / ptsCount;
        // Symmetrical bass emphasis in center, highs at edges
        const symIdx = Math.floor(Math.abs(t - 0.5) * 2 * (barCount - 1));
        const val = bins[symIdx];
        const flicker = Math.sin(t * 14 + this.rotation * 4 + layer.phase) * 0.04;
        const y = baseLine - (0.08 + val * layer.scale + beatPulse * 0.09 + flicker) * h;
        const x = t * w;
        if (i === 0) {
          ctx.lineTo(x, y);
        } else {
          const prevT = (i - 1) / ptsCount;
          const midX = (prevT + t) * 0.5 * w;
          ctx.quadraticCurveTo(midX, y, x, y);
        }
      }
      ctx.lineTo(w, baseLine);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      if (glow > 0.05) {
        ctx.strokeStyle = rgba(layer.color, 0.85);
        ctx.lineWidth = Math.max(2, minDim * 0.003);
        ctx.stroke();
      }
      ctx.restore();
    });

    // Pulsing solar core emblem at center
    const cx = w * 0.5;
    const cy = h * (this.settings.showOverlay ? 0.36 : 0.4);
    const coreR = minDim * (0.12 + bass * 0.045 + beatPulse * 0.03);
    const coreGrad = ctx.createRadialGradient(cx, cy, coreR * 0.1, cx, cy, coreR * 2.1);
    coreGrad.addColorStop(0, rgba('#ffffff', 0.85));
    coreGrad.addColorStop(0.35, rgba(primaryColor, 0.55 + beatPulse * 0.25));
    coreGrad.addColorStop(0.7, rgba(secondaryColor, 0.18));
    coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Rising hot embers
    const activeEmbers = Math.floor(this.embers.length * particleDensity);
    ctx.save();
    for (let i = 0; i < activeEmbers; i += 1) {
      const e = this.embers[i];
      e.y -= e.vy * dt * (0.7 + energy * 1.9 + beatPulse * 1.6);
      e.x += Math.sin(this.rotation * 3 + i) * 0.04 * dt;
      if (e.y < -0.05) {
        e.y = 1.02;
        e.x = Math.random();
      }
      ctx.fillStyle = rgba(e.hueMix > 0.4 ? primaryColor : secondaryColor, e.alpha);
      ctx.beginPath();
      ctx.arc(e.x * w, e.y * h, e.size * (minDim / 1080) * (1 + beatPulse * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Preset 8: Bass Tunnel — 3D neon polygon tunnel rushing at beat-driven velocity.
   */
  drawCyberTunnel(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, dt, glow) {
    const { primaryColor, secondaryColor } = this.settings;
    const cx = w * 0.5;
    const cy = h * (this.settings.showOverlay ? 0.46 : 0.5);
    const speed = dt * (0.28 + bass * 0.85 + beatPulse * 0.65);

    ctx.save();
    // Radiating tunnel grid spokes
    const sides = 8;
    ctx.strokeStyle = rgba(primaryColor, 0.12 + energy * 0.12);
    ctx.lineWidth = Math.max(1, minDim * 0.0018);
    for (let s = 0; s < sides; s += 1) {
      const angle = (s / sides) * Math.PI * 2 + this.rotation * 0.25;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * minDim * 0.04, cy + Math.sin(angle) * minDim * 0.04);
      ctx.lineTo(cx + Math.cos(angle) * Math.max(w, h), cy + Math.sin(angle) * Math.max(w, h));
      ctx.stroke();
    }

    // Concentric rushing neon polygons warped by frequency bins
    const sorted = [...this.tunnelRings].sort((a, b) => a.z - b.z);
    for (let rIdx = 0; rIdx < sorted.length; rIdx += 1) {
      const ring = sorted[rIdx];
      ring.z += speed;
      ring.rot += dt * 0.22 * (rIdx % 2 === 0 ? 1 : -1);
      if (ring.z >= 1) {
        ring.z -= 1;
      }

      const depth = Math.pow(ring.z, 1.85);
      const radius = minDim * (0.04 + depth * 0.78) * (1 + beatPulse * 0.06);
      const color = rIdx % 2 === 0 ? primaryColor : secondaryColor;
      const alpha = Math.min(1, depth * 1.25) * (1 - Math.max(0, (ring.z - 0.88) * 7));
      if (alpha <= 0.02) continue;

      ctx.beginPath();
      for (let s = 0; s <= sides; s += 1) {
        const idx = s % sides;
        const bin = bins[Math.floor((idx / sides) * Math.min(32, barCount))];
        const angle = (idx / sides) * Math.PI * 2 + ring.rot + this.rotation * 0.25;
        const rMod = radius * (1 + bin * 0.22);
        const vx = cx + Math.cos(angle) * rMod;
        const vy = cy + Math.sin(angle) * rMod;
        if (s === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();

      if (glow > 0.05) {
        ctx.strokeStyle = rgba(color, alpha * 0.22 * Math.min(1.2, glow));
        ctx.lineWidth = Math.max(4, minDim * 0.012 * depth);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(color, alpha * 0.92);
      ctx.lineWidth = Math.max(1.5, minDim * 0.004 * depth + beatPulse * 1.5);
      ctx.stroke();
    }

    // Center pulsing energy diamond/orb
    const orbR = minDim * (0.055 + bass * 0.04 + beatPulse * 0.025);
    const orbGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, orbR * 2);
    orbGrad.addColorStop(0, '#ffffff');
    orbGrad.addColorStop(0.35, rgba(primaryColor, 0.85));
    orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, orbR * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Preset 9: Cosmic DNA Helix — twin 3D spiraling strands connected by frequency rungs.
   */
  drawDnaHelix(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, glow) {
    const { primaryColor, secondaryColor } = this.settings;
    const cy = h * (this.settings.showOverlay ? 0.46 : 0.5);
    const marginX = w * 0.08;
    const spanX = w - marginX * 2;
    const nodes = Math.min(44, Math.max(24, Math.floor(barCount * 0.6)));
    const ampY = minDim * (0.16 + bass * 0.1 + beatPulse * 0.04);

    const strandA = [];
    const strandB = [];

    for (let i = 0; i < nodes; i += 1) {
      const t = i / (nodes - 1);
      const bin = bins[Math.min(barCount - 1, Math.floor(t * barCount))];
      const x = marginX + t * spanX;
      const phase = t * Math.PI * 4.5 - this.rotation * 2.1;
      const localAmp = ampY * (0.7 + bin * 0.65);

      const yA = cy + Math.sin(phase) * localAmp;
      const yB = cy + Math.sin(phase + Math.PI) * localAmp;
      const zA = Math.cos(phase);
      const zB = Math.cos(phase + Math.PI);

      strandA.push({ x, y: yA, z: zA, bin });
      strandB.push({ x, y: yB, z: zB, bin });
    }

    ctx.save();
    // Base-pair frequency rungs
    for (let i = 0; i < nodes; i += 1) {
      const a = strandA[i];
      const b = strandB[i];
      const rungGrad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      rungGrad.addColorStop(0, rgba(primaryColor, 0.35 + a.bin * 0.55));
      rungGrad.addColorStop(1, rgba(secondaryColor, 0.35 + b.bin * 0.55));
      ctx.strokeStyle = rungGrad;
      ctx.lineWidth = Math.max(1.5, minDim * 0.0024 * (0.8 + a.bin));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    const drawRibbon = (pts, color) => {
      if (glow > 0.05) {
        ctx.strokeStyle = rgba(color, 0.2 * Math.min(1.2, glow));
        ctx.lineWidth = Math.max(8, minDim * 0.015);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      }

      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(3, minDim * 0.005);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      for (let i = 0; i < pts.length; i += 1) {
        const p = pts[i];
        const depthScale = 0.65 + (p.z + 1) * 0.35;
        const r = Math.max(3, minDim * 0.0058 * depthScale * (1 + p.bin * 0.6));
        ctx.fillStyle = p.z > 0.2 ? '#ffffff' : color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    drawRibbon(strandA, primaryColor);
    drawRibbon(strandB, secondaryColor);
    ctx.restore();
  }

  /**
   * Preset 10: Mandala Kaleidoscope — 10-fold mirrored geometric petals & harmonic rings.
   */
  drawKaleidoscope(ctx, w, h, minDim, bins, barCount, bass, energy, beatPulse, glow) {
    const { primaryColor, secondaryColor } = this.settings;
    const cx = w * 0.5;
    const cy = h * (this.settings.showOverlay ? 0.45 : 0.5);
    const symmetry = 10;
    const maxR = minDim * (0.37 + beatPulse * 0.045);

    ctx.save();
    ctx.translate(cx, cy);

    // Outer & inner rotating mandala layers
    for (let layer = 0; layer < 3; layer += 1) {
      const dir = layer % 2 === 0 ? 1 : -1;
      const layerScale = 1 - layer * 0.24;
      const layerColor = layer === 0 ? primaryColor : layer === 1 ? secondaryColor : '#ffffff';

      ctx.save();
      ctx.rotate(this.rotation * 0.32 * dir + layer * 0.4);

      for (let s = 0; s < symmetry; s += 1) {
        ctx.save();
        ctx.rotate((s / symmetry) * Math.PI * 2);

        const binIdx = (s * 4 + layer * 7) % Math.max(8, barCount);
        const val = bins[binIdx];
        const petalLen = maxR * layerScale * (0.42 + val * 0.68);
        const petalW = petalLen * 0.34;

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(petalLen * 0.55, -petalW, petalLen, 0);
        ctx.quadraticCurveTo(petalLen * 0.55, petalW, 0, 0);
        ctx.closePath();

        ctx.fillStyle = rgba(layerColor, layer === 2 ? 0.14 + energy * 0.15 : 0.11 + val * 0.18);
        ctx.fill();

        if (glow > 0.05 && layer < 2) {
          ctx.strokeStyle = rgba(layerColor, 0.22 * Math.min(1.2, glow));
          ctx.lineWidth = Math.max(5, minDim * 0.009);
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(layerColor, layer === 2 ? 0.72 : 0.85);
        ctx.lineWidth = Math.max(1.5, minDim * 0.0026);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Center jewel star
    const jewelR = minDim * (0.045 + bass * 0.03 + beatPulse * 0.02);
    const jewelGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, jewelR * 2.2);
    jewelGrad.addColorStop(0, '#ffffff');
    jewelGrad.addColorStop(0.45, rgba(primaryColor, 0.85));
    jewelGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = jewelGrad;
    ctx.beginPath();
    ctx.arc(0, 0, jewelR * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawScanlines(ctx, w, h) {
    if (!this.scanlinePattern) {
      const patCanvas = document.createElement('canvas');
      patCanvas.width = 4;
      patCanvas.height = 4;
      const pctx = patCanvas.getContext('2d');
      pctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      pctx.fillRect(0, 0, 4, 2);
      this.scanlinePattern = ctx.createPattern(patCanvas, 'repeat');
    }
    if (this.scanlinePattern) {
      ctx.save();
      ctx.fillStyle = this.scanlinePattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  drawOverlay(ctx, w, h, minDim, playbackInfo, beatPulse) {
    const { primaryColor, secondaryColor, title, artist, showProgressBar } = this.settings;
    const isPortrait = h > w;
    const padX = w * 0.055;
    const bottomY = h - (isPortrait ? h * 0.07 : h * 0.075);

    ctx.save();
    const titleSize = Math.round(minDim * (isPortrait ? 0.042 : 0.034));
    const artistSize = Math.round(minDim * (isPortrait ? 0.025 : 0.019));

    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';

    // Subtle backing shadow for readability
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 12;

    if (artist && artist.trim()) {
      ctx.font = `600 ${artistSize}px Inter, system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = rgba(primaryColor, 0.92);
      ctx.fillText(artist.trim().toUpperCase(), padX, bottomY - titleSize * 1.18);
    }

    if (title && title.trim()) {
      ctx.font = `700 ${titleSize}px Inter, system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.93 + beatPulse * 0.07})`;
      ctx.fillText(title.trim(), padX, bottomY);
    }

    if (showProgressBar && playbackInfo && playbackInfo.duration > 0) {
      const barY = bottomY + minDim * 0.024;
      const barW = w - padX * 2;
      const barH = Math.max(3, minDim * 0.0042);
      const progress = Math.max(0, Math.min(1, playbackInfo.currentTime / playbackInfo.duration));

      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      this.roundRect(ctx, padX, barY, barW, barH, barH / 2);
      ctx.fill();

      const progGrad = ctx.createLinearGradient(padX, barY, padX + barW, barY);
      progGrad.addColorStop(0, primaryColor);
      progGrad.addColorStop(1, secondaryColor);
      ctx.fillStyle = progGrad;
      if (progress > 0.002) {
        this.roundRect(ctx, padX, barY, barW * progress, barH, barH / 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawSubscribeBadge(ctx, w, h, minDim, beatPulse) {
    const {
      primaryColor,
      secondaryColor,
      subscribePosition,
      subscribeStyle,
      subscribeText,
      glowIntensity
    } = this.settings;

    const label = (subscribeText || 'SUBSCRIBE').trim();
    if (!label) return;

    const isPortrait = h > w;
    const fontSize = Math.round(minDim * (isPortrait ? 0.021 : 0.018));
    const padX = w * 0.055;
    const pillH = Math.round(fontSize * 2.15);
    const innerPadX = Math.round(fontSize * 0.85);
    const iconSize = Math.round(fontSize * 1.08);
    const gap = Math.round(fontSize * 0.5);

    ctx.save();
    ctx.font = `800 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
    const textW = ctx.measureText(label).width;
    const pillW = Math.round(innerPadX * 2 + iconSize + gap + textW);

    let boxX = w - padX - pillW;
    let boxY = h - (isPortrait ? h * 0.07 : h * 0.075) - pillH;
    if (subscribePosition === 'top-right') {
      boxX = w - padX - pillW;
      boxY = h * 0.055;
    } else if (subscribePosition === 'top-left') {
      boxX = padX;
      boxY = h * 0.055;
    }

    const cx = boxX + pillW * 0.5;
    const cy = boxY + pillH * 0.5;
    const scale = 1 + beatPulse * 0.045;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);

    const radius = pillH * 0.5;

    if (glowIntensity > 0.05) {
      ctx.save();
      ctx.fillStyle = subscribeStyle === 'youtube'
        ? rgba('#ef4444', 0.25 + beatPulse * 0.2)
        : rgba(primaryColor, 0.22 + beatPulse * 0.18);
      this.roundRect(ctx, boxX - 4, boxY - 4, pillW + 8, pillH + 8, radius + 4);
      ctx.fill();
      ctx.restore();
    }

    if (subscribeStyle === 'youtube') {
      const grad = ctx.createLinearGradient(boxX, boxY, boxX + pillW, boxY + pillH);
      grad.addColorStop(0, '#ef4444');
      grad.addColorStop(1, '#dc2626');
      ctx.fillStyle = grad;
      this.roundRect(ctx, boxX, boxY, pillW, pillH, radius);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = Math.max(1.2, minDim * 0.0018);
      ctx.stroke();
    } else if (subscribeStyle === 'theme') {
      ctx.fillStyle = 'rgba(9, 12, 22, 0.84)';
      this.roundRect(ctx, boxX, boxY, pillW, pillH, radius);
      ctx.fill();

      const borderGrad = ctx.createLinearGradient(boxX, boxY, boxX + pillW, boxY);
      borderGrad.addColorStop(0, primaryColor);
      borderGrad.addColorStop(1, secondaryColor);
      ctx.strokeStyle = borderGrad;
      ctx.lineWidth = Math.max(1.8, minDim * 0.0024);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      this.roundRect(ctx, boxX, boxY, pillW, pillH, radius);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = Math.max(1.2, minDim * 0.0018);
      ctx.stroke();
    }

    // Play + bell accent icon on left of pill
    const iconCx = boxX + innerPadX + iconSize * 0.5;
    const iconCy = cy;
    const r = iconSize * 0.5;

    if (subscribeStyle === 'youtube') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(iconCx, iconCy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(iconCx - r * 0.26, iconCy - r * 0.42);
      ctx.lineTo(iconCx + r * 0.48, iconCy);
      ctx.lineTo(iconCx - r * 0.26, iconCy + r * 0.42);
      ctx.closePath();
      ctx.fill();
    } else {
      // Notification bell vector icon
      ctx.fillStyle = subscribeStyle === 'theme' ? primaryColor : '#ffffff';
      ctx.beginPath();
      ctx.arc(iconCx, iconCy - r * 0.1, r * 0.48, Math.PI, 0);
      ctx.lineTo(iconCx + r * 0.62, iconCy + r * 0.38);
      ctx.lineTo(iconCx - r * 0.62, iconCy + r * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(iconCx, iconCy + r * 0.56, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp label text
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, boxX + innerPadX + iconSize + gap, cy + 0.5);
    ctx.restore();
  }

  wrapTextLines(ctx, text, maxWidth) {
    const paragraphs = String(text || '').split('\n');
    const lines = [];
    for (const para of paragraphs) {
      const words = para.trim().split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;
      let current = words[0];
      for (let i = 1; i < words.length; i += 1) {
        const candidate = `${current} ${words[i]}`;
        if (ctx.measureText(candidate).width <= maxWidth) {
          current = candidate;
        } else {
          lines.push(current);
          current = words[i];
        }
      }
      lines.push(current);
    }
    return lines;
  }

  drawCaptions(ctx, w, h, minDim, currentTime, beatPulse, isExporting = false) {
    const activeIdx = findActiveCueIndex(this.captions, currentTime);
    const { x: anchorX, y: anchorY } = this.getCaptionAnchor(w, h);
    const showGuide = !isExporting && (this.isHoveringCaption || this.isDraggingCaption);

    if (activeIdx === -1 && !showGuide) {
      // Keep a generous hit target around the current caption anchor so users can drag at 00:00
      const hitW = w * 0.44;
      const hitH = minDim * 0.12;
      this.lastCaptionBounds = {
        x: anchorX - hitW * 0.5,
        y: anchorY - hitH * 0.5,
        width: hitW,
        height: hitH
      };
      return;
    }

    const previewFallback = activeIdx === -1;
    const cue = previewFallback ? this.captions[0] : this.captions[activeIdx];
    const nextCue = !previewFallback && activeIdx + 1 < this.captions.length
      ? this.captions[activeIdx + 1]
      : null;

    const {
      primaryColor,
      secondaryColor,
      captionStyle,
      captionFont,
      captionAnimation,
      captionPosition,
      captionSize,
      captionTextColor,
      captionAccentColor,
      captionBgOpacity,
      captionOutline,
      captionUppercase,
      glowIntensity
    } = this.settings;

    const isPortrait = h > w;
    const baseFontSize = Math.round(minDim * (isPortrait ? 0.036 : 0.032) * (captionSize || 1));
    const lineHeight = Math.round(baseFontSize * 1.32);
    const maxTextWidth = w * (isPortrait ? 0.84 : 0.78);

    const fontStackMap = {
      modern: `700 ${baseFontSize}px Inter, system-ui, -apple-system, sans-serif`,
      display: `900 ${baseFontSize}px Impact, "Arial Black", "Segoe UI", sans-serif`,
      cinematic: `700 ${baseFontSize}px Georgia, "Times New Roman", serif`,
      mono: `700 ${baseFontSize}px ui-monospace, "Cascadia Mono", Consolas, monospace`
    };
    const fontSpec = fontStackMap[captionFont] || fontStackMap.modern;
    const accent = captionAccentColor || primaryColor;
    const textColor = captionTextColor || '#ffffff';

    const nextStart = nextCue ? nextCue.start : cue.start + 4;
    const cueEnd = cue.end !== null && cue.end > cue.start ? cue.end : nextStart;
    const cueDuration = Math.max(0.25, cueEnd - cue.start);
    const elapsed = previewFallback ? 0.35 : Math.max(0, currentTime - cue.start);
    const cueProgress = previewFallback ? 0.6 : Math.max(0, Math.min(1, elapsed / cueDuration));

    let rawText = String(cue.text || '');
    if (captionUppercase) {
      rawText = rawText.toUpperCase();
    }
    if (captionStyle === 'typewriter' && !previewFallback) {
      const revealRatio = Math.min(1, cueProgress / 0.7);
      const charCount = Math.max(1, Math.ceil(rawText.length * revealRatio));
      rawText = rawText.slice(0, charCount);
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = fontSpec;

    const lines = this.wrapTextLines(ctx, rawText, maxTextWidth);
    if (lines.length === 0) {
      ctx.restore();
      return;
    }

    // Center snap guides while actively dragging
    if (!isExporting && this.isDraggingCaption) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = Math.max(1.5, minDim * 0.002);
      ctx.setLineDash([8, 6]);
      if (Math.abs(anchorX - w * 0.5) < 2) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5, 0);
        ctx.lineTo(w * 0.5, h);
        ctx.stroke();
      }
      if (Math.abs(anchorY - h * 0.5) < 2) {
        ctx.beginPath();
        ctx.moveTo(0, h * 0.5);
        ctx.lineTo(w, h * 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Entrance animation (skip during position preview)
    let animAlpha = previewFallback ? 0.72 : 1;
    let animOffsetY = 0;
    let animScale = 1;
    if (!previewFallback && captionAnimation === 'fade-up') {
      const t = Math.min(1, elapsed / 0.2);
      const ease = 1 - Math.pow(1 - t, 3);
      animAlpha = ease;
      animOffsetY = (1 - ease) * minDim * 0.022;
    } else if (!previewFallback && captionAnimation === 'pop') {
      const t = Math.min(1, elapsed / 0.18);
      const overshoot = t < 1 ? 0.86 + Math.sin(t * Math.PI * 0.72) * 0.2 : 1;
      animScale = overshoot + beatPulse * 0.035;
      animAlpha = Math.min(1, elapsed / 0.08);
    }

    ctx.save();
    ctx.globalAlpha *= animAlpha;
    ctx.translate(anchorX, anchorY + animOffsetY);
    ctx.scale(animScale, animScale);
    ctx.translate(-anchorX, -anchorY);

    const totalBlockH = lines.length * lineHeight;
    const startY = anchorY - (totalBlockH - lineHeight) * 0.5;

    let maxLineW = 0;
    for (const line of lines) {
      const lw = ctx.measureText(line).width;
      if (lw > maxLineW) maxLineW = lw;
    }

    const padBoxX = baseFontSize * 0.85;
    const padBoxY = baseFontSize * 0.48;
    this.lastCaptionBounds = {
      x: anchorX - maxLineW * 0.5 - padBoxX,
      y: startY - lineHeight * 0.5 - padBoxY,
      width: maxLineW + padBoxX * 2,
      height: totalBlockH + padBoxY * 2
    };

    const drawStyledTextLines = (fillStyle, withOutline = captionOutline) => {
      lines.forEach((line, idx) => {
        const y = startY + idx * lineHeight;
        if (withOutline) {
          ctx.save();
          ctx.shadowBlur = 0;
          ctx.lineJoin = 'round';
          ctx.lineWidth = Math.max(3, baseFontSize * 0.14);
          ctx.strokeStyle = 'rgba(5, 7, 13, 0.88)';
          ctx.strokeText(line, anchorX, y);
          ctx.restore();
        }
        ctx.fillStyle = fillStyle;
        ctx.fillText(line, anchorX, y);
      });
    };

    if (captionStyle === 'pill' || captionStyle === 'neon-box') {
      const boxW = maxLineW + padBoxX * 2;
      const boxH = totalBlockH + padBoxY * 2;
      const boxX = anchorX - boxW * 0.5;
      const boxY = startY - lineHeight * 0.5 - padBoxY;
      const radius = captionStyle === 'neon-box' ? Math.min(12, boxH * 0.18) : Math.min(26, boxH * 0.42);

      ctx.save();
      ctx.fillStyle = `rgba(7, 10, 18, ${captionBgOpacity ?? 0.76})`;
      this.roundRect(ctx, boxX, boxY, boxW, boxH, radius);
      ctx.fill();

      if (captionStyle === 'neon-box') {
        ctx.shadowColor = accent;
        ctx.shadowBlur = 18 * Math.max(0.5, glowIntensity);
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(2, minDim * 0.003);
      } else {
        ctx.strokeStyle = rgba(accent, 0.45);
        ctx.lineWidth = Math.max(1.5, minDim * 0.002);
      }
      ctx.stroke();
      ctx.restore();

      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 8;
      drawStyledTextLines(textColor);
    } else if (captionStyle === 'gradient') {
      const grad = ctx.createLinearGradient(anchorX - maxLineW * 0.55, 0, anchorX + maxLineW * 0.55, 0);
      grad.addColorStop(0, textColor);
      grad.addColorStop(0.5, accent);
      grad.addColorStop(1, secondaryColor);
      ctx.shadowColor = rgba(accent, 0.7);
      ctx.shadowBlur = 16 * Math.max(0.4, glowIntensity);
      drawStyledTextLines(grad);
    } else if (captionStyle === 'typewriter') {
      ctx.shadowColor = accent;
      ctx.shadowBlur = 12 * Math.max(0.3, glowIntensity);
      drawStyledTextLines(textColor);
    } else if (captionStyle === 'minimal') {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.88)';
      ctx.shadowBlur = 16;
      drawStyledTextLines(textColor);
    } else {
      // 'karaoke': Progress sweep fill across active line + dimmed next-line preview
      ctx.shadowColor = accent;
      ctx.shadowBlur = 18 * Math.max(0.4, glowIntensity);
      drawStyledTextLines(rgba(textColor, 0.52));

      const padSweep = baseFontSize * 0.5;
      const sweepLeft = anchorX - maxLineW * 0.5 - padSweep;
      const sweepW = (maxLineW + padSweep * 2) * Math.min(1, cueProgress * 1.05);
      if (sweepW > 1) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(sweepLeft, startY - lineHeight, sweepW, totalBlockH + lineHeight * 2);
        ctx.clip();
        ctx.shadowColor = accent;
        ctx.shadowBlur = 22 * Math.max(0.5, glowIntensity);
        drawStyledTextLines(accent, false);
        ctx.globalAlpha *= 0.45;
        drawStyledTextLines(textColor, false);
        ctx.restore();
      }

      if (nextCue && nextCue.text && captionPosition !== 'top') {
        const nextSize = Math.round(baseFontSize * 0.64);
        ctx.font = `500 ${nextSize}px Inter, system-ui, -apple-system, sans-serif`;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = rgba(textColor, 0.42);
        const nextRaw = captionUppercase ? nextCue.text.toUpperCase() : nextCue.text;
        const nextLines = this.wrapTextLines(ctx, nextRaw, maxTextWidth);
        if (nextLines.length > 0) {
          ctx.fillText(nextLines[0], anchorX, startY + lines.length * lineHeight + nextSize * 0.45);
        }
      }
    }

    ctx.restore();

    // Draw interactive dashed drag frame when hovered or dragged (never during video export)
    if (showGuide && this.lastCaptionBounds) {
      const b = this.lastCaptionBounds;
      ctx.save();
      ctx.strokeStyle = this.isDraggingCaption ? '#38bdf8' : 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = Math.max(1.5, minDim * 0.0022);
      ctx.setLineDash([7, 5]);
      this.roundRect(ctx, b.x, b.y, b.width, b.height, 10);
      ctx.stroke();
      ctx.setLineDash([]);

      const handleR = Math.max(4, minDim * 0.005);
      ctx.fillStyle = '#38bdf8';
      const corners = [
        [b.x, b.y],
        [b.x + b.width, b.y],
        [b.x, b.y + b.height],
        [b.x + b.width, b.y + b.height]
      ];
      for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.arc(cx, cy, handleR, 0, Math.PI * 2);
        ctx.fill();
      }

      const hintText = this.isDraggingCaption
        ? `X ${Math.round((anchorX / w) * 100)}% · Y ${Math.round((anchorY / h) * 100)}%`
        : 'Drag to move caption';
      const hintSize = Math.max(12, Math.round(minDim * 0.015));
      ctx.font = `600 ${hintSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
      ctx.shadowBlur = 6;
      ctx.fillText(hintText, anchorX, Math.max(hintSize + 6, b.y - 6));
      ctx.restore();
    }

    ctx.restore();
  }

  roundRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width * 0.5, height * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }
}
