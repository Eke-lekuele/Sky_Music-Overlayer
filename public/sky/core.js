(function (root) {
  // Every array is indexed by note: 0..14 = A1..A5, B1..B5, C1..C5 (C4 .. C6 in C major).
  // Percussion instruments use only notes 0..7 (the same first eight keys, same shapes).
  const SHAPES = [
    'both',
    'diamond',
    'circle',
    'diamond',
    'circle',
    'circle',
    'diamond',
    'both',
    'diamond',
    'circle',
    'circle',
    'diamond',
    'circle',
    'diamond',
    'both',
  ];
  const NOTE_NAMES = [
    'A1',
    'A2',
    'A3',
    'A4',
    'A5',
    'B1',
    'B2',
    'B3',
    'B4',
    'B5',
    'C1',
    'C2',
    'C3',
    'C4',
    'C5',
  ];
  // Button glyph ids: LT RT LB RB A B X Y dU dD dL dR, sticks LL LR LU LD / RL RR RU RD
  const LAYOUTS = {
    xbox: ['LT', 'RT', 'dD', 'A', 'dL', 'X', 'dU', 'Y', 'dR', 'B', 'LB', 'RB', 'LL', 'RL', 'LR'],
    xbox2: ['dD', 'dL', 'dU', 'LD', 'LL', 'LB', 'LT', 'RT', 'RB', 'Y', 'A', 'B', 'RU', 'RR', 'RD'],
    kb1: ['Y', 'U', 'I', 'O', 'P', 'H', 'J', 'K', 'L', 'ñ', 'N', 'M', ',', '.', '-'],
    // 8-note percussion grids, row-major, matching the in-game screenshots.
    xboxP: ['dU', 'Y', 'dL', 'X', 'dD', 'A', 'LT', 'RT'],
    kbP: ['Y', 'U', 'I', 'O', 'P', 'H', 'J', 'K'],
  };
  // Physical keyboard codes (KeyboardEvent.code) per note, independent of the visible labels.
  const KB_CODES = [
    'KeyY',
    'KeyU',
    'KeyI',
    'KeyO',
    'KeyP',
    'KeyH',
    'KeyJ',
    'KeyK',
    'KeyL',
    'Semicolon',
    'KeyN',
    'KeyM',
    'Comma',
    'Period',
    'Slash',
  ];
  // Standard Gamepad mapping (Xbox): button index or [axis, sign].
  const PAD = {
    A: 0,
    B: 1,
    X: 2,
    Y: 3,
    LB: 4,
    RB: 5,
    LT: 6,
    RT: 7,
    dU: 12,
    dD: 13,
    dL: 14,
    dR: 15,
    LL: [0, -1],
    LR: [0, 1],
    LU: [1, -1],
    LD: [1, 1],
    RL: [2, -1],
    RR: [2, 1],
    RU: [3, -1],
    RD: [3, 1],
  };
  const PRESETS = {
    xbox: {
      width: 122,
      height: 112,
      shapes: SHAPES,
      centers: [
        [766, 850],
        [1102, 850],
        [478, 735],
        [1390, 735],
        [286, 620],
        [1198, 620],
        [478, 505],
        [1390, 505],
        [670, 620],
        [1582, 620],
        [766, 391],
        [1102, 391],
        [478, 276],
        [1390, 276],
        [766, 160],
      ],
    },
    xbox2: {
      width: 122,
      height: 112,
      shapes: SHAPES,
      centers: [
        [742, 872],
        [550, 757],
        [742, 643],
        [550, 528],
        [358, 414],
        [358, 185],
        [550, 70],
        [1318, 70],
        [1510, 185],
        [1318, 300],
        [1318, 528],
        [1510, 414],
        [1126, 643],
        [1318, 757],
        [1126, 872],
      ],
    },
    kb1: {
      width: 96,
      height: 86,
      shapes: SHAPES,
      centers: Array.from({ length: 15 }, (_, i) => [576 + (i % 5) * 192, 193 + Math.floor(i / 5) * 214]),
    },
    xboxP: {
      width: 122,
      height: 112,
      shapes: SHAPES.slice(0, 8),
      centers: Array.from({ length: 8 }, (_, i) => [840 + (i % 2) * 240, 186 + Math.floor(i / 2) * 216]),
    },
    kbP: {
      width: 96,
      height: 86,
      shapes: SHAPES.slice(0, 8),
      centers: Array.from({ length: 8 }, (_, i) => [600 + (i % 4) * 240, 193 + Math.floor(i / 4) * 214]),
    },
  };
  const INSTRUMENTS = [
    { id: 'piano', family: 'keys', count: 15 },
    { id: 'kalimba', family: 'keys', count: 15 },
    { id: 'xylophone', family: 'keys', count: 15 },
    { id: 'harp', family: 'strings', count: 15 },
    { id: 'guitar', family: 'strings', count: 15 },
    { id: 'pipa', family: 'strings', count: 15 },
    { id: 'contrabass', family: 'strings', count: 15 },
    { id: 'flute', family: 'wind', count: 15 },
    { id: 'horn', family: 'wind', count: 15 },
    { id: 'ocarina', family: 'wind', count: 15 },
    { id: 'trumpet', family: 'wind', count: 15 },
    { id: 'drum', family: 'perc', count: 8 },
    { id: 'handpan', family: 'perc', count: 8 },
    { id: 'bells', family: 'perc', count: 8 },
    { id: 'smallbell', family: 'perc', count: 8 },
  ];
  const instrument = (id) => INSTRUMENTS.find((i) => i.id === id) || INSTRUMENTS[0];
  const noteCount = (s) => instrument(s.instrument).count;
  const resolvedLayout = (s) => (s.layout === 'auto' ? (s.autoLayout === 'kb1' ? 'kb1' : 'xbox') : s.layout);
  const activeLayout = (s) =>
    noteCount(s) === 8 ? (resolvedLayout(s) === 'kb1' ? 'kbP' : 'xboxP') : resolvedLayout(s);
  const padLayout = (s) =>
    noteCount(s) === 8 ? 'xboxP' : resolvedLayout(s) === 'kb1' ? 'xbox' : resolvedLayout(s);
  // Bell clips: Y,U,I,O,P,H,J,K = 0..7; Xbox Y,dU,dL,X,dD,A,LT,RT = 0..7.
  // Existing user assignments remain authoritative. Unverified drum/handpan defaults are unchanged.
  function pitches(s) {
    const layout = activeLayout(s);
    const defaults = Array.from({ length: noteCount(s) }, (_, i) => i);
    return defaults.map((value, i) => s.pitches[layout]?.[i] ?? value);
  }
  // Only playable musical inputs select a device; editing never changes its offset namespace.
  function automaticInputLayout(s, input, editing = false) {
    const current = resolvedLayout(s);
    if (s.layout !== 'auto' || editing) return current;
    if (input.code && KB_CODES.slice(0, noteCount(s)).includes(input.code)) return 'kb1';
    if (input.button && LAYOUTS[noteCount(s) === 8 ? 'xboxP' : 'xbox'].includes(input.button)) return 'xbox';
    return current;
  }
  const REF_W = 1920,
    REF_H = 1080;
  const DEFAULTS = {
    version: 4,
    lang: 'es',
    layout: 'xbox',
    autoLayout: 'xbox',
    instrument: 'piano',
    speed: 1,
    lead: 2,
    size: 100,
    gap: 0,
    top: 0,
    offX: 0,
    op: 1,
    ghost: false,
    line: true,
    visible: false,
    sound: true,
    volume: 1,
    repeat: false,
    countdown: 2,
    input: true,
    inputSound: true,
    notesPress: true,
    songId: 'ex-ode',
    chordWindow: 40,
    singleColor: '#ffffff',
    chordColors: ['#4fa3ff', '#ff5a64', '#ffd23f'],
    latency: 0,
    offsets: {},
    pitches: {},
    practice: false,
    practiceStrict: false,
    overlayDisplay: 'auto',
    meter: true,
    meterSize: 100,
    shortcuts: { play: 'F8', stop: 'F9', toggle: 'F7', edit: 'F10', clickthrough: 'F11' },
  };

  function keyIndex(k) {
    if (typeof k === 'number') return k;
    const s = String(k).trim(),
      m = s.match(/^(?:\d+)?Key(\d+)$/i);
    if (m) return +m[1];
    if (/^\d+$/.test(s)) return +s;
    const n = NOTE_NAMES.indexOf(s.toUpperCase());
    if (n >= 0) return n;
    for (const name of ['xbox', 'xbox2', 'kb1']) {
      const i = LAYOUTS[name].findIndex((x) => x.toLowerCase() === s.toLowerCase());
      if (i >= 0) return i;
    }
    return -1;
  }
  function finalize(name, notes) {
    notes = notes
      .filter((n) => Number.isInteger(n.k) && n.k >= 0 && n.k < 15 && Number.isFinite(n.t) && n.t >= 0)
      .sort((a, b) => a.t - b.t);
    if (!notes.length) throw new Error('No valid notes');
    return { name, notes, dur: notes[notes.length - 1].t + 1000 };
  }
  function parseSong(text, name) {
    text = text.replace(/^\uFEFF/, '').trim();
    let j;
    try {
      j = JSON.parse(text);
    } catch {}
    if (j) {
      if (Array.isArray(j)) j = j[0];
      return finalize(
        j.name || name,
        (j.songNotes || j.notes || []).map((n) => ({ t: +(n.time ?? n.t), k: keyIndex(n.key ?? n.k) })),
      );
    }
    let bpm = 0,
      beat = 0;
    const notes = [];
    for (const l of text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))) {
      const b = l.match(/^bpm\s*[=:]\s*(\d+)/i);
      if (b) {
        bpm = +b[1];
        continue;
      }
      const parts = l.split(/[\s,]+/);
      if (!bpm && /^\d+(\.\d+)?$/.test(parts[0]) && parts.length > 1)
        parts.slice(1).forEach((p) => notes.push({ t: +parts[0], k: keyIndex(p) }));
      else {
        parts.forEach((p) => {
          if (p !== '.') notes.push({ t: (beat * 60000) / (bpm || 120), k: keyIndex(p) });
        });
        beat++;
      }
    }
    return finalize(name, notes);
  }
  // Only notes the active instrument can play (percussion: 0..7) are shown or heard.
  const playable = (notes, count) => notes.filter((n) => n.k < count);
  // Groups notes played together (within `windowMs` of the group's first note).
  function groups(notes, windowMs = 40, paletteSize = 2) {
    const out = [];
    let chord = 0;
    for (const n of notes) {
      const g = out[out.length - 1];
      if (g && n.t - g.t <= windowMs) {
        if (!g.keys.includes(n.k)) g.keys.push(n.k);
      } else out.push({ t: n.t, keys: [n.k] });
    }
    for (const g of out) g.color = g.keys.length > 1 ? chord++ % Math.max(1, paletteSize) : -1;
    return out;
  }
  // Groups the audio scheduler must play now: never anything older than `staleMs` (prevents bursts after a pause/refocus).
  function due(groupsList, from, t, horizon, staleMs = 40) {
    return groupsList.filter((g) => g.t > from && g.t <= horizon && g.t >= t - staleMs);
  }
  function settings(saved = {}) {
    const migrated =
      saved.version >= 3 ? saved : { ...saved, size: 100, gap: 0, top: 0, offX: 0, offsets: {}, pitches: {} };
    const s = {
      ...DEFAULTS,
      ...migrated,
      layout: ['auto', 'xbox', 'xbox2', 'kb1'].includes(saved.layout) ? saved.layout : 'xbox',
      autoLayout: saved.autoLayout === 'kb1' ? 'kb1' : 'xbox',
      offsets: migrated.offsets || {},
      pitches: migrated.pitches || {},
      shortcuts: { ...DEFAULTS.shortcuts, ...saved.shortcuts },
    };
    // Funciones eliminadas (atajo F6 de calibración y etiquetas personalizadas): se descartan de ajustes antiguos.
    delete s.shortcuts.calib;
    delete s.custom;
    if (!Array.isArray(s.chordColors) || !s.chordColors.length) s.chordColors = [...DEFAULTS.chordColors];
    if (!['es', 'en'].includes(s.lang)) s.lang = 'es';
    if (!INSTRUMENTS.some((i) => i.id === s.instrument)) s.instrument = 'piano';
    s.countdown = Math.max(0, Math.min(10, Number(s.countdown) || 0));
    s.practice = s.practice === true;
    s.practiceStrict = s.practiceStrict === true;
    s.meter = s.meter !== false;
    s.meterSize = Math.max(40, Math.min(250, Number(s.meterSize) || 100));
    s.overlayDisplay = typeof s.overlayDisplay === 'string' && s.overlayDisplay ? s.overlayDisplay : 'auto';
    if (saved.version < 4 || saved.version === undefined) {
      s.op = 1;
      s.countdown = saved.countdown ?? DEFAULTS.countdown;
    }
    s.version = 4;
    return s;
  }
  // The overlay remembers its last visibility state across restarts (desktop).
  const startup = (saved) => settings(saved);
  function position(index, s, width, height) {
    const name = activeLayout(s),
      preset = PRESETS[name],
      scale = Math.min(width / REF_W, height / REF_H),
      spread = 1 + s.gap / 100;
    const [cx, cy] = preset.centers[index],
      w = (preset.width * scale * s.size) / 100,
      h = (preset.height * scale * s.size) / 100;
    const offset = s.offsets[name]?.[index] || { x: 0, y: 0 };
    return {
      x: width / 2 + (cx - REF_W / 2) * scale * spread - w / 2 + ((s.offX + offset.x) * width) / 100,
      y: height / 2 + (cy - REF_H / 2) * scale * spread - h / 2 + ((s.top + offset.y) * height) / 100,
      size: w,
      height: h,
    };
  }
  // Ring scale grows LINEARLY (as in the game, measured on video) from `min` (a box around the key's glyph)
  // to `max` (just past the tile edge) at the exact moment of the note.
  function ringScale(dt, leadMs, min = 0.34, max = 1.04) {
    if (dt <= 0) return max;
    const p = Math.max(0, Math.min(1, 1 - dt / leadMs));
    return min + (max - min) * p;
  }
  // Quadratic Bézier from a to b bending sideways, so the guide never looks like a straight line through other keys.
  // As in the game, it always bows upwards whatever the direction of travel (for an almost vertical hop, to the left).
  function curve(a, b, bend = 0.28) {
    const mx = (a[0] + b[0]) / 2,
      my = (a[1] + b[1]) / 2,
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy) || 1;
    let nx = -dy,
      ny = dx; // perpendicular, with the length of the chord
    if (Math.abs(ny) / len > 0.2) {
      if (ny > 0) (nx = -nx), (ny = -ny); // mostly horizontal: bow up
    } else if (nx > 0) (nx = -nx), (ny = -ny); // almost vertical: bow left
    return { a, b, c: [mx + nx * bend, my + ny * bend] };
  }
  function pointAt(q, p) {
    const u = 1 - p;
    return [
      u * u * q.a[0] + 2 * u * p * q.c[0] + p * p * q.b[0],
      u * u * q.a[1] + 2 * u * p * q.c[1] + p * p * q.b[1],
    ];
  }
  // Splits the curve at p: returns [behind, ahead] curves (de Casteljau).
  function split(q, p) {
    const l = (x, y, f) => [x[0] + (y[0] - x[0]) * f, x[1] + (y[1] - x[1]) * f];
    const ac = l(q.a, q.c, p),
      cb = l(q.c, q.b, p),
      m = l(ac, cb, p);
    return [
      { a: q.a, c: ac, b: m },
      { a: m, c: cb, b: q.b },
    ];
  }
  const countdownLeft = (epoch, nowMs) => Math.max(0, Math.ceil((epoch - nowMs) / 1000));
  const seek = (value, duration) => Math.max(0, Math.min(duration, Number(value) || 0));
  const midi = (index) => [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84][index];
  const sample = (index, inst = 'piano') => `sounds/${instrument(inst).id}/${index}.mp3`;
  // Maps a physical key code or a gamepad button name to the note index of the active instrument.
  function inputIndex(s, input) {
    const count = noteCount(s);
    if (input.code) {
      const i = KB_CODES.indexOf(input.code);
      return i >= 0 && i < count ? i : -1;
    }
    if (input.button) return LAYOUTS[padLayout(s)].indexOf(input.button);
    return -1;
  }

  // Example sheets bundled with the app (simple public-domain melodies).
  const SEASONS = {
    base: ['📜', 'Partituras básicas', 'Base sheets'],
    lightseekers: ['✿', 'Temporada de los Buscadores de Luz', 'Season of Lightseekers'],
    belonging: ['◎', 'Temporada de la Pertenencia', 'Season of Belonging'],
    rhythm: ['🪽', 'Temporada del Ritmo', 'Season of Rhythm'],
    dreams: ['❄', 'Temporada de los Sueños', 'Season of Dreams'],
    enchantment: ['⚓', 'Temporada del Encantamiento', 'Season of Enchantment'],
    sanctuary: ['🔔', 'Temporada del Santuario', 'Season of Sanctuary'],
    prophecy: ['✦', 'Temporada de la Profecía', 'Season of Prophecy'],
    abyss: ['🔥', 'Temporada del Abismo', 'Season of Abyss'],
    assembly: ['🌳', 'Temporada del Ensamblaje', 'Season of Assembly'],
    prince: ['🌱', 'Temporada del Principito', 'Season of the Little Prince'],
    flight: ['🏹', 'Temporada del Vuelo', 'Season of Flight'],
    performance: ['🌾', 'Temporada de la Actuación', 'Season of Performance'],
    passage: ['⛩', 'Temporada del Tránsito', 'Season of Passage'],
    moments: ['◆', 'Temporada de los Momentos', 'Season of Moments'],
    aurora: ['👑', 'Temporada de AURORA', 'Season of AURORA'],
    revival: ['⛰', 'Temporada del Renacer', 'Season of Revival'],
    shattering: ['🩸', 'Temporada de la Ruptura', 'Season of Shattering'],
    deer: ['🦌', 'Temporada del Ciervo de Nueve Colores', 'Season of the Nine-Colored Deer'],
    remembrance: ['✧', 'Temporada del Recuerdo', 'Season of Remembrance'],
    nesting: ['🎭', 'Temporada del Anidamiento', 'Season of Nesting'],
    duets: ['🐦', 'Temporada de los Dúos', 'Season of Duets'],
    radiance: ['💎', 'Temporada del Resplandor', 'Season of Radiance'],
    embers: ['🐦‍🔥', 'Temporada de las Dos Brasas', 'Season of Two Embers'],
    migration: ['🐚', 'Temporada de la Migración', 'Season of Migration'],
    music: ['🎤', 'Días de la Música', 'Days of Music'],
    anniversary: ['🎂', 'Aniversario de Sky', 'Sky Anniversary'],
    love: ['❤', 'Días del Amor', 'Days of Love'],
    fortune: ['🧨', 'Días de la Fortuna', 'Days of Fortune'],
  };
  // [es, en, stars, current #, old #, file # (bundled 4-track transcription)]
  const OFFICIAL = (() => {
    const rows = [
      [
        'base',
        ['A las andanzas', 'Bounding About', 4, 1, 3, 3],
        ['Límites', 'Boundaries', 1, 2, 4],
        ['Prólogo', 'Aperture', 1, 3, 5],
        ['El abrazo de la música', "Music's Embrace", 1],
        ['Étude n.º 1', 'Etude No. 1', 1],
        ['Étude n.º 2', 'Etude No. 2', 2],
        ['Étude n.º 3', 'Etude No. 3', 4],
        ['Étude n.º 4', 'Etude No. 4', 1],
      ],
      [
        'lightseekers',
        ['Burbujas flotantes', 'Floating Bubbles', 2, 4, 1, 1],
        ['Torbellino de pensamientos', 'Spinning Thoughts', 2, 5, 2, 2],
        ['Iluminar el camino', 'Lighting the Way', 1, 6, 6],
      ],
      [
        'belonging',
        ['Postura amplia', 'Wide Stance', 3, 7, 7, 7],
        ['Vals en la lluvia', 'Waltzing in the Rain', 1, 8, 8, 8],
      ],
      [
        'rhythm',
        ['En busca del horizonte', 'Finding the Horizon', 2, 9, 9, 9],
        ['Pasos apacibles', 'Relaxed Steps', 2, 10, 10, 10],
      ],
      [
        'dreams',
        ['Ayuda de los cielos', 'Support From Above', 1, 11, 11, 11],
        ['Cabello ondulado', 'Wavy Hair', 2, 12, 12, 12],
      ],
      ['enchantment', ['A la deriva en la arena', 'Drifting Over Sand', 3, 13, 13, 13]],
      [
        'sanctuary',
        ['Ritmos dispares', 'Uneven Rhythms', 4, 14, 14, 14],
        ['Vaivén', 'Back and Forth', 3, 15, 15, 15],
      ],
      [
        'prophecy',
        ['Manta suave', 'Soft Blanket', 2, 16, 16, 16],
        ['Cenizas desvanecientes', 'Disappearing Ashes', 3, 17, 17, 17],
      ],
      [
        'abyss',
        ['Paso saltarín', 'Springing Step', 3, 18, 18],
        ['Baile olvidado', 'Forgotten Dance', 4, 19, 19],
      ],
      [
        'assembly',
        ['Paseo en el bosque', 'Forest Walk', 4, 20, 20],
        ['Mantengo la entereza', 'Keeping Myself Together', 2, 21, 21],
      ],
      [
        'prince',
        ['Mirar a las estrellas', 'Looking Up to the Stars', 1, 22, 22],
        ['Un vistazo interior', 'A Glimpse Within', 2, 23, 23],
      ],
      [
        'flight',
        ['Todo a nuestro alrededor', 'Everything Around Us', 3, 24, 24],
        ['Vuelo entre los astros', 'Flying Among the Stars', 1, 25, 25],
      ],
      [
        'performance',
        ['Siembra de travesuras', 'Sowing Mischief', 4, 26, 26],
        ['Sin remo', 'Without a Paddle', 2, 27, 27],
      ],
      ['passage', ['Baile oculto', 'Hidden Dance', 3, 28, 28], ['Paso a paso', 'Step by Step', 4, 29, 29]],
      [
        'moments',
        ['Miradas expresivas', 'Earnest Looks', 3, 30, 30],
        ['En busca de preguntas', 'Searching for Questions', 3, 31, 31],
      ],
      [
        'aurora',
        ['Through the Eyes of a Child', 'Through the Eyes of a Child', 3, 32, 32],
        ['The Seed', 'The Seed', 4, 33, 33],
        ['Queendom', 'Queendom', 3, 34, 34],
        ['Warrior', 'Warrior', 4, 35, 35],
        ['Runaway', 'Runaway', 4, 36, 36],
      ],
      ['revival', ['Vals de las llanuras', 'Waltz of the Plains', 2, 37, 37]],
      ['shattering', ['Paseo silente', 'A Quiet Walk', 3, 38, 38]],
      ['deer', ['Canción del ciervo', 'Deer Song', 2, 39, 39]],
      ['remembrance', ['Vieja amistad', 'Old Friends', 1, 40, 40]],
      [
        'nesting',
        ['Intervalo de mundos', 'Worlds Between', 2, 41, 41],
        ['En busca de la felicidad', 'Finding Happiness', 2, 42, 42],
      ],
      ['duets', ['Pájaro Azul de la Felicidad', 'Blue Bird of Happiness', 2, 43, 43]],
      ['radiance', ['Vida y santuario', 'Life and Sanctuary', 2, 44, 44]],
      ['embers', ['Eco ancestral', 'Ancient Echo', 3, 45, 45]],
      ['migration', ['Aeronave', 'Airship', 3, 46, 46]],
      ['abyss', ['El viejo pescador', 'The Old Angler', 2, 47, 47]],
      ['music', ['Ode to Joy', 'Ode to Joy', 3]],
      ['anniversary', ['Feliz cumpleaños', 'Happy Birthday to You', 1]],
      ['love', ['Días de amor', 'Days of Love', 2]],
      ['fortune', ['Danza de dragones', 'Dragon Dance', 4]],
    ];
    const out = [];
    rows.forEach(([season, ...songs]) =>
      songs.forEach(([es, en, stars, num, old, file]) =>
        out.push({
          id:
            'off-' +
            en
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, ''),
          es,
          en,
          stars,
          season,
          num,
          old,
          file,
        }),
      ),
    );
    return out;
  })();
  const PARTS = ['melody', 'wind', 'bass', 'percussion'];
  const officialTitle = (o, lang) => (lang === 'en' ? o.en : o.es);
  const seasonName = (key, lang) => {
    const v = SEASONS[key];
    return v ? (lang === 'en' ? v[2] : v[1]) : key;
  };
  const sheetFile = (o, part) => (o.file ? `sheets/ms${o.file}-${part}.txt` : null);
  const defaultPart = (instrument) =>
    (INSTRUMENTS.find((i) => i.id === instrument) || {}).family === 'perc' ? 'percussion' : 'melody';
  const EXAMPLES = [
    {
      id: 'ex-ode',
      es: 'Himno de la alegría',
      en: 'Ode to Joy',
      name: 'Himno de la alegría',
      text: 'bpm=150\nA3\nA3\nA4\nA5\nA5\nA4\nA3\nA2\nA1\nA1\nA2\nA3\nA3\n.\nA2\nA2\n.\nA3\nA3\nA4\nA5\nA5\nA4\nA3\nA2\nA1\nA1\nA2\nA3\nA2\n.\nA1\nA1',
    },
    {
      id: 'ex-twinkle',
      es: 'Estrellita dónde estás',
      en: 'Twinkle Twinkle Little Star',
      name: 'Estrellita dónde estás',
      text: 'bpm=120\nA1\nA1\nA5\nA5\nB1\nB1\nA5\n.\nA4\nA4\nA3\nA3\nA2\nA2\nA1\n.\nA5\nA5\nA4\nA4\nA3\nA3\nA2\n.\nA5\nA5\nA4\nA4\nA3\nA3\nA2\n.\nA1\nA1\nA5\nA5\nB1\nB1\nA5\n.\nA4\nA4\nA3\nA3\nA2\nA2\nA1',
    },
    {
      id: 'ex-chords',
      es: 'Acordes de práctica',
      en: 'Chord Practice',
      name: 'Acordes de práctica',
      text: 'bpm=90\nA1 A3 A5\n.\nA2 A4 B1\n.\nA3 A5 B2\n.\nA1 A5 B3\n.\nA4 B1 B3\nA5\nB1\nB3\nB1 B3 C2\n.\nA1 A5 B3',
    },
    {
      id: 'ex-drum',
      es: 'Ritmo de percusión',
      en: 'Drum Groove',
      name: 'Ritmo de percusión',
      text: 'bpm=160\nA1\nA3\nB2 A2\nA3\nA1\nA1 A4\nB2 A2\nA5\nA1\nA3\nB2 A2\nA3\nA1 B3\nA4\nB2 A2 B1\nB3',
    },
  ];

  const I18N = {
    es: {
      tabPlayer: 'Partitura',
      practice: 'Práctica',
      practiceStrict: 'Modo estricto',
      overlayDisplay: 'Pantalla del overlay',
      meter: 'Medidor de precisión',
      meterSize: 'Tamaño del medidor (%)',
      displayAuto: 'Automática (la principal)',
      displayMain: 'principal',
      practiceStrictTip: 'Impide avanzar la canción si no se tocan todas las notas de un acorde a la vez',
      tabCustomize: 'Personalización',
      tabShortcuts: 'Atajos',
      back: '← Volver',
      libraryTitle: 'Biblioteca de partituras',
      openLibrary: '♫ Abrir biblioteca',
      search: 'Buscar partitura…',
      catAll: 'Todas',
      catExamples: 'Ejemplos',
      catMine: 'Mis partituras',
      catOfficial: 'Oficiales',
      catFav: 'Favoritas',
      allStars: 'Dificultad',
      pending: 'Transcripción pendiente',
      current: 'Partitura n.º',
      old: 'Antigua n.º',
      chooseTrack: 'Elegir versión',
      part_melody: 'Melodía',
      part_wind: 'Viento',
      part_bass: 'Bajo',
      part_percussion: 'Percusión',
      importSong: '＋ Importar partituras (.json / .txt)',
      select: 'Tocar',
      active: 'Activa',
      remove: 'Eliminar',
      empty: 'No hay partituras en esta categoría.',
      imported: 'Importadas: ',
      libraryHint: 'Tus partituras importadas se guardan en la aplicación.',
      instrument: 'Instrumento',
      famkeys: 'Teclado y resonantes',
      famstrings: 'Cuerda',
      famwind: 'Viento',
      famperc: 'Percusión (8 notas)',
      piano: 'Piano',
      kalimba: 'Kalimba',
      xylophone: 'Xilófono',
      harp: 'Arpa',
      guitar: 'Guitarra',
      pipa: 'Pipa',
      contrabass: 'Contrabajo',
      flute: 'Flauta',
      horn: 'Trompa',
      ocarina: 'Ocarina',
      trumpet: 'Trompeta',
      drum: 'Tambor',
      handpan: 'Handpan',
      bells: 'Campana grande',
      smallbell: 'Campana pequeña',
      percNote:
        'Percusión: la interfaz se reduce a 8 notas igual que en el juego; las notas superiores de una partitura se ignoran.',
      play: '▶ Reproducir',
      pause: 'Ⅱ Pausar',
      stop: '■ Parar',
      timeline: 'Posición en la partitura',
      visible: 'Activar Overlay',
      sound: 'Sonido de partitura',
      repeat: 'Repetir partitura',
      countdown: 'Cuenta atrás al iniciar',
      input: 'Detección de inputs',
      inputSound: 'Sonido de inputs',
      notesPress: 'Presión de notas (táctil)',
      volume: 'Volumen',
      speed: 'Velocidad',
      lead: 'Anticipación',
      latency: 'Ajuste de sincronía del audio (ms)',
      layout: 'Disposición',
      layoutAuto: 'Automático',
      layoutXbox: 'Mando Xbox · disposición 1',
      layoutXbox2: 'Mando Xbox · disposición 2',
      layoutKb: 'Teclado',
      size: 'Tamaño (% del original)',
      gap: 'Separación adicional (%)',
      top: 'Posición vertical (%)',
      offX: 'Desplazamiento horizontal (%)',
      op: 'Opacidad de los símbolos',
      ghost: 'Sin placa opaca (no tapar las notas del juego)',
      line: 'Curvas guía y estrella',
      colors: 'Colores de anticipación',
      singleColor: 'Nota individual',
      chordColor: 'Acorde',
      chordWindow: 'Margen para acordes (ms)',
      perKey: 'Ajustes por tecla',
      dragStart: '✥ Arrastrar teclas con el ratón',
      dragConfirm: '✔ Confirmar posiciones',
      dragCancel: '✕ Cancelar',
      dragHelp: 'Arrastra cada tecla a su sitio y pulsa Confirmar.',
      key: 'Tecla',
      keyX: 'Horizontal (% pantalla)',
      keyY: 'Vertical (% pantalla)',
      pitch: 'Nota asignada',
      resetKey: 'Restablecer tecla',
      resetLayout: 'Restablecer diseño completo',
      resetConfirm: '¿Seguro que quieres restablecer el diseño?',
      confirmYes: 'Sí',
      confirmNo: 'No',
      scPlay: 'Reproducir / pausar',
      scStop: 'Parar',
      scToggle: 'Activar / desactivar overlay',
      scEdit: 'Modo arrastrar teclas',
      resetShortcuts: 'Restablecer atajos',
      scHelp: 'Haz clic en una casilla y pulsa la combinación nueva.',
      scTaken: 'Ese atajo ya está asignado.',
      scFail: 'No se pudieron activar: ',
      notes: 'notas',
      error: 'Error: ',
      note: 'nota',
    },
    en: {
      tabPlayer: 'Sheet',
      practice: 'Practice',
      practiceStrict: 'Strict mode',
      overlayDisplay: 'Overlay display',
      meter: 'Accuracy meter',
      meterSize: 'Meter size (%)',
      displayAuto: 'Automatic (the main one)',
      displayMain: 'main',
      practiceStrictTip: 'Prevents advancing the song unless all the notes of a chord are played at once',
      tabCustomize: 'Customize',
      tabShortcuts: 'Shortcuts',
      back: '← Back',
      libraryTitle: 'Sheet library',
      openLibrary: '♫ Open library',
      search: 'Search sheets…',
      catAll: 'All',
      catExamples: 'Examples',
      catMine: 'My sheets',
      catOfficial: 'Official',
      catFav: 'Favorites',
      allStars: 'Difficulty',
      pending: 'Transcription pending',
      current: 'Music sheet #',
      old: 'Old #',
      chooseTrack: 'Choose version',
      part_melody: 'Melody',
      part_wind: 'Wind',
      part_bass: 'Bass',
      part_percussion: 'Percussion',
      importSong: '＋ Import sheets (.json / .txt)',
      select: 'Play',
      active: 'Active',
      remove: 'Delete',
      empty: 'No sheets in this category.',
      imported: 'Imported: ',
      libraryHint: 'Your imported sheets are saved inside the app.',
      instrument: 'Instrument',
      famkeys: 'Keys & resonant',
      famstrings: 'Strings',
      famwind: 'Wind',
      famperc: 'Percussion (8 notes)',
      piano: 'Piano',
      kalimba: 'Kalimba',
      xylophone: 'Xylophone',
      harp: 'Harp',
      guitar: 'Guitar',
      pipa: 'Pipa',
      contrabass: 'Contrabass',
      flute: 'Flute',
      horn: 'Horn',
      ocarina: 'Ocarina',
      trumpet: 'Trumpet',
      drum: 'Drum',
      handpan: 'Handpan',
      bells: 'Large bell',
      smallbell: 'Small bell',
      percNote:
        'Percussion: the layout shrinks to 8 notes like in game; higher notes in a sheet are ignored.',
      play: '▶ Play',
      pause: 'Ⅱ Pause',
      stop: '■ Stop',
      timeline: 'Sheet position',
      visible: 'Enable Overlay',
      sound: 'Sheet sound',
      repeat: 'Replay sheet',
      countdown: 'Start countdown',
      input: 'Input detection',
      inputSound: 'Input sound',
      notesPress: 'Notes click-through (touchscreen)',
      volume: 'Volume',
      speed: 'Speed',
      lead: 'Anticipation',
      latency: 'Audio sync adjustment (ms)',
      layout: 'Layout',
      layoutAuto: 'Automatic',
      layoutXbox: 'Xbox controller · layout 1',
      layoutXbox2: 'Xbox controller · layout 2',
      layoutKb: 'Keyboard',
      size: 'Size (% of original)',
      gap: 'Extra spacing (%)',
      top: 'Vertical position (%)',
      offX: 'Horizontal offset (%)',
      op: 'Symbol opacity',
      ghost: "No opaque plate (don't cover game notes)",
      line: 'Guide curves and star',
      colors: 'Anticipation colors',
      singleColor: 'Single note',
      chordColor: 'Chord',
      chordWindow: 'Chord margin (ms)',
      perKey: 'Per-key adjustments',
      dragStart: '✥ Drag keys with the mouse',
      dragConfirm: '✔ Confirm positions',
      dragCancel: '✕ Cancel',
      dragHelp: 'Drag each key into place and press Confirm.',
      key: 'Key',
      keyX: 'Horizontal (% screen)',
      keyY: 'Vertical (% screen)',
      pitch: 'Assigned note',
      resetKey: 'Reset key',
      resetLayout: 'Reset full layout',
      resetConfirm: 'Are you sure you want to reset the layout?',
      confirmYes: 'Yes',
      confirmNo: 'No',
      scPlay: 'Play / pause',
      scStop: 'Stop',
      scToggle: 'Enable / disable overlay',
      scEdit: 'Drag keys mode',
      resetShortcuts: 'Reset shortcuts',
      scHelp: 'Click a box and press the new combination.',
      scTaken: 'That shortcut is already assigned.',
      scFail: 'Could not register: ',
      notes: 'notes',
      error: 'Error: ',
      note: 'note',
    },
  };
  const t = (lang, key) => (I18N[lang] || I18N.es)[key] ?? I18N.es[key] ?? key;

  root.SkyCore = {
    OFFICIAL,
    SEASONS,
    PARTS,
    officialTitle,
    seasonName,
    sheetFile,
    defaultPart,
    LAYOUTS,
    PRESETS,
    SHAPES,
    NOTE_NAMES,
    KB_CODES,
    PAD,
    INSTRUMENTS,
    EXAMPLES,
    DEFAULTS,
    REF_W,
    REF_H,
    I18N,
    t,
    keyIndex,
    parseSong,
    playable,
    groups,
    due,
    settings,
    startup,
    position,
    ringScale,
    curve,
    pointAt,
    split,
    countdownLeft,
    seek,
    midi,
    sample,
    instrument,
    noteCount,
    activeLayout,
    padLayout,
    inputIndex,
    automaticInputLayout,
    pitches,
  };
})(typeof window === 'undefined' ? globalThis : window);
