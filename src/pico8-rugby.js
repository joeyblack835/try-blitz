/**
 * TRY BLITZ — Pure Vanilla JS PICO-8 Style Arcade Rugby Engine
 * 128x128 virtual resolution · strict 16-color PICO-8 palette · zero alpha
 * Custom bitmap typography · Web Audio 8-bit chiptune SFX & groove
 */

export function createPico8Rugby(container, options = {}) {
  // -------------------------------------------------------------------------
  // 1. STRICT 16-COLOR PICO-8 PALETTE (ZERO ALPHA TRANSPARENCY)
  // -------------------------------------------------------------------------
  const W = 128;
  const H = 128;
  const PAL = [
    '#000000', // 0  black
    '#1D2B53', // 1  dark-blue
    '#7E2553', // 2  dark-purple
    '#008751', // 3  dark-green
    '#AB5236', // 4  brown
    '#5F574F', // 5  dark-grey
    '#C2C3C7', // 6  light-grey
    '#FFF1E8', // 7  white
    '#FF004D', // 8  red
    '#FFA300', // 9  orange
    '#FFEC27', // 10 yellow
    '#00E436', // 11 green
    '#29ADFF', // 12 blue
    '#83769C', // 13 lavender
    '#FF77A8', // 14 pink
    '#FFCCAA', // 15 peach
  ];

  // Pitch geometry
  const PITCH_L = 12;
  const PITCH_R = 116; // exclusive right edge -> 104px wide
  const LANE_X = [32, 64, 96];
  const LANE_DIV = [48, 80];
  const LANE_BOUNDS = [
    [PITCH_L, 48],
    [48, 80],
    [80, PITCH_R],
  ];
  const HUD_TOP = 12;
  const HUD_BOT = 116;
  const PLAYER_Y = 95;
  const STORAGE_KEY = 'try_blitz_pico8_hi_v1';

  // Single canvas setup (no extra offscreen canvas needed!)
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.setAttribute('aria-label', 'TRY BLITZ PICO-8 Arcade Rugby');
  canvas.tabIndex = 0;
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.imageRendering = 'pixelated';
  canvas.style.touchAction = 'none';
  canvas.style.outline = 'none';
  canvas.style.userSelect = 'none';

  const ctx = canvas.getContext('2d', { alpha: false });
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }

  // Fixed 128x128 software framebuffer (16,384 pixels = 64KB, ZERO per-frame allocations!)
  // Strictly enforces the 16-color PICO-8 palette with 0xFF opaque alpha.
  const imgData = ctx ? ctx.createImageData(W, H) : null;
  const pixels = imgData ? new Uint32Array(imgData.data.buffer) : new Uint32Array(W * H);
  // Secondary 64KB scratch buffer only for clean integer screen shake blit
  const outImgData = ctx ? ctx.createImageData(W, H) : null;
  const outPixels = outImgData ? new Uint32Array(outImgData.data.buffer) : new Uint32Array(W * H);

  // Detect endianness once for packed 32-bit colors
  const isLittleEndian = (() => {
    const b = new ArrayBuffer(4);
    new Uint32Array(b)[0] = 0x0a0b0c0d;
    return new Uint8Array(b)[0] === 0x0d;
  })();

  const PAL32 = new Uint32Array(
    PAL.map((hex) => {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      return isLittleEndian
        ? ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0
        : ((r << 24) | (g << 16) | (b << 8) | 0xff) >>> 0;
    })
  );

  container.innerHTML = '';
  container.appendChild(canvas);

  // -------------------------------------------------------------------------
  // 2. INTEGER PIXEL DRAWING PRIMITIVES (STRICT PALETTE, ZERO ALPHA)
  // -------------------------------------------------------------------------
  function col32(c) {
    return PAL32[c & 15];
  }

  function pset(x, y, c) {
    const xi = x | 0;
    const yi = y | 0;
    if (xi < 0 || xi >= W || yi < 0 || yi >= H) return;
    pixels[yi * W + xi] = PAL32[c & 15];
  }

  function rectfill(x, y, w, h, c) {
    let x0 = x | 0;
    let y0 = y | 0;
    let x1 = x0 + (w | 0);
    let y1 = y0 + (h | 0);
    if (x0 < 0) x0 = 0;
    if (y0 < 0) y0 = 0;
    if (x1 > W) x1 = W;
    if (y1 > H) y1 = H;
    if (x1 <= x0 || y1 <= y0) return;
    const cv = col32(c);
    for (let py = y0; py < y1; py++) {
      let idx = py * W + x0;
      for (let px = x0; px < x1; px++) {
        pixels[idx++] = cv;
      }
    }
  }

  function rect(x, y, w, h, c) {
    const xi = x | 0;
    const yi = y | 0;
    const wi = w | 0;
    const hi = h | 0;
    if (wi <= 0 || hi <= 0) return;
    rectfill(xi, yi, wi, 1, c);
    rectfill(xi, yi + hi - 1, wi, 1, c);
    rectfill(xi, yi, 1, hi, c);
    rectfill(xi + wi - 1, yi, 1, hi, c);
  }

  function ditherRect(x, y, w, h, c, mode = 1) {
    let x0 = x | 0;
    let y0 = y | 0;
    let x1 = x0 + (w | 0);
    let y1 = y0 + (h | 0);
    if (x0 < 0) x0 = 0;
    if (y0 < 0) y0 = 0;
    if (x1 > W) x1 = W;
    if (y1 > H) y1 = H;
    if (x1 <= x0 || y1 <= y0) return;
    const cv = col32(c);
    for (let py = y0; py < y1; py++) {
      const rowOff = py * W;
      for (let px = x0; px < x1; px++) {
        if (mode === 1) {
          if (((px + py) & 1) === 0) pixels[rowOff + px] = cv;
        } else if (mode === 2) {
          if ((px & 1) === 0 && (py & 1) === 0) pixels[rowOff + px] = cv;
        } else if (mode === 3) {
          if (((px + py) & 1) === 0 || ((px & 1) === 0 && (py & 3) === 1)) {
            pixels[rowOff + px] = cv;
          }
        }
      }
    }
  }

  function circfill(cx, cy, r, c) {
    const x0 = cx | 0;
    const y0 = cy | 0;
    const ri = Math.max(0, Math.min(64, r | 0));
    const r2 = ri * ri;
    const cv = col32(c);
    for (let dy = -ri; dy <= ri; dy++) {
      const py = y0 + dy;
      if (py < 0 || py >= H) continue;
      const span = Math.floor(Math.sqrt(Math.max(0, r2 - dy * dy)));
      const sx = Math.max(0, x0 - span);
      const ex = Math.min(W - 1, x0 + span);
      const rowOff = py * W;
      for (let px = sx; px <= ex; px++) {
        pixels[rowOff + px] = cv;
      }
    }
  }

  function circ(cx, cy, r, c) {
    const ri = Math.max(1, Math.min(64, r | 0));
    let x = ri;
    let y = 0;
    let err = 1 - x;
    const x0 = cx | 0;
    const y0 = cy | 0;
    let guard = 0;
    while (x >= y && guard++ < 128) {
      pset(x0 + x, y0 + y, c);
      pset(x0 + y, y0 + x, c);
      pset(x0 - y, y0 + x, c);
      pset(x0 - x, y0 + y, c);
      pset(x0 - x, y0 - y, c);
      pset(x0 - y, y0 - x, c);
      pset(x0 + y, y0 - x, c);
      pset(x0 + x, y0 - y, c);
      y++;
      if (err < 0) {
        err += 2 * y + 1;
      } else {
        x--;
        err += 2 * (y - x + 1);
      }
    }
  }

  function ellipfill(cx, cy, rx, ry, c, ditherMode = 0) {
    const x0 = cx | 0;
    const y0 = cy | 0;
    const rxi = Math.max(0, Math.min(64, rx | 0));
    const ryi = Math.max(0, Math.min(64, ry | 0));
    const cv = col32(c);
    for (let dy = -ryi; dy <= ryi; dy++) {
      const py = y0 + dy;
      if (py < 0 || py >= H) continue;
      const t = 1 - (dy * dy) / (ryi * ryi + 0.01);
      if (t < 0) continue;
      const span = Math.round(rxi * Math.sqrt(t));
      const sx = Math.max(0, x0 - span);
      const ex = Math.min(W - 1, x0 + span);
      const rowOff = py * W;
      if (ditherMode === 0) {
        for (let px = sx; px <= ex; px++) pixels[rowOff + px] = cv;
      } else {
        for (let px = sx; px <= ex; px++) {
          if (((px + py) & 1) === 0) pixels[rowOff + px] = cv;
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // 3. CUSTOM 3x5 BITMAP FONT (AUTHENTIC PICO-8 PROPORTIONS)
  // -------------------------------------------------------------------------
  const FONT = {
    A: [0b010, 0b101, 0b111, 0b101, 0b101],
    B: [0b110, 0b101, 0b110, 0b101, 0b110],
    C: [0b011, 0b100, 0b100, 0b100, 0b011],
    D: [0b110, 0b101, 0b101, 0b101, 0b110],
    E: [0b111, 0b100, 0b110, 0b100, 0b111],
    F: [0b111, 0b100, 0b110, 0b100, 0b100],
    G: [0b011, 0b100, 0b101, 0b101, 0b011],
    H: [0b101, 0b101, 0b111, 0b101, 0b101],
    I: [0b111, 0b010, 0b010, 0b010, 0b111],
    J: [0b001, 0b001, 0b001, 0b101, 0b010],
    K: [0b101, 0b101, 0b110, 0b101, 0b101],
    L: [0b100, 0b100, 0b100, 0b100, 0b111],
    M: [0b101, 0b111, 0b111, 0b101, 0b101],
    N: [0b110, 0b101, 0b101, 0b101, 0b101],
    O: [0b010, 0b101, 0b101, 0b101, 0b010],
    P: [0b110, 0b101, 0b110, 0b100, 0b100],
    Q: [0b010, 0b101, 0b101, 0b111, 0b011],
    R: [0b110, 0b101, 0b110, 0b101, 0b101],
    S: [0b011, 0b100, 0b010, 0b001, 0b110],
    T: [0b111, 0b010, 0b010, 0b010, 0b010],
    U: [0b101, 0b101, 0b101, 0b101, 0b111],
    V: [0b101, 0b101, 0b101, 0b101, 0b010],
    W: [0b101, 0b101, 0b111, 0b111, 0b101],
    X: [0b101, 0b101, 0b010, 0b101, 0b101],
    Y: [0b101, 0b101, 0b010, 0b010, 0b010],
    Z: [0b111, 0b001, 0b010, 0b100, 0b111],
    0: [0b111, 0b101, 0b101, 0b101, 0b111],
    1: [0b010, 0b110, 0b010, 0b010, 0b111],
    2: [0b110, 0b001, 0b010, 0b100, 0b111],
    3: [0b110, 0b001, 0b010, 0b001, 0b110],
    4: [0b101, 0b101, 0b111, 0b001, 0b001],
    5: [0b111, 0b100, 0b110, 0b001, 0b110],
    6: [0b011, 0b100, 0b111, 0b101, 0b111],
    7: [0b111, 0b001, 0b010, 0b010, 0b010],
    8: [0b111, 0b101, 0b111, 0b101, 0b111],
    9: [0b111, 0b101, 0b111, 0b001, 0b110],
    '!': [0b010, 0b010, 0b010, 0b000, 0b010],
    '+': [0b000, 0b010, 0b111, 0b010, 0b000],
    '-': [0b000, 0b000, 0b111, 0b000, 0b000],
    ':': [0b000, 0b010, 0b000, 0b010, 0b000],
    '/': [0b001, 0b001, 0b010, 0b100, 0b100],
    '.': [0b000, 0b000, 0b000, 0b000, 0b010],
    '<': [0b001, 0b010, 0b100, 0b010, 0b001],
    '>': [0b100, 0b010, 0b001, 0b010, 0b100],
    ' ': [0b000, 0b000, 0b000, 0b000, 0b000],
  };

  function textWidth(str, scale = 1) {
    if (!str.length) return 0;
    return str.length * 4 * scale - scale;
  }

  function print(str, x, y, c, shadowCol = -1, scale = 1) {
    const s = String(str).toUpperCase();
    const ox = Math.floor(x);
    const oy = Math.floor(y);
    const sc = Math.max(1, scale | 0);

    if (shadowCol >= 0) {
      for (let i = 0; i < s.length; i++) {
        const g = FONT[s[i]] || FONT[' '];
        const gx = ox + i * 4 * sc;
        for (let row = 0; row < 5; row++) {
          const bits = g[row];
          for (let b = 0; b < 3; b++) {
            if ((bits >> (2 - b)) & 1) {
              rectfill(gx + b * sc, oy + row * sc + sc, sc, sc, shadowCol);
            }
          }
        }
      }
    }

    for (let i = 0; i < s.length; i++) {
      const g = FONT[s[i]] || FONT[' '];
      const gx = ox + i * 4 * sc;
      for (let row = 0; row < 5; row++) {
        const bits = g[row];
        for (let b = 0; b < 3; b++) {
          if ((bits >> (2 - b)) & 1) {
            rectfill(gx + b * sc, oy + row * sc, sc, sc, c);
          }
        }
      }
    }
  }

  function printOutlined(str, x, y, c, outCol = 0, scale = 1) {
    const ox = Math.floor(x);
    const oy = Math.floor(y);
    print(str, ox - 1, oy, outCol, -1, scale);
    print(str, ox + 1, oy, outCol, -1, scale);
    print(str, ox, oy - 1, outCol, -1, scale);
    print(str, ox, oy + 1, outCol, -1, scale);
    print(str, ox, oy + 2, outCol, -1, scale);
    print(str, ox, oy, c, -1, scale);
  }

  function printCenter(str, y, c, shadowCol = -1, scale = 1) {
    const w = textWidth(String(str), scale);
    print(str, Math.floor((W - w) / 2), y, c, shadowCol, scale);
  }

  function printCenterOutlined(str, y, c, outCol = 0, scale = 1) {
    const w = textWidth(String(str), scale);
    printOutlined(str, Math.floor((W - w) / 2), y, c, outCol, scale);
  }

  // -------------------------------------------------------------------------
  // 4. HAND-CRAFTED PICO-8 PIXEL SPRITES (PRE-COMPILED TO COMPACT ARRAYS)
  // -------------------------------------------------------------------------
  function compileSprite(rows) {
    const h = rows.length;
    const w = rows[0].length;
    const data = new Int8Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        data[y * w + x] = ch === '.' || ch === ' ' ? -1 : parseInt(ch, 16);
      }
    }
    return { w, h, data };
  }

  function drawSprite(spr, cx, cy, flipX = false, remap = null) {
    const { w, h, data } = spr;
    const ox = Math.floor(cx - w / 2);
    const oy = Math.floor(cy - h / 2);
    for (let y = 0; y < h; y++) {
      const py = oy + y;
      if (py < 0 || py >= H) continue;
      const srcRow = y * w;
      const dstRow = py * W;
      for (let x = 0; x < w; x++) {
        const px = ox + x;
        if (px < 0 || px >= W) continue;
        let idx = data[srcRow + (flipX ? w - 1 - x : x)];
        if (idx < 0) continue;
        if (remap && remap[idx] !== undefined) idx = remap[idx];
        pixels[dstRow + px] = PAL32[idx & 15];
      }
    }
  }

  // Attacking player (running UP the pitch, seen from behind/3-quarter)
  // Kit: Blue (c) & White (7) hoops, Peach (f), Dark Blue hair/shorts (1)
  const ATK_A = compileSprite([
    '....1111...',
    '...111111..',
    '...1ffff1..',
    '..0cccccc0.',
    '.0f777777f0',
    '.0fccccccf0',
    '..07777770.',
    '..0cccccc0.',
    '...011110..',
    '...01..10..',
    '..0f0..010.',
    '..000...070',
    '........000',
  ]);

  const ATK_B = compileSprite([
    '....1111...',
    '...111111..',
    '...1ffff1..',
    '..0cccccc0.',
    '.0f777777f0',
    '.0fccccccf0',
    '..07777770.',
    '..0cccccc0.',
    '...011110..',
    '...01..10..',
    '..010..0f0.',
    '.070...000.',
    '.000.......',
  ]);

  // Off-ball yielding pose (ducked, leaning clear of the lane)
  const ATK_YIELD_REMAP = {
    12: 1, // blue -> dark blue
    7: 6,  // white -> light grey
    15: 13, // peach -> lavender tint (shaded aside)
    1: 5,  // dark blue -> dark grey
  };

  // Standard Defender (charging DOWN toward player, bold Red 8 & Black 0)
  const DEF_STD_A = compileSprite([
    '...011110..',
    '...0ffff0..',
    '..0f0ff0f0.',
    '.0888888880',
    '0f87777778f',
    '0f88888888f',
    '.0877777780',
    '..08888880.',
    '..00000000.',
    '..0f0..000.',
    '..000..0f0.',
    '.0770...00.',
    '.000.......',
  ]);

  const DEF_STD_B = compileSprite([
    '...011110..',
    '...0ffff0..',
    '..0f0ff0f0.',
    '.0888888880',
    '0f87777778f',
    '0f88888888f',
    '.0877777780',
    '..08888880.',
    '..00000000.',
    '..000..0f0.',
    '..0f0..000.',
    '..00...0770',
    '.......000.',
  ]);

  // Heavy Brute Defender (wide Purple 2 & Yellow a shoulder pads)
  const DEF_HVY_A = compileSprite([
    '....00000....',
    '...0f0f0f0...',
    '.00222222200.',
    '0a222888222a0',
    '0f288aaa882f0',
    '0f222222222f0',
    '.02888888820.',
    '..022222220..',
    '..000000000..',
    '..020...000..',
    '..000...020..',
    '.0770....00..',
    '.0000........',
  ]);

  const DEF_HVY_B = compileSprite([
    '....00000....',
    '...0f0f0f0...',
    '.00222222200.',
    '0a222888222a0',
    '0f288aaa882f0',
    '0f222222222f0',
    '.02888888820.',
    '..022222220..',
    '..000000000..',
    '..000...020..',
    '..020...000..',
    '..00....0770.',
    '........0000.',
  ]);

  // Fast Sprinter Defender (Orange 9 & White headband)
  const DEF_SPD_A = compileSprite([
    '...077770..',
    '...0ffff0..',
    '..0f0ff0f0.',
    '..09999990.',
    '.0f977779f0',
    '.0f999999f0',
    '..09000090.',
    '..09999990.',
    '...000000..',
    '..0f0..000.',
    '.0000...0f0',
    '.070.....00',
    '...........',
  ]);

  const DEF_SPD_B = compileSprite([
    '...077770..',
    '...0ffff0..',
    '..0f0ff0f0.',
    '..09999990.',
    '.0f977779f0',
    '.0f999999f0',
    '..09000090.',
    '..09999990.',
    '...000000..',
    '..000..0f0.',
    '.0f0...0000',
    '.00.....070',
    '...........',
  ]);

  // Rugby oval ball frames (tucked, tilted L, horizontal, tilted R)
  const BALL_CARRY = compileSprite([
    '.000.',
    '04740',
    '04740',
    '04740',
    '.000.',
  ]);

  const BALL_FLY_0 = compileSprite([
    '..000..',
    '.04440.',
    '0477740',
    '0444440',
    '.00000.',
  ]);

  const BALL_FLY_1 = compileSprite([
    '..00...',
    '.0440..',
    '047440.',
    '.04740.',
    '..0440.',
    '...00..',
  ]);

  const BALL_FLY_2 = compileSprite([
    '..000..',
    '.04740.',
    '.04740.',
    '.04740.',
    '..000..',
  ]);

  const BALL_FLY_3 = compileSprite([
    '...00..',
    '..0440.',
    '.044740',
    '.04740.',
    '.0440..',
    '..00...',
  ]);

  const BALL_FRAMES = [BALL_FLY_0, BALL_FLY_1, BALL_FLY_2, BALL_FLY_3];

  // -------------------------------------------------------------------------
  // 5. AUTHENTIC 8-BIT CHIPTUNE WEB AUDIO ENGINE
  // -------------------------------------------------------------------------
  let audioCtx = null;
  let noiseBuf = null;
  let soundEnabled = options.initialSound !== false;
  let musicTimer = 0;
  let musicStep = 0;
  let activeVoices = 0;
  const MAX_VOICES = 18;
  const pendingTimers = new Set();
  let destroyed = false;

  function scheduleTimeout(fn, ms) {
    if (destroyed) return;
    const id = setTimeout(() => {
      pendingTimers.delete(id);
      if (!destroyed) fn();
    }, ms);
    pendingTimers.add(id);
  }

  function ensureAudio() {
    if (destroyed) return null;
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
        // Short LFSR-like crisp noise buffer (clamped length)
        const sr = audioCtx.sampleRate || 44100;
        const len = Math.max(1024, Math.min(96000, Math.floor(sr * 0.4)));
        noiseBuf = audioCtx.createBuffer(1, len, sr);
        const data = noiseBuf.getChannelData(0);
        let lfsr = 0x7fff;
        for (let i = 0; i < len; i++) {
          if ((i & 3) === 0) {
            const bit = ((lfsr >> 0) ^ (lfsr >> 1)) & 1;
            lfsr = (lfsr >> 1) | (bit << 14);
          }
          data[i] = (lfsr & 1) ? 0.8 : -0.8;
        }
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function tone(freq0, freq1, dur, type = 'square', vol = 0.08, delay = 0) {
    if (!soundEnabled || activeVoices >= MAX_VOICES) return;
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const t0 = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freq0), t0);
      if (freq1 !== freq0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq1), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(ac.destination);
      activeVoices++;
      osc.onended = () => {
        activeVoices = Math.max(0, activeVoices - 1);
        try {
          osc.disconnect();
          g.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(t0);
      osc.stop(t0 + dur + 0.01);
    } catch {
      // ignore transient audio errors
    }
  }

  function noise(dur, vol = 0.07, delay = 0, hpFreq = 900) {
    if (!soundEnabled || activeVoices >= MAX_VOICES) return;
    const ac = ensureAudio();
    if (!ac || !noiseBuf) return;
    try {
      const t0 = ac.currentTime + delay;
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const filter = ac.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = hpFreq;
      const g = ac.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(ac.destination);
      activeVoices++;
      src.onended = () => {
        activeVoices = Math.max(0, activeVoices - 1);
        try {
          src.disconnect();
          filter.disconnect();
          g.disconnect();
        } catch {
          // ignore
        }
      };
      src.start(t0);
      src.stop(t0 + dur + 0.01);
    } catch {
      // ignore transient audio errors
    }
  }

  const sfx = {
    throw() {
      tone(320, 620, 0.08, 'triangle', 0.11);
      noise(0.04, 0.03, 0, 2200);
    },
    skipThrow() {
      tone(380, 740, 0.07, 'square', 0.06, 0);
      tone(580, 1120, 0.11, 'triangle', 0.1, 0.04);
      noise(0.06, 0.04, 0, 2600);
    },
    catch() {
      tone(220, 340, 0.055, 'triangle', 0.09);
    },
    close(comboVal) {
      const pitch = Math.pow(1.06, Math.min(comboVal, 10));
      tone(523 * pitch, 523 * pitch, 0.06, 'square', 0.07, 0);
      tone(659 * pitch, 659 * pitch, 0.08, 'square', 0.07, 0.045);
    },
    clutch(comboVal) {
      const pitch = Math.pow(1.06, Math.min(comboVal, 10));
      tone(523 * pitch, 523 * pitch, 0.05, 'square', 0.075, 0);
      tone(659 * pitch, 659 * pitch, 0.05, 'square', 0.075, 0.04);
      tone(784 * pitch, 1046 * pitch, 0.12, 'triangle', 0.11, 0.08);
    },
    skipBonus() {
      tone(698, 880, 0.05, 'square', 0.055, 0.02);
      tone(1046, 1318, 0.09, 'square', 0.055, 0.07);
    },
    offload() {
      tone(440, 660, 0.05, 'triangle', 0.06);
    },
    bump() {
      tone(150, 110, 0.045, 'square', 0.04);
    },
    whistle() {
      // Classic pea-whistle warble
      if (!soundEnabled || activeVoices >= MAX_VOICES) return;
      const ac = ensureAudio();
      if (!ac) return;
      try {
        const t0 = ac.currentTime;
        const osc = ac.createOscillator();
        const lfo = ac.createOscillator();
        const lfoG = ac.createGain();
        const g = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(2480, t0);
        lfo.type = 'square';
        lfo.frequency.setValueAtTime(34, t0);
        lfoG.gain.setValueAtTime(140, t0);
        lfo.connect(lfoG);
        lfoG.connect(osc.frequency);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.065, t0 + 0.02);
        g.gain.setValueAtTime(0.065, t0 + 0.22);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
        osc.connect(g);
        g.connect(ac.destination);
        activeVoices++;
        osc.onended = () => {
          activeVoices = Math.max(0, activeVoices - 1);
          try {
            osc.disconnect();
            lfo.disconnect();
            lfoG.disconnect();
            g.disconnect();
          } catch {
            // ignore
          }
        };
        osc.start(t0);
        lfo.start(t0);
        osc.stop(t0 + 0.35);
        lfo.stop(t0 + 0.35);
        noise(0.24, 0.018, 0.01, 3200);
      } catch {
        // ignore transient audio errors
      }
    },
    tackle() {
      noise(0.2, 0.14, 0, 260);
      tone(180, 48, 0.22, 'sawtooth', 0.11);
      tone(130, 42, 0.24, 'square', 0.07, 0.02);
      scheduleTimeout(() => sfx.whistle(), 90);
    },
    turnover() {
      noise(0.14, 0.11, 0, 600);
      tone(320, 95, 0.18, 'sawtooth', 0.09);
      tone(210, 72, 0.2, 'square', 0.07, 0.08);
      scheduleTimeout(() => sfx.whistle(), 110);
    },
    tryScore() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((n, i) => {
        tone(n, n, i === 3 ? 0.22 : 0.07, 'square', 0.065, i * 0.065);
        tone(n / 2, n / 2, i === 3 ? 0.22 : 0.07, 'triangle', 0.075, i * 0.065);
      });
      noise(0.18, 0.04, 0.18, 1800);
    },
    uiClick() {
      tone(660, 880, 0.04, 'square', 0.05);
    },
  };

  // Upbeat subtle 8-bit chiptune stadium groove during active play
  const BASS_PATTERN = [110, 0, 110, 130.8, 146.8, 0, 164.8, 130.8, 110, 0, 110, 98, 82.4, 0, 98, 123.5];
  function stepMusic(dt, speedFactor) {
    if (!soundEnabled || state !== 'PLAYING') return;
    const stepDur = Math.max(0.105, 0.145 - speedFactor * 0.032);
    musicTimer += dt;
    if (musicTimer >= stepDur) {
      musicTimer -= stepDur;
      const idx = musicStep & 15;
      const f = BASS_PATTERN[idx];
      if (f > 0) {
        tone(f, f * 0.99, stepDur * 0.72, 'triangle', 0.038);
      }
      if ((idx & 1) === 1) {
        noise(0.025, 0.012, 0, 5200); // crisp offbeat hat
      } else if (idx === 0 || idx === 8) {
        tone(95, 42, 0.055, 'sine', 0.048); // tiny kick thump
      } else if (idx === 4 || idx === 12) {
        noise(0.045, 0.018, 0, 1800); // tight snare tick
      }
      musicStep++;
    }
  }

  // -------------------------------------------------------------------------
  // 6. PERSISTENT HIGH SCORE & GAME STATE
  // -------------------------------------------------------------------------
  let highScore = 0;
  try {
    highScore = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10) || 0;
  } catch {
    highScore = 0;
  }

  function saveHighScore(val) {
    if (val > highScore) {
      highScore = val;
      try {
        localStorage.setItem(STORAGE_KEY, String(highScore));
      } catch {
        // ignore storage errors
      }
      return true;
    }
    return false;
  }

  // Game state machine: 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAMEOVER'
  let state = 'TITLE';
  let time = 0;
  let scrollY = 0;
  let meters = 0;
  let nextTryMeter = 100;
  let tryBannerY = -999; // scrolling painted try-line zone
  let tryFlashTimer = 0;
  let score = 0;
  let combo = 1;
  let comboTimer = 0;
  const COMBO_MAX_TIME = 4.6;
  let maxCombo = 1;
  let closeCount = 0;
  let skipCount = 0;
  let offloadCount = 0;
  let triesCount = 0;
  let isNewBest = false;
  let endReason = ''; // 'TACKLED!' | 'TURNOVER!'
  let hitstop = 0;
  let shakeMag = 0;
  let shakeTimer = 0;
  let flashBg = -1;
  let flashTimer = 0;
  let gameoverTimer = 0;
  let hoverLane = -1;
  let touchPulse = [0, 0, 0];

  // Attackers (always 3 lanes)
  const attackers = [0, 1, 2].map((lane) => ({
    lane,
    x: LANE_X[lane],
    y: PLAYER_Y,
    offsetX: 0,
    yielding: false,
    catchFlash: 0,
    diveAnim: 0,
    stridePhase: lane * 1.4,
  }));

  // Ball state
  const ball = {
    lane: 1,
    inAir: false,
    fromLane: 1,
    toLane: 1,
    t: 0,
    dur: 0.16,
    peakZ: 11,
    isSkip: false,
    jumpedDefender: false,
    spin: 0,
    x: LANE_X[1],
    y: PLAYER_Y,
    z: 0,
    trail: [],
    bufferedTarget: -1,
    bufferedSkip: false,
    loose: false,
    looseX: 64,
    looseY: PLAYER_Y,
    looseVx: 0,
    looseVy: 0,
    looseVz: 0,
    looseZ: 0,
  };

  // Defenders, particles, rings, floating popups, telegraphs
  let defenders = [];
  let particles = [];
  let rings = [];
  let popups = [];
  let telegraphs = [];
  let nextWaveTimer = 0.6;
  let lastSafeLane = 1;
  let waveCount = 0;

  // Demo AI timer for lively attract-mode title screen
  let demoThinkTimer = 0.4;

  // Crowd spectators (deterministic PICO-8 colors along touchlines)
  const crowdCols = [8, 9, 10, 11, 12, 14, 15, 7, 6];
  const crowd = [];
  for (let i = 0; i < 40; i++) {
    crowd.push({
      side: i & 1,
      slot: Math.floor(i / 2),
      col: crowdCols[(i * 7 + 3) % crowdCols.length],
      phase: (i * 1.7) % 6.28,
      hat: (i % 3) === 0,
    });
  }

  // Callback to sync UI buttons (CRT/SFX/State)
  function emitState() {
    if (typeof options.onStateChange === 'function') {
      options.onStateChange({ state, soundEnabled });
    }
  }

  // -------------------------------------------------------------------------
  // 7. SPEED & DIFFICULTY CURVE (FAIR, SOLVABLE, ESCALATING)
  // -------------------------------------------------------------------------
  function getRunSpeed() {
    // Starts crisp at 44 px/s, ramps gracefully up to 92 px/s
    return Math.min(92, 44 + meters * 0.085);
  }

  function getSpeedFactor() {
    return (getRunSpeed() - 44) / (92 - 44);
  }

  function getDefenderStats(type) {
    const base = getRunSpeed();
    if (type === 'heavy') {
      return { speed: base * 0.9, coverTop: 13, coverBot: 10, width: 13 };
    }
    if (type === 'fast') {
      return { speed: base * 1.24, coverTop: 11, coverBot: 8, width: 11 };
    }
    return { speed: base * 1.0, coverTop: 11, coverBot: 8, width: 11 };
  }

  // -------------------------------------------------------------------------
  // 8. PARTICLE, RING & POPUP HELPERS (ZERO ALPHA)
  // -------------------------------------------------------------------------
  function spawnParticles(x, y, count, cols, minV, maxV, lifeMin, lifeMax, size = 1) {
    for (let i = 0; i < count; i++) {
      if (particles.length >= 240) particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = minV + Math.random() * (maxV - minV);
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: lifeMin + Math.random() * (lifeMax - lifeMin),
        maxLife: lifeMax,
        col: cols[(Math.random() * cols.length) | 0],
        size,
      });
    }
  }

  function spawnRing(x, y, startR, maxR, c, dur = 0.28) {
    if (rings.length >= 24) rings.shift();
    rings.push({ x, y, r: startR, maxR, col: c, t: 0, dur });
  }

  function spawnPopup(text, x, y, c, outCol = 0, dur = 0.72) {
    if (popups.length >= 16) popups.shift();
    popups.push({
      text,
      x: Math.max(22, Math.min(W - 22, x)),
      y,
      vy: -20,
      col: c,
      outCol,
      t: 0,
      dur,
    });
  }

  function triggerShake(mag, dur) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTimer = Math.max(shakeTimer, dur);
  }

  function triggerFlash(c, dur = 0.06) {
    flashBg = c;
    flashTimer = dur;
  }

  function addScore(basePts, bumpCombo = false) {
    if (bumpCombo) {
      combo = Math.min(8, combo + 1);
      comboTimer = COMBO_MAX_TIME;
      if (combo > maxCombo) maxCombo = combo;
    } else if (combo > 1) {
      // Gentle refresh on standard survival ticks
      comboTimer = Math.min(COMBO_MAX_TIME, Math.max(comboTimer, 2.2));
    }
    const total = Math.round(basePts * combo);
    score += total;
    return total;
  }

  // -------------------------------------------------------------------------
  // 9. RESET & START GAME
  // -------------------------------------------------------------------------
  function resetMatch(newState) {
    state = newState;
    scrollY = 0;
    meters = 0;
    nextTryMeter = 100;
    tryBannerY = -999;
    tryFlashTimer = 0;
    score = 0;
    combo = 1;
    comboTimer = 0;
    maxCombo = 1;
    closeCount = 0;
    skipCount = 0;
    offloadCount = 0;
    triesCount = 0;
    isNewBest = false;
    endReason = '';
    hitstop = 0;
    shakeMag = 0;
    shakeTimer = 0;
    flashBg = -1;
    flashTimer = 0;
    gameoverTimer = 0;
    touchPulse = [0, 0, 0];
    musicTimer = 0;
    musicStep = 0;

    defenders = [];
    particles = [];
    rings = [];
    popups = [];
    telegraphs = [];
    waveCount = 0;
    lastSafeLane = 1;
    nextWaveTimer = newState === 'PLAYING' ? 0.45 : 0.3;

    for (let i = 0; i < 3; i++) {
      attackers[i].x = LANE_X[i];
      attackers[i].y = PLAYER_Y;
      attackers[i].offsetX = 0;
      attackers[i].yielding = false;
      attackers[i].catchFlash = 0;
      attackers[i].diveAnim = 0;
    }

    ball.lane = 1;
    ball.inAir = false;
    ball.fromLane = 1;
    ball.toLane = 1;
    ball.t = 0;
    ball.dur = 0.16;
    ball.peakZ = 11;
    ball.isSkip = false;
    ball.jumpedDefender = false;
    ball.x = LANE_X[1];
    ball.y = PLAYER_Y;
    ball.z = 0;
    ball.trail = [];
    ball.bufferedTarget = -1;
    ball.bufferedSkip = false;
    ball.loose = false;

    emitState();
  }

  function startGame() {
    ensureAudio();
    resetMatch('PLAYING');
    sfx.whistle();
    spawnPopup('PLAY!', 64, 62, 10, 0, 0.7);
    spawnRing(LANE_X[1], PLAYER_Y, 4, 18, 10, 0.3);
  }

  function togglePause() {
    if (state === 'PLAYING') {
      state = 'PAUSED';
      sfx.uiClick();
      emitState();
    } else if (state === 'PAUSED') {
      state = 'PLAYING';
      sfx.uiClick();
      emitState();
    }
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    if (soundEnabled) {
      ensureAudio();
      sfx.uiClick();
    }
    emitState();
  }

  // -------------------------------------------------------------------------
  // 10. FAIR, SOLVABLE LANE-ASTEROIDS WAVE GENERATOR
  // -------------------------------------------------------------------------
  function pickDefenderType(forceStandard = false) {
    if (forceStandard || waveCount < 2) return 'std';
    const r = Math.random();
    const fastChance = Math.min(0.32, 0.08 + waveCount * 0.015);
    const heavyChance = Math.min(0.28, 0.08 + waveCount * 0.012);
    if (r < fastChance) return 'fast';
    if (r < fastChance + heavyChance) return 'heavy';
    return 'std';
  }

  function canSpawnAt(lane, y) {
    // Never overlap an existing defender in the same lane too closely
    for (const d of defenders) {
      if (d.lane === lane && Math.abs(d.y - y) < 34) return false;
    }
    // Never block all 3 lanes inside the same vertical slice!
    const blocked = new Set([lane]);
    for (const d of defenders) {
      if (Math.abs(d.y - y) < 28) blocked.add(d.lane);
    }
    return blocked.size < 3;
  }

  function addDefender(lane, yOffset = 0, forcedType = null) {
    const startY = -12 + yOffset;
    if (!canSpawnAt(lane, startY)) return false;
    const type = forcedType || pickDefenderType();
    const st = getDefenderStats(type);
    const def = {
      lane,
      type,
      x: LANE_X[lane],
      y: startY,
      speed: st.speed,
      coverTop: st.coverTop,
      coverBot: st.coverBot,
      width: st.width,
      passedPlayer: false,
      dodgedByOffload: false,
      wakeAwarded: false,
      diveFlash: 0,
      stride: Math.random() * 6.28,
      wakeTimer: 0,
    };
    if (defenders.length >= 24) defenders.shift();
    if (telegraphs.length >= 12) telegraphs.shift();
    defenders.push(def);
    telegraphs.push({
      lane,
      type,
      t: 0,
      dur: type === 'fast' ? 0.45 : 0.34,
    });
    return true;
  }

  function spawnWave() {
    waveCount++;
    const sf = getSpeedFactor();

    // Always choose a guaranteed reachable safe lane!
    // (Can be same lane or adjacent or skip-passable lane.)
    let safeLane = Math.floor(Math.random() * 3);
    if (waveCount > 1 && safeLane === lastSafeLane && Math.random() < 0.72) {
      const others = [0, 1, 2].filter((l) => l !== lastSafeLane);
      safeLane = others[(Math.random() * others.length) | 0];
    }

    const r = Math.random();
    if (waveCount <= 2) {
      // Gentle onboarding single blockers
      const blk = [0, 1, 2].filter((l) => l !== safeLane)[(Math.random() * 2) | 0];
      addDefender(blk, 0, 'std');
    } else if (r < 0.24) {
      // Single blocker (easy combo opportunity)
      const blk = [0, 1, 2].filter((l) => l !== safeLane)[(Math.random() * 2) | 0];
      addDefender(blk, 0);
    } else if (r < 0.62) {
      // Classic Twin Wall — leaves exact 1 open lane (including L+R split leaving C!)
      for (let l = 0; l < 3; l++) {
        if (l !== safeLane) {
          addDefender(l, 0, l === 1 && Math.random() < 0.4 ? 'heavy' : null);
        }
      }
    } else if (r < 0.82) {
      // Staggered Diagonal Asteroids! Rhythmic chain passing
      const leftToRight = Math.random() < 0.5;
      const order = leftToRight ? [0, 1, 2] : [2, 1, 0];
      addDefender(order[0], 0);
      addDefender(order[1], -28);
      // Leave order[2] open so player chains right into it
      safeLane = order[2];
    } else {
      // Skip-Pass Bait! Center defender ahead + opposite flank offset
      const fromLeft = Math.random() < 0.5;
      addDefender(1, 0, 'heavy');
      addDefender(fromLeft ? 0 : 2, -22, 'fast');
      safeLane = fromLeft ? 2 : 0;
    }

    lastSafeLane = safeLane;

    // Guaranteed solvable time gap between waves
    const minGap = 0.66;
    const maxGap = 1.24;
    const baseInterval = maxGap - sf * (maxGap - minGap);
    nextWaveTimer = baseInterval + (Math.random() * 0.14 - 0.05);
    if (waveCount > 3 && r >= 0.62 && r < 0.82) {
      nextWaveTimer += 0.25; // extra breathing room after diagonal stagger
    }
  }

  // -------------------------------------------------------------------------
  // 11. ZERO-COOLDOWN PASSING, SKIP-PASSES & INPUT BUFFERING
  // -------------------------------------------------------------------------
  function isLaneCovered(lane) {
    for (const d of defenders) {
      if (d.lane !== lane) continue;
      if (d.y >= PLAYER_Y - d.coverTop && d.y <= PLAYER_Y + d.coverBot) {
        return d;
      }
    }
    return null;
  }

  function findBestWakeDefender(lane) {
    // Tight-pass bonus window right BEHIND a passing defender!
    let best = null;
    let bestDist = 999;
    for (const d of defenders) {
      if (d.lane !== lane || d.wakeAwarded) continue;
      const behind = d.y - (PLAYER_Y + d.coverBot);
      if (behind > 0 && behind <= 24) {
        if (behind < bestDist) {
          bestDist = behind;
          best = { def: d, dist: behind };
        }
      }
    }
    return best;
  }

  function findImminentDefender(lane) {
    // Offload bonus window: threw away right before getting tackled!
    for (const d of defenders) {
      if (d.lane !== lane || d.dodgedByOffload) continue;
      if (d.y >= PLAYER_Y - 29 && d.y <= PLAYER_Y + d.coverBot) {
        return d;
      }
    }
    return null;
  }

  function hasDefenderInMidLane(fromLane, toLane) {
    if (Math.abs(toLane - fromLane) !== 2) return false;
    const mid = (fromLane + toLane) >> 1;
    for (const d of defenders) {
      if (d.lane === mid && d.y >= PLAYER_Y - 34 && d.y <= PLAYER_Y + 24) {
        return true;
      }
    }
    return false;
  }

  function executePass(targetLane, forceSkipArc = false) {
    if (targetLane === ball.lane) {
      sfx.bump();
      return false;
    }

    const from = ball.lane;
    const dist = Math.abs(targetLane - from);
    const isSkip = forceSkipArc || dist === 2;

    // Check OFFLOAD bonus (dodged a charging tackler at last moment!)
    const imminent = findImminentDefender(from);
    if (imminent && state === 'PLAYING') {
      imminent.dodgedByOffload = true;
      imminent.diveFlash = 0.25;
      offloadCount++;
      const pts = addScore(25, true);
      spawnPopup(`+${pts}`, LANE_X[from], PLAYER_Y - 19, 12, 0, 0.58);
      spawnParticles(LANE_X[from], PLAYER_Y - 2, 7, [10, 7, 12], 18, 50, 0.14, 0.28, 1);
      sfx.offload();
    }

    ball.inAir = true;
    ball.fromLane = from;
    ball.toLane = targetLane;
    ball.t = 0;
    ball.dur = isSkip ? (dist === 2 ? 0.23 : 0.2) : 0.15;
    ball.peakZ = isSkip ? 24 : 11;
    ball.isSkip = isSkip;
    ball.jumpedDefender = hasDefenderInMidLane(from, targetLane);
    ball.trail = [];
    ball.bufferedTarget = -1;
    ball.bufferedSkip = false;
    touchPulse[targetLane] = 0.18;

    spawnParticles(
      LANE_X[from],
      PLAYER_Y - 3,
      isSkip ? 6 : 4,
      isSkip ? [10, 7] : [7, 12],
      10,
      36,
      0.1,
      0.22,
      1
    );

    if (isSkip) sfx.skipThrow();
    else sfx.throw();

    return true;
  }

  function requestPassToLane(targetLane, forceSkipArc = false) {
    if (state === 'TITLE') {
      startGame();
      return;
    }
    if (state === 'GAMEOVER') {
      if (gameoverTimer > 0.25) startGame();
      return;
    }
    if (state !== 'PLAYING') return;
    if (targetLane < 0 || targetLane > 2) return;

    if (ball.inAir) {
      // Zero-drop input buffer: queues next pass for the exact catch frame!
      if (targetLane !== ball.toLane) {
        ball.bufferedTarget = targetLane;
        ball.bufferedSkip = forceSkipArc;
        touchPulse[targetLane] = 0.14;
      }
      return;
    }

    executePass(targetLane, forceSkipArc);
  }

  function passStep(dir) {
    if (state === 'TITLE' || state === 'GAMEOVER') {
      if (state === 'TITLE' || gameoverTimer > 0.25) startGame();
      return;
    }
    if (state !== 'PLAYING') return;
    const baseLane = ball.inAir ? ball.toLane : ball.lane;
    const target = baseLane + dir;
    if (target < 0 || target > 2) {
      sfx.bump();
      return;
    }
    requestPassToLane(target, false);
  }

  function skipPassStep(dir) {
    if (state === 'TITLE' || state === 'GAMEOVER') {
      if (state === 'TITLE' || gameoverTimer > 0.25) startGame();
      return;
    }
    if (state !== 'PLAYING') return;
    const baseLane = ball.inAir ? ball.toLane : ball.lane;
    let target;
    if (dir < 0) {
      target = baseLane === 2 ? 0 : baseLane === 1 ? 0 : 2;
    } else {
      target = baseLane === 0 ? 2 : baseLane === 1 ? 2 : 0;
    }
    requestPassToLane(target, true);
  }

  // -------------------------------------------------------------------------
  // 12. IMPACT / END-OF-RUN HANDLERS
  // -------------------------------------------------------------------------
  function triggerGameOver(reason, lane) {
    if (state !== 'PLAYING') return;
    endReason = reason;
    state = 'GAMEOVER';
    gameoverTimer = 0;
    hitstop = 0.11;
    triggerShake(4, 0.36);
    triggerFlash(8, 0.08);
    isNewBest = saveHighScore(score);

    const cx = LANE_X[lane];
    spawnParticles(cx, PLAYER_Y, 22, [8, 9, 10, 7], 25, 95, 0.25, 0.65, 2);
    spawnRing(cx, PLAYER_Y, 3, 24, 8, 0.35);

    // Pop ball loose into dramatic tumble
    ball.loose = true;
    ball.inAir = false;
    ball.looseX = cx;
    ball.looseY = PLAYER_Y;
    ball.looseZ = 4;
    ball.looseVx = (lane === 1 ? (Math.random() < 0.5 ? -1 : 1) : lane === 0 ? 1 : -1) * 34;
    ball.looseVy = -26;
    ball.looseVz = 62;

    if (reason === 'TURNOVER!') sfx.turnover();
    else sfx.tackle();

    emitState();
  }

  function handleBallLanding() {
    const landLane = ball.toLane;
    ball.inAir = false;
    ball.lane = landLane;
    ball.x = LANE_X[landLane];
    ball.y = PLAYER_Y;
    ball.z = 0;
    ball.trail = [];

    if (state === 'TITLE') {
      attackers[landLane].catchFlash = 0.14;
      spawnRing(LANE_X[landLane], PLAYER_Y, 2, 11, 10, 0.2);
      if (ball.bufferedTarget >= 0) {
        executePass(ball.bufferedTarget, ball.bufferedSkip);
      }
      return;
    }

    // Checked ONLY upon landing: if target lane is covered -> TURNOVER!
    const coverDef = isLaneCovered(landLane);
    if (coverDef) {
      triggerGameOver('TURNOVER!', landLane);
      return;
    }

    // Clean catch!
    attackers[landLane].catchFlash = 0.18;
    const cx = LANE_X[landLane];

    // Check high skip-pass over an active mid-lane defender
    if (ball.jumpedDefender) {
      skipCount++;
      const sp = addScore(40, true);
      spawnPopup(`SKIP +${sp}`, cx, PLAYER_Y - 26, 10, 0, 0.72);
      spawnParticles(LANE_X[1], PLAYER_Y - 12, 10, [10, 7, 9], 20, 62, 0.18, 0.36, 1);
      sfx.skipBonus();
    }

    // Check Tight-Pass / Slipstream Wake window right behind a passing defender!
    const wake = findBestWakeDefender(landLane);
    if (wake) {
      wake.def.wakeAwarded = true;
      closeCount++;
      if (wake.dist <= 11) {
        // Razor-close CLUTCH catch!
        const pts = addScore(100, true);
        hitstop = 0.045;
        triggerShake(2, 0.12);
        spawnPopup(`CLUTCH +${pts}`, cx, PLAYER_Y - 17, 10, 0, 0.85);
        spawnRing(cx, PLAYER_Y, 3, 20, 10, 0.28);
        spawnParticles(cx, PLAYER_Y, 14, [10, 7, 9, 11], 24, 70, 0.2, 0.44, 1);
        sfx.clutch(combo);
      } else {
        // Tight CLOSE catch behind passing defender
        const pts = addScore(50, true);
        hitstop = 0.025;
        spawnPopup(`CLOSE +${pts}`, cx, PLAYER_Y - 16, 11, 0, 0.72);
        spawnRing(cx, PLAYER_Y, 3, 15, 11, 0.24);
        spawnParticles(cx, PLAYER_Y, 9, [11, 10, 7], 16, 52, 0.16, 0.34, 1);
        sfx.close(combo);
      }
    } else if (!ball.jumpedDefender) {
      // Crisp standard catch
      addScore(10, false);
      spawnRing(cx, PLAYER_Y, 2, 9, 7, 0.15);
      sfx.catch();
    }

    // Execute buffered next pass with ZERO cooldown!
    if (ball.bufferedTarget >= 0 && ball.bufferedTarget !== ball.lane) {
      const nextT = ball.bufferedTarget;
      const nextSkip = ball.bufferedSkip;
      executePass(nextT, nextSkip);
    }
  }

  // -------------------------------------------------------------------------
  // 13. ATTRACT-MODE AI FOR LIVE ANIMATED TITLE SCREEN
  // -------------------------------------------------------------------------
  function updateDemoAI(dt) {
    demoThinkTimer -= dt;
    if (demoThinkTimer > 0 || ball.inAir) return;

    const myLane = ball.lane;
    // Check if a defender is bearing down on our current lane
    let danger = false;
    for (const d of defenders) {
      if (d.lane === myLane && d.y > 42 && d.y < PLAYER_Y + 4) {
        danger = true;
        break;
      }
    }

    if (danger) {
      // Pick safest open lane
      const candidates = [0, 1, 2].filter((l) => l !== myLane);
      let best = candidates[0];
      let bestClear = -999;
      for (const l of candidates) {
        let minDist = 999;
        for (const d of defenders) {
          if (d.lane === l && d.y < PLAYER_Y + 12) {
            minDist = Math.min(minDist, PLAYER_Y - d.y);
          }
        }
        if (minDist > bestClear) {
          bestClear = minDist;
          best = l;
        }
      }
      executePass(best, Math.abs(best - myLane) === 2);
      demoThinkTimer = 0.25;
    } else if (Math.random() < 0.03) {
      const others = [0, 1, 2].filter((l) => l !== myLane && !isLaneCovered(l));
      if (others.length) {
        const pick = others[(Math.random() * others.length) | 0];
        executePass(pick, Math.abs(pick - myLane) === 2);
        demoThinkTimer = 0.8;
      }
    }
  }

  // -------------------------------------------------------------------------
  // 14. MAIN SIMULATION UPDATE
  // -------------------------------------------------------------------------
  function update(dt) {
    time += dt;

    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
      if (shakeTimer === 0) shakeMag = 0;
    }
    if (flashTimer > 0) {
      flashTimer = Math.max(0, flashTimer - dt);
      if (flashTimer === 0) flashBg = -1;
    }
    for (let i = 0; i < 3; i++) {
      if (touchPulse[i] > 0) touchPulse[i] = Math.max(0, touchPulse[i] - dt);
    }

    if (state === 'PAUSED') return;

    if (hitstop > 0) {
      hitstop = Math.max(0, hitstop - dt);
      return;
    }

    // Update particles/rings/popups even on Game Over so bursts finish crisply
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.t += dt;
      r.r = r.maxR * (r.t / r.dur);
      if (r.t >= r.dur) rings.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.t += dt;
      pop.y += pop.vy * dt;
      pop.vy *= 0.92;
      if (pop.t >= pop.dur) popups.splice(i, 1);
    }

    if (state === 'GAMEOVER') {
      gameoverTimer += dt;
      if (ball.loose) {
        ball.looseX += ball.looseVx * dt;
        ball.looseY += ball.looseVy * dt;
        ball.looseVz -= 210 * dt;
        ball.looseZ += ball.looseVz * dt;
        ball.spin += dt * 18;
        if (ball.looseZ < 0) {
          ball.looseZ = 0;
          ball.looseVz = -ball.looseVz * 0.45;
          ball.looseVx *= 0.65;
          ball.looseVy *= 0.65;
        }
      }
      return;
    }

    const runSpd = state === 'TITLE' ? 40 : getRunSpeed();
    scrollY += runSpd * dt;

    // Step upbeat chiptune groove
    stepMusic(dt, getSpeedFactor());

    // Distance & Try Line scoring milestones
    if (state === 'PLAYING') {
      meters += runSpd * dt * 0.24;
      if (meters >= nextTryMeter) {
        nextTryMeter += 100;
        triesCount++;
        tryBannerY = -14;
        tryFlashTimer = 1.4;
        const pts = addScore(200, true);
        spawnPopup(`TRY! +${pts}`, 64, 52, 10, 0, 1.15);
        spawnParticles(64, 38, 28, [8, 10, 11, 12, 7], 20, 88, 0.35, 0.9, 2);
        triggerShake(2, 0.2);
        sfx.tryScore();
      }
      if (tryBannerY > -900) {
        tryBannerY += runSpd * dt;
        if (tryBannerY > H + 24) tryBannerY = -999;
      }
      if (tryFlashTimer > 0) tryFlashTimer = Math.max(0, tryFlashTimer - dt);

      // Combo decay timer
      if (combo > 1) {
        comboTimer -= dt;
        if (comboTimer <= 0) {
          combo = 1;
          comboTimer = 0;
        }
      }
    }

    // Spawn waves
    nextWaveTimer -= dt;
    if (nextWaveTimer <= 0) {
      spawnWave();
    }

    // Update telegraphs
    for (let i = telegraphs.length - 1; i >= 0; i--) {
      telegraphs[i].t += dt;
      if (telegraphs[i].t >= telegraphs[i].dur) telegraphs.splice(i, 1);
    }

    // Move oncoming defenders straight down their lanes (NO steering!)
    for (let i = defenders.length - 1; i >= 0; i--) {
      const d = defenders[i];
      d.y += d.speed * dt;
      d.stride += dt * (d.speed * 0.28);
      if (d.diveFlash > 0) d.diveFlash = Math.max(0, d.diveFlash - dt);

      // Subtle grass dust puff behind sprinters
      if (d.type === 'fast' && particles.length < 240 && Math.random() < dt * 16 && d.y > HUD_TOP && d.y < HUD_BOT) {
        particles.push({
          x: d.x + (Math.random() * 6 - 3),
          y: d.y - 6,
          vx: 0,
          vy: -12,
          life: 0.14,
          maxLife: 0.14,
          col: 11,
          size: 1,
        });
      }

      // Check when defender passes below attacker line
      if (!d.passedPlayer && d.y > PLAYER_Y + d.coverBot) {
        d.passedPlayer = true;
        d.wakeTimer = 0.45;
        if (state === 'PLAYING' && !d.dodgedByOffload && d.lane !== ball.lane) {
          // Small rhythm survival score when wave clears past
          score += 5;
        }
      }
      if (d.wakeTimer > 0) d.wakeTimer = Math.max(0, d.wakeTimer - dt);

      // Tackle check: ONLY applies to ball carrier while NOT mid-air!
      if (
        state === 'PLAYING' &&
        !ball.inAir &&
        d.lane === ball.lane &&
        d.y >= PLAYER_Y - d.coverTop &&
        d.y <= PLAYER_Y + d.coverBot
      ) {
        triggerGameOver('TACKLED!', ball.lane);
        return;
      }

      if (d.y > H + 24) {
        defenders.splice(i, 1);
      }
    }

    // Update attackers & off-ball lane yielding logic
    for (let i = 0; i < 3; i++) {
      const a = attackers[i];
      a.stridePhase += dt * (runSpd * 0.24);
      if (a.catchFlash > 0) a.catchFlash = Math.max(0, a.catchFlash - dt);

      // Tiny cleat turf kick-up
      if (particles.length < 240 && Math.random() < dt * 5.5) {
        particles.push({
          x: a.x + a.offsetX + (Math.random() * 6 - 3),
          y: a.y + 6,
          vx: Math.random() * 8 - 4,
          vy: runSpd * 0.45,
          life: 0.15,
          maxLife: 0.15,
          col: Math.random() < 0.35 ? 4 : 11,
          size: 1,
        });
      }

      const isCarrierOrTarget =
        (!ball.inAir && ball.lane === i) || (ball.inAir && ball.toLane === i && ball.t > 0.72);

      // Off-ball attackers yield when a defender occupies or approaches their lane!
      let threat = null;
      if (!isCarrierOrTarget) {
        for (const d of defenders) {
          if (d.lane !== i) continue;
          if (d.y >= PLAYER_Y - 32 && d.y <= PLAYER_Y + d.coverBot) {
            threat = d;
            break;
          }
        }
      }

      let targetOff = 0;
      if (threat) {
        a.yielding = true;
        // Sidestep cleanly toward outer shoulder (or away from ball carrier if center lane)
        if (i === 0) targetOff = -10;
        else if (i === 2) targetOff = 10;
        else targetOff = ball.lane === 0 ? 10 : -10;
      } else {
        a.yielding = false;
      }

      const lerpRate = Math.min(1, dt * 18);
      a.offsetX += (targetOff - a.offsetX) * lerpRate;
    }

    // Update ball flight arc (immune to mid-air tackles!)
    if (ball.inAir) {
      ball.t += dt / ball.dur;
      ball.spin += dt * (ball.isSkip ? 26 : 19);
      const p = Math.min(1, ball.t);
      const x0 = LANE_X[ball.fromLane];
      const x1 = LANE_X[ball.toLane];
      ball.x = x0 + (x1 - x0) * p;
      ball.y = PLAYER_Y;
      ball.z = 4 * ball.peakZ * p * (1 - p);

      ball.trail.push({ x: ball.x, y: ball.y - ball.z, z: ball.z });
      if (ball.trail.length > 6) ball.trail.shift();

      if (ball.t >= 1) {
        handleBallLanding();
      }
    } else {
      ball.x = LANE_X[ball.lane] + attackers[ball.lane].offsetX;
      ball.y = PLAYER_Y;
      ball.z = 0;
      ball.trail = [];
    }

    if (state === 'TITLE') {
      updateDemoAI(dt);
    }
  }

  // -------------------------------------------------------------------------
  // 15. RENDERING — 100% STRICT PICO-8 128x128 ZERO-ALPHA FRAMEBUFFER
  // -------------------------------------------------------------------------
  function drawPitch() {
    // Base mowed dark green pitch
    rectfill(PITCH_L, HUD_TOP, PITCH_R - PITCH_L, HUD_BOT - HUD_TOP + 2, 3);

    // Scrolling mowed horizontal stripes using pure pixel dithering (NO alpha!)
    const stripeH = 16;
    const off = Math.floor(scrollY) % (stripeH * 2);
    for (let y = HUD_TOP - stripeH * 2 + off; y < HUD_BOT + 4; y += stripeH * 2) {
      const sy = Math.max(HUD_TOP, y);
      const ey = Math.min(HUD_BOT + 2, y + stripeH);
      if (ey > sy) {
        ditherRect(PITCH_L, sy, PITCH_R - PITCH_L, ey - sy, 11, 2);
      }
    }

    // Subtle crisp yardage horizontal lines (10m markers)
    const yStep = 32;
    const yOff = Math.floor(scrollY) % yStep;
    for (let y = HUD_TOP + yOff; y < HUD_BOT; y += yStep) {
      for (let x = PITCH_L + 2; x < PITCH_R - 2; x += 2) {
        pset(x, y, 7);
      }
    }

    // Scrolling painted TRY ZONE banner every 100m milestone!
    if (tryBannerY > -20 && tryBannerY < H + 20) {
      const ty = Math.floor(tryBannerY);
      rectfill(PITCH_L, ty, PITCH_R - PITCH_L, 12, 10);
      for (let x = PITCH_L; x < PITCH_R; x += 4) {
        rectfill(x, ty, 2, 2, 7);
        rectfill(x + 2, ty + 10, 2, 2, 7);
      }
      printCenter('TRY LINE', ty + 4, 1, -1, 1);
    }

    // Lane hover/touch feedback rail
    for (let i = 0; i < 3; i++) {
      const [bl, br] = LANE_BOUNDS[i];
      if (touchPulse[i] > 0) {
        ditherRect(bl + 1, PLAYER_Y - 12, br - bl - 2, 22, 10, 2);
      } else if (hoverLane === i && state === 'PLAYING' && ball.lane !== i) {
        // Subtle crisp corner ticks showing clickable pass target
        rectfill(bl + 2, PLAYER_Y - 10, 3, 1, 10);
        rectfill(bl + 2, PLAYER_Y - 10, 1, 3, 10);
        rectfill(br - 5, PLAYER_Y - 10, 3, 1, 10);
        rectfill(br - 3, PLAYER_Y - 10, 1, 3, 10);
        rectfill(bl + 2, PLAYER_Y + 9, 3, 1, 10);
        rectfill(bl + 2, PLAYER_Y + 7, 1, 3, 10);
        rectfill(br - 5, PLAYER_Y + 9, 3, 1, 10);
        rectfill(br - 3, PLAYER_Y + 7, 1, 3, 10);
      }
    }

    // Crisp dashed vertical lane divider lines
    const divOff = Math.floor(scrollY) % 8;
    for (const dx of LANE_DIV) {
      for (let y = HUD_TOP - 8 + divOff; y < HUD_BOT; y += 8) {
        rectfill(dx, Math.max(HUD_TOP, y), 1, Math.min(4, HUD_BOT - y), 7);
      }
    }

    // Solid white touchlines
    rectfill(PITCH_L, HUD_TOP, 2, HUD_BOT - HUD_TOP + 2, 7);
    rectfill(PITCH_R - 2, HUD_TOP, 2, HUD_BOT - HUD_TOP + 2, 7);

    // Subtle receiver line across the 3 attackers
    for (let x = PITCH_L + 3; x < PITCH_R - 3; x += 3) {
      pset(x, PLAYER_Y + 5, 6);
    }

    // Stadium sidelines & animated pixel crowd
    rectfill(0, HUD_TOP, PITCH_L, HUD_BOT - HUD_TOP + 2, 1);
    rectfill(PITCH_R, HUD_TOP, W - PITCH_R, HUD_BOT - HUD_TOP + 2, 1);

    // Scrolling ad-board rim strips
    const boardOff = Math.floor(scrollY) % 16;
    for (let y = HUD_TOP - 16 + boardOff; y < HUD_BOT + 4; y += 16) {
      const cA = ((Math.floor((y - boardOff) / 16)) & 1) === 0 ? 8 : 10;
      rectfill(PITCH_L - 2, y, 2, 12, cA);
      rectfill(PITCH_L - 2, y + 12, 2, 4, 7);
      rectfill(PITCH_R, y, 2, 12, cA);
      rectfill(PITCH_R, y + 12, 2, 4, 7);
    }

    // Bouncing crowd spectators
    const excite = tryFlashTimer > 0 ? 2 : 1;
    const cOff = Math.floor(scrollY * 0.5) % 10;
    for (const sp of crowd) {
      const baseY = HUD_TOP + ((sp.slot * 6 + cOff) % (HUD_BOT - HUD_TOP));
      const bounce = Math.round(Math.sin(time * (6 + excite * 6) + sp.phase)) > 0 ? -1 : 0;
      const sx = sp.side === 0 ? 2 + ((sp.slot & 1) * 4) : PITCH_R + 3 + ((sp.slot & 1) * 4);
      const sy = baseY + bounce;
      if (sy < HUD_TOP || sy > HUD_BOT - 3) continue;
      // tiny crowd person (2x3)
      rectfill(sx, sy + 1, 3, 2, sp.col);
      rectfill(sx + 1, sy, 1, 1, sp.hat ? 7 : 15);
    }
  }

  function drawSlipstreamWakes() {
    // Visual golden slipstream zone behind recently passed defenders so player discovers tight-pass combos!
    for (const d of defenders) {
      if (d.wakeAwarded) continue;
      const behind = d.y - (PLAYER_Y + d.coverBot);
      if (behind > 0 && behind <= 24) {
        const isClutch = behind <= 11;
        const c = isClutch ? 10 : 11;
        const lx = LANE_X[d.lane];
        // Crisp pixel target bracket flashing right at the receiver feet
        if (((Math.floor(time * 24)) & 1) === 0 || isClutch) {
          rectfill(lx - 10, PLAYER_Y - 1, 2, 1, c);
          rectfill(lx + 9, PLAYER_Y - 1, 2, 1, c);
          rectfill(lx - 9, PLAYER_Y + 7, 19, 1, c);
          if (isClutch) {
            pset(lx - 8, PLAYER_Y + 5, 7);
            pset(lx + 8, PLAYER_Y + 5, 7);
          }
        }
      }
    }
  }

  function drawDefenders() {
    // Draw telegraphs at top edge of pitch
    for (const tg of telegraphs) {
      const tx = LANE_X[tg.lane];
      const blink = ((Math.floor(time * 20)) & 1) === 0;
      const c = tg.type === 'fast' ? 9 : tg.type === 'heavy' ? 10 : 8;
      rectfill(tx - 5, HUD_TOP + 1, 11, 7, 0);
      rect(tx - 5, HUD_TOP + 1, 11, 7, blink ? c : 7);
      print(tg.type === 'fast' ? '!' : 'V', tx - 1, HUD_TOP + 2, blink ? 7 : c, -1, 1);
    }

    // Sort by Y for authentic overlap depth
    const sorted = defenders.slice().sort((a, b) => a.y - b.y);
    for (const d of sorted) {
      if (d.y < HUD_TOP - 10 || d.y > H + 10) continue;

      // Ground danger shadow beneath defender
      const inDangerBand = d.y >= PLAYER_Y - d.coverTop && d.y <= PLAYER_Y + d.coverBot;
      ellipfill(
        d.x,
        d.y + 6,
        d.type === 'heavy' ? 6 : 5,
        2,
        inDangerBand ? 8 : 0,
        inDangerBand ? 0 : 1
      );

      // Subtle red tackle-zone bar when defender is actively covering a lane
      if (inDangerBand) {
        const [bl, br] = LANE_BOUNDS[d.lane];
        rectfill(bl + 3, PLAYER_Y + 7, br - bl - 6, 1, 8);
      }

      const frameB = Math.floor(d.stride) & 1;
      let spr;
      if (d.type === 'heavy') spr = frameB ? DEF_HVY_B : DEF_HVY_A;
      else if (d.type === 'fast') spr = frameB ? DEF_SPD_B : DEF_SPD_A;
      else spr = frameB ? DEF_STD_B : DEF_STD_A;

      const lungeY = d.diveFlash > 0 ? 3 : 0;
      drawSprite(spr, d.x, d.y + lungeY);

      // White flash ring on missed offload tackle
      if (d.diveFlash > 0) {
        print('!', d.x - 1, d.y - 12, 10, 0, 1);
      }
    }
  }

  function drawAttackers() {
    for (let i = 0; i < 3; i++) {
      const a = attackers[i];
      const ax = Math.round(a.x + a.offsetX);
      const ay = Math.round(a.y);
      const isCarrier = !ball.inAir && !ball.loose && ball.lane === i;
      const isTarget = ball.inAir && ball.toLane === i;

      // Crisp ground shadow
      ellipfill(ax, ay + 6, 5, 2, 0, 1);

      // Carrier highlight ring + blinking yellow chevron
      if (isCarrier) {
        ellipfill(ax, ay + 6, 7, 2, 10, 0);
        const bob = ((Math.floor(time * 8)) & 1) === 0 ? 0 : 1;
        pset(ax, ay + 12 + bob, 10);
        rectfill(ax - 1, ay + 13 + bob, 3, 1, 10);
        rectfill(ax - 2, ay + 14 + bob, 5, 1, 10);
      } else if (isTarget) {
        // Landing target bullseye ring
        circ(ax, ay + 2, 6 + Math.round((1 - Math.min(1, ball.t)) * 4), 10);
      } else if (a.yielding) {
        // Subtle "YIELD" lane-step indicator (clear non-color-only affordance!)
        const arrowX = ax < a.x ? ax - 7 : ax + 7;
        pset(arrowX, ay, 6);
      }

      // Catch burst flash ring
      const frameB = Math.floor(a.stridePhase) & 1;
      const spr = frameB ? ATK_B : ATK_A;
      let remap = null;
      if (a.yielding) {
        remap = ATK_YIELD_REMAP;
      } else if (a.catchFlash > 0.08) {
        remap = { 12: 10, 7: 7 };
      }

      drawSprite(spr, ax, ay + (a.yielding ? 1 : 0), false, remap);

      // Tucked oval ball under carrier arm
      if (isCarrier) {
        drawSprite(BALL_CARRY, ax + 5, ay + 1);
      }
    }
  }

  function drawBall() {
    if (ball.loose) {
      ellipfill(ball.looseX, ball.looseY + 5, 4, 2, 0, 1);
      const fr = BALL_FRAMES[Math.floor(ball.spin) & 3];
      drawSprite(fr, ball.looseX, ball.looseY - ball.looseZ);
      return;
    }

    if (!ball.inAir) return;

    // Crisp pixel arc ground shadow (zero alpha!)
    const shadowR = ball.z > 14 ? 2 : 3;
    ellipfill(ball.x, ball.y + 4, shadowR, 1, 0, 1);

    // Dotted arc trail for skip-passes and snappy throws
    for (let i = 0; i < ball.trail.length; i++) {
      const tr = ball.trail[i];
      if ((i & 1) === 0 || ball.isSkip) {
        const tc = ball.isSkip ? (i >= 4 ? 7 : 10) : 7;
        pset(tr.x, tr.y, tc);
        if (ball.isSkip && i >= 3) pset(tr.x + 1, tr.y, 9);
      }
    }

    // Highlight halo on soaring skip-pass over a defender
    const bx = Math.round(ball.x);
    const by = Math.round(ball.y - ball.z);
    if (ball.jumpedDefender) {
      circfill(bx, by, 4, 10);
    }

    const frame = BALL_FRAMES[Math.floor(ball.spin) & 3];
    drawSprite(frame, bx, by);
  }

  function drawFX() {
    for (const r of rings) {
      circ(r.x, r.y, Math.max(1, Math.round(r.r)), r.col);
    }
    for (const p of particles) {
      rectfill(p.x, p.y, p.size, p.size, p.col);
    }
    for (const pop of popups) {
      const c = pop.t < 0.08 ? 7 : pop.col;
      const w = textWidth(pop.text, 1);
      printOutlined(pop.text, pop.x - w / 2, pop.y, c, pop.outCol, 1);
    }
  }

  function drawHUD() {
    // Solid top bar
    rectfill(0, 0, W, HUD_TOP, 0);
    rectfill(0, HUD_TOP - 1, W, 1, 1);

    // Score (left)
    const scStr = String(score).padStart(5, '0');
    print('SC', 3, 3, 6, -1, 1);
    print(scStr, 13, 3, 7, -1, 1);

    // Combo multiplier badge (center)
    const multStr = `X${combo}`;
    const multCol = combo >= 5 ? 10 : combo >= 3 ? 9 : combo >= 2 ? 11 : 5;
    printCenter(multStr, 2, multCol, -1, 1);
    // Tiny combo decay bar right below multiplier
    if (combo > 1) {
      const bw = 18;
      const fill = Math.max(1, Math.round((comboTimer / COMBO_MAX_TIME) * bw));
      rectfill(55, 9, bw, 2, 1);
      rectfill(55, 9, fill, 2, multCol);
    }

    // High score (right)
    const hiVal = Math.max(highScore, score);
    const hiStr = String(hiVal).padStart(5, '0');
    print('HI', 95, 3, 6, -1, 1);
    print(hiStr, 105, 3, score >= highScore && score > 0 ? 10 : 7, -1, 1);

    // Solid bottom strip with lane touch buttons & yardage meter
    rectfill(0, HUD_BOT, W, H - HUD_BOT, 0);
    rectfill(0, HUD_BOT, W, 1, 1);

    const labels = ['A', 'Q/E', 'D'];
    for (let i = 0; i < 3; i++) {
      const lx = LANE_X[i];
      const active =
        (!ball.inAir && ball.lane === i) || (ball.inAir && ball.toLane === i);
      const pulsed = touchPulse[i] > 0;
      const bx = lx - 10;
      const by = HUD_BOT + 2;
      rectfill(bx, by, 20, 8, pulsed ? 10 : active ? 12 : 1);
      rect(bx, by, 20, 8, active || pulsed ? 7 : 5);
      const tw = textWidth(labels[i], 1);
      print(labels[i], lx - tw / 2, by + 2, pulsed ? 0 : active ? 0 : 6, -1, 1);
    }

    // Tiny meters run indicator on far left/right of bottom bar
    const mStr = `${Math.floor(meters)}M`;
    print(mStr, 1, HUD_BOT + 4, 11, -1, 1);
    const nextDist = Math.max(0, Math.ceil(nextTryMeter - meters));
    print(`${nextDist}`, W - textWidth(String(nextDist), 1) - 1, HUD_BOT + 4, 10, -1, 1);
  }

  function drawTitleOverlay() {
    // Clean solid PICO-8 style banner box in upper sky (no alpha!)
    rectfill(14, 21, 100, 31, 0);
    rect(14, 21, 100, 31, 7);
    rect(15, 22, 98, 29, 8);

    // Big double-scale pixel title: TRY BLITZ
    printCenterOutlined('TRY BLITZ', 26, 10, 0, 2);
    printCenter('ARCADE RUGBY', 41, 12, 0, 1);

    // Compact legend card
    rectfill(22, 57, 84, 19, 0);
    rect(22, 57, 84, 19, 1);
    printCenter('TAP LANE / A D', 60, 7, -1, 1);
    printCenter('Q E : SKIP PASS', 68, 10, -1, 1);

    // Blinking Start CTA
    if (((Math.floor(time * 2.8)) & 1) === 0) {
      rectfill(32, 117, 64, 10, 8);
      rect(32, 117, 64, 10, 7);
      printCenter('PLAY GAME', 119, 10, -1, 1);
    } else {
      rectfill(32, 117, 64, 10, 10);
      rect(32, 117, 64, 10, 0);
      printCenter('PLAY GAME', 119, 0, -1, 1);
    }
  }

  function drawPauseOverlay() {
    rectfill(28, 48, 72, 29, 0);
    rect(28, 48, 72, 29, 7);
    rect(29, 49, 70, 27, 12);
    printCenterOutlined('PAUSED', 54, 10, 0, 1);
    printCenter('P / TAP RESUME', 65, 7, -1, 1);
  }

  function drawGameOverOverlay() {
    rectfill(16, 22, 96, 80, 0);
    rect(16, 22, 96, 80, 7);
    rect(17, 23, 94, 78, 8);

    printCenterOutlined(endReason || 'TURNOVER!', 29, 8, 0, 1);
    rectfill(22, 37, 84, 1, 5);

    // Tabular stats rows
    print('SCORE', 24, 42, 6, -1, 1);
    const sc = String(score).padStart(5, '0');
    print(sc, 104 - textWidth(sc, 1), 42, 7, -1, 1);

    print('BEST', 24, 50, isNewBest ? 10 : 6, -1, 1);
    const bs = String(highScore).padStart(5, '0');
    print(bs, 104 - textWidth(bs, 1), 50, isNewBest ? 10 : 7, -1, 1);

    print('DIST', 24, 58, 6, -1, 1);
    const dm = `${Math.floor(meters)}M`;
    print(dm, 104 - textWidth(dm, 1), 58, 11, -1, 1);

    print('TIGHT', 24, 66, 6, -1, 1);
    const cl = String(closeCount);
    print(cl, 104 - textWidth(cl, 1), 66, 10, -1, 1);

    print('MAX X', 24, 74, 6, -1, 1);
    const mx = `X${maxCombo}`;
    print(mx, 104 - textWidth(mx, 1), 74, 9, -1, 1);

    if (isNewBest && (((Math.floor(time * 5)) & 1) === 0)) {
      printCenter('NEW RECORD!', 83, 10, -1, 1);
    }

    const blink = ((Math.floor(time * 3.2)) & 1) === 0;
    rectfill(26, 90, 76, 9, blink ? 10 : 8);
    printCenter('TAP TO RETRY', 92, blink ? 0 : 7, -1, 1);
  }

  function render() {
    if (flashBg >= 0) {
      rectfill(0, 0, W, H, flashBg);
    } else {
      drawPitch();
      drawSlipstreamWakes();
      drawDefenders();
      drawAttackers();
      drawBall();
      drawFX();
      drawHUD();

      if (state === 'TITLE') drawTitleOverlay();
      else if (state === 'PAUSED') drawPauseOverlay();
      else if (state === 'GAMEOVER') drawGameOverOverlay();
    }

    // Single putImageData blit (ZERO Canvas2D command buffer bloat!)
    if (!ctx || !imgData || !outImgData) return;
    let sx = 0;
    let sy = 0;
    if (shakeTimer > 0 && shakeMag > 0) {
      sx = Math.round((Math.random() * 2 - 1) * shakeMag);
      sy = Math.round((Math.random() * 2 - 1) * shakeMag);
    }
    if (sx === 0 && sy === 0) {
      ctx.putImageData(imgData, 0, 0);
    } else {
      const black = PAL32[0];
      outPixels.fill(black);
      const yStart = Math.max(0, sy);
      const yEnd = Math.min(H, H + sy);
      const xStart = Math.max(0, sx);
      const xEnd = Math.min(W, W + sx);
      for (let y = yStart; y < yEnd; y++) {
        const srcRow = (y - sy) * W;
        const dstRow = y * W;
        for (let x = xStart; x < xEnd; x++) {
          outPixels[dstRow + x] = pixels[srcRow + (x - sx)];
        }
      }
      ctx.putImageData(outImgData, 0, 0);
    }
  }

  // -------------------------------------------------------------------------
  // 16. INPUT HANDLERS (KEYBOARD + TOUCH / POINTER LANE TAPPING)
  // -------------------------------------------------------------------------
  function pointerToVirtual(e) {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    return { x, y };
  }

  function xToLane(vx) {
    if (vx < 48) return 0;
    if (vx < 80) return 1;
    return 2;
  }

  function onPointerDown(e) {
    ensureAudio();
    canvas.focus({ preventScroll: true });
    const pt = pointerToVirtual(e);
    if (state === 'PAUSED') {
      togglePause();
      return;
    }
    if (state === 'TITLE') {
      startGame();
      return;
    }
    if (state === 'GAMEOVER') {
      if (gameoverTimer > 0.25) startGame();
      return;
    }
    const lane = xToLane(pt.x);
    requestPassToLane(lane, Math.abs(lane - (ball.inAir ? ball.toLane : ball.lane)) === 2);
  }

  function onPointerMove(e) {
    const pt = pointerToVirtual(e);
    if (pt.x >= 0 && pt.x <= W && pt.y >= HUD_TOP && pt.y <= H) {
      hoverLane = xToLane(pt.x);
    } else {
      hoverLane = -1;
    }
  }

  function onPointerLeave() {
    hoverLane = -1;
  }

  function onKeyDown(e) {
    if (e.repeat || !e.key) return;
    const k = e.key.toLowerCase();

    if (k === 'arrowleft' || k === 'arrowright' || k === ' ') {
      e.preventDefault();
    }

    ensureAudio();

    if (k === 'c' && typeof options.onToggleCrt === 'function') {
      options.onToggleCrt();
      sfx.uiClick();
      return;
    }
    if (k === 'm') {
      toggleSound();
      return;
    }
    if (k === 'p' || k === 'escape') {
      if (state === 'PLAYING' || state === 'PAUSED') togglePause();
      return;
    }
    if (k === 'r') {
      startGame();
      return;
    }

    if (k === ' ' || k === 'enter') {
      if (state === 'TITLE') startGame();
      else if (state === 'GAMEOVER' && gameoverTimer > 0.2) startGame();
      else if (state === 'PAUSED') togglePause();
      return;
    }

    if (k === 'a' || k === 'arrowleft') {
      passStep(-1);
    } else if (k === 'd' || k === 'arrowright') {
      passStep(1);
    } else if (k === 'q') {
      skipPassStep(-1);
    } else if (k === 'e') {
      skipPassStep(1);
    } else if (k === '1') {
      requestPassToLane(0, false);
    } else if (k === '2') {
      requestPassToLane(1, false);
    } else if (k === '3') {
      requestPassToLane(2, false);
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('keydown', onKeyDown, { passive: false });

  // -------------------------------------------------------------------------
  // 17. FIXED-TIMESTEP ANIMATION LOOP
  // -------------------------------------------------------------------------
  let rafId = 0;
  let lastTs = 0;

  resetMatch('TITLE');

  function loop(ts) {
    if (destroyed) return;
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    // Clamp dt for tab-switch & clock-skew safety
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    else if (dt > 0.05) dt = 0.05;
    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  rafId = requestAnimationFrame(loop);

  return {
    startGame,
    togglePause,
    toggleSound,
    isSoundEnabled: () => soundEnabled,
    getState: () => state,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      for (const id of pendingTimers) {
        clearTimeout(id);
      }
      pendingTimers.clear();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('keydown', onKeyDown);
      if (audioCtx && audioCtx.close) {
        audioCtx.close().catch(() => {});
      }
      audioCtx = null;
      noiseBuf = null;
    },
  };
}
