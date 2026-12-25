// Medidor de precisión: réplica del medidor circular del juego (esquina inferior izquierda del overlay).
//  · Anillo exterior blanco: cuánto de la partitura (o del tramo A–B) se ha recorrido; la punta es roja.
//  · Esfera interior: empieza gris y se va llenando de azul celeste, en sectores en sentido horario desde las
//    12, un sector por cada nota tocada a tiempo y sin fallo. Sin acertar, no avanza. Con todas, queda llena.
//  · Glifo de la lira, en el centro.
// Medidas y colores tomados de un vídeo del juego a 1080p (esfera de 70 px de diámetro, anillo de ~3 px).
// Scripts clásicos que comparten ámbito global; el orden en app.html importa.
// Margen para dar una nota por tocada a tiempo (ms de reproducción real, alrededor de su instante): se admite
// pulsar algo antes y, sobre todo, algo después, como en el juego. Pendiente de calibrar con un vídeo del juego.
const METER_EARLY_MS = 200;
const METER_LATE_MS = 400;
const METER_GLYPH_SRC = 'data:image/png;base64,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';
const meterGlyph = new Image();
meterGlyph.src = METER_GLYPH_SRC;
const meterHit = new Set(); // «instante:nota» de cada nota acertada (solo en la ventana de control)
let meterStreak = 0; // aciertos seguidos (influye un poco en la intensidad del destello)
let meterRing = 0; // último avance del anillo (para conservarlo al terminar o parar)
let meterLast = ''; // últimos parámetros dibujados (para no repintar sin necesidad)

// Cuántas notas hay que tocar en el tramo (cada tecla de un acorde cuenta como una nota).
function meterTotal() {
  let n = 0;
  for (const g of loopGroups()) n += g.keys.length;
  return n;
}
// Pone el medidor a cero y lo oculta (otra partitura, otro tramo, restablecer diseño…).
function meterReset() {
  meterHit.clear();
  state.meterHits = 0;
  state.meterRun = false;
}
// Empieza una pasada: a cero y visible; al terminar la partitura se queda a la vista con sus resultados
// hasta que empiece otra pasada o se llame a meterReset().
function meterStart() {
  meterReset();
  state.meterRun = true;
  meterStreak = 0;
}
function meterCredit(t, pitch) {
  meterHit.add(t + ':' + pitch);
  state.meterHits = meterHit.size;
  meterStreak++;
}
// Modo normal: la nota cuenta si se toca la tecla correcta dentro del margen de tiempo de su instante.
function meterPress(i) {
  if (now() < state.epoch) return; // cuenta atrás
  const pitch = pitchList()[i],
    t = clock(),
    early = METER_EARLY_MS * S.speed,
    late = METER_LATE_MS * S.speed;
  let best = null;
  for (const g of loopGroups()) {
    const dt = g.t - t; // > 0: la nota aún no ha llegado (se pulsa antes); < 0: se pulsa tarde
    if (dt > early) break;
    if (dt < -late || !g.keys.includes(pitch) || meterHit.has(g.t + ':' + pitch)) continue;
    if (!best || Math.abs(dt) < Math.abs(best.t - t)) best = g;
  }
  if (!best) {
    meterStreak = 0;
    return;
  }
  meterCredit(best.t, pitch);
  // Calidad del acierto según lo cerca que estuvo del instante exacto; temprano (-1) o tarde (+1) gira al revés.
  const off = best.t - t;
  fxPush(pitch, Math.max(0, 1 - Math.abs(off) / (off > 0 ? early : late)), off > 0 ? -1 : 1, best.t);
  snapshot();
}

// ---------- Destello de nota acertada ----------
// Réplica del juego: la tecla se vuelve una baldosa gris-oliva que «salta» (empieza estrecha, se ensancha
// pasándose de tamaño y se asienta mientras se desvanece), con una estrella blanca de cuatro puntas y rayos
// suaves que giran. Dura ~0,56 s. Varía con: la calidad del acierto (más exacto = estrella más grande y rayos
// más vivos), si fue pronto o tarde (sentido del giro) y las notas acertadas seguidas (algo más de duración).
let fxSeen = 0;
function fxPush(pitch, q, side, gt) {
  const t = now();
  state.fxId = (state.fxId || 0) + 1;
  state.fx = (state.fx || []).filter((e) => t - e.t0 < 1200).slice(-15);
  state.fx.push({ id: state.fxId, p: pitch, q, s: side, gt, k: Math.min(meterStreak, 20), t0: t });
}
// En cada fotograma del overlay: arranca la animación de los aciertos nuevos.
function fxFrame(toDisplay) {
  if (mode !== 'overlay' || zoomWin) return;
  for (const e of state.fx || []) {
    if (e.id <= fxSeen) continue;
    fxSeen = e.id;
    if (now() - e.t0 > 350) continue; // llegó tarde (p. ej. overlay recién abierto): no se anima
    const key = keys[toDisplay(e.p)];
    if (key) hitAnimate(key.querySelector('.hit'), e);
  }
}
// Segundos hasta la siguiente nota de la MISMA tecla después de `gt` (Infinity si no hay): si es muy pronto, el
// destello se vuelve más corto, pequeño y transparente para no tapar la señal de esa nota siguiente.
function fxNextGap(pitch, gt) {
  for (const g of loopGroups()) {
    if (g.t <= gt) continue;
    if (g.t - gt > 1500) break;
    if (g.keys.includes(pitch)) return g.t - gt;
  }
  return Infinity;
}
function hitAnimate(hit, e) {
  if (!hit) return;
  hit.classList.remove('miss');
  const q = e.q ?? 1,
    side = e.s || 1,
    streak = (e.k || 0) / 20,
    gap = fxNextGap(e.p, e.gt),
    fast = gap < 900 * S.speed ? 1 - gap / (900 * S.speed) : 0, // 0 = sin notas seguidas … 1 = pegadas
    dur = 420 * (1 + 0.12 * streak) * (1 - 0.4 * fast),
    peak = 1.14 - 0.12 * fast, // tamaño máximo de la baldosa respecto a la tecla
    alpha = 0.9 - 0.3 * fast,
    size = (0.85 + 0.2 * q) * (1 - 0.15 * fast), // estrella: según la calidad del acierto
    key = hit.parentElement,
    star = hit.querySelector('.star'),
    rays = hit.querySelector('.rays'),
    o = { duration: dur, easing: 'linear' },
    at = [0, 0.1, 0.2, 0.38, 0.7, 1];
  for (const x of [key, hit, star, rays]) x.getAnimations().forEach((a) => a.cancel());
  // Baldosa: se voltea (empieza estrecha, como una moneda), apenas rebasa la tecla y se asienta mientras se desvanece.
  const tile = [
    [`scale(0.12, 0.8)`, alpha],
    [`scale(1, 0.96)`, alpha],
    [`scale(${peak * 1.02}, ${peak})`, alpha],
    [`scale(${peak}, ${peak * 0.98})`, alpha * 0.9],
    [`scale(${1 + (peak - 1) * 0.3}, 1)`, alpha * 0.4],
    [`scale(1, 1)`, 0],
  ];
  hit.animate(tile.map(([transform, opacity], i) => ({ offset: at[i], transform, opacity })), o);
  // La baldosa del destello sustituye a la placa de la tecla: esta se oculta al principio y reaparece al final.
  const plate = getComputedStyle(key).backgroundColor;
  key.animate([{ backgroundColor: 'rgba(0, 0, 0, 0)' }, { backgroundColor: 'rgba(0, 0, 0, 0)', offset: 0.5 }, { backgroundColor: plate }], o);
  // Estrella: crece con rebote y gira un poco.
  const sc = [0.3, 0.95, 1.08, 1.0, 0.75, 0.5],
    rot = [-14, -6, 0, 5, 9, 12];
  star.animate(
    sc.map((s, i) => ({ offset: at[i], transform: `scale(${s * size}) rotate(${rot[i] * side}deg)`, opacity: i < 4 ? 1 : i === 4 ? 0.7 : 0 })),
    o,
  );
  // Rayos: giran más y se apagan.
  rays.animate(
    [
      { offset: 0, transform: `rotate(${-10 * side}deg)`, opacity: (0.45 + 0.4 * q) * (1 - 0.5 * fast) },
      { offset: 1, transform: `rotate(${36 * side}deg)`, opacity: 0 },
    ],
    o,
  );
}

// Nota que pasa sin tocarse (o tocada tarde): la baldosa se oscurece, «salta» y se encoge, igual que las acertadas
// pero sin estrella. Se detecta en el propio overlay al cruzar el instante de cada nota (más un pequeño margen
// por si el acierto llega justo después) y no ocurre en modo práctica, donde la partitura espera.
const MISS_DELAY_MS = 170;
let missT = null;
function missFrame(t, toDisplay, active) {
  if (mode !== 'overlay' || zoomWin) return;
  const to = t - MISS_DELAY_MS * S.speed;
  if (!active || S.practice || !state.playing || missT === null || to < missT || to - missT > 600 * S.speed) {
    missT = to;
    return;
  }
  const hits = new Set((state.fx || []).map((e) => e.p + ':' + e.gt));
  for (const g of loopGroups()) {
    if (g.t <= missT) continue;
    if (g.t > to) break;
    for (const k of g.keys) {
      if (hits.has(k + ':' + g.t)) continue;
      const key = keys[toDisplay(k)];
      if (key) missAnimate(key.querySelector('.hit'));
    }
  }
  missT = to;
}
function missAnimate(hit) {
  if (!hit) return;
  hit.classList.add('miss');
  hit.getAnimations().forEach((a) => a.cancel());
  const anim = hit.animate(
    [
      { offset: 0, transform: 'scale(1, 1)', opacity: 0.85 },
      { offset: 0.25, transform: 'scale(1.2, 1.2)', opacity: 0.85 },
      { offset: 1, transform: 'scale(1.05, 1.05)', opacity: 0 },
    ],
    { duration: 480, easing: 'ease-out' },
  );
  anim.onfinish = () => hit.classList.remove('miss');
}

// ---------- Dibujo ----------
function meterDraw(cv, D, ring, fill) {
  const dpr = window.devicePixelRatio || 1,
    px = Math.max(1, Math.round(D * dpr)),
    key = [px, ring.toFixed(4), fill.toFixed(4), meterGlyph.complete].join('|');
  if (key === meterLast) return;
  meterLast = key;
  if (cv.width !== px) cv.width = cv.height = px;
  const g = cv.getContext && cv.getContext('2d');
  if (!g) return;
  const R = px / 2,
    u = R / 41, // 1 «unidad» = 1 px del vídeo original (radio exterior 40 + margen de 1)
    TAU = Math.PI * 2,
    top = -Math.PI / 2;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, px, px);
  g.translate(R, R);
  // Esfera gris con el relleno azul en sector, desde las 12 en sentido horario.
  g.beginPath();
  g.arc(0, 0, 35 * u, 0, TAU);
  g.fillStyle = '#808685';
  g.fill();
  if (fill > 0) {
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 35 * u, top, top + TAU * Math.min(1, fill));
    g.closePath();
    g.fillStyle = '#a6ddff';
    g.fill();
  }
  g.lineWidth = 0.9 * u;
  g.strokeStyle = 'rgba(25, 50, 62, 0.4)';
  g.beginPath();
  g.arc(0, 0, 35.2 * u, 0, TAU);
  g.stroke();
  // Glifo de la lira (negro, solo el trazo interior de la imagen original: más fino), centrado; ~44 % del diámetro.
  if (meterGlyph.complete && meterGlyph.naturalWidth) {
    const gw = 0.44 * 70 * u,
      gh = (gw * meterGlyph.naturalHeight) / meterGlyph.naturalWidth;
    g.drawImage(meterGlyph, -gw / 2, -gh / 2, gw, gh);
  }
  // Anillo de progreso: arco blanco desde las 12 hasta la punta, que lleva un trozo rojo.
  const head = top + TAU * Math.min(1, ring);
  g.lineCap = 'butt';
  if (ring > 0) {
    g.lineWidth = 3 * u;
    g.strokeStyle = '#fff8ee';
    g.beginPath();
    g.arc(0, 0, 38.4 * u, top, head);
    g.stroke();
  }
  g.lineWidth = 3.3 * u;
  g.strokeStyle = '#ff2b2b';
  g.beginPath();
  const a0 = Math.max(top, head - 0.075);
  g.arc(0, 0, 38.4 * u, a0, Math.max(head, a0 + 0.075));
  g.stroke();
}
// Se llama en cada fotograma del overlay: coloca, dimensiona y pinta el medidor.
function meterFrame() {
  const cv = $('meterCanvas');
  if (!cv || mode !== 'overlay' || zoomWin) return;
  const a = loopStart(),
    b = loopEnd(),
    // Visible mientras suena y, al terminar o parar, se queda con los resultados de la última pasada.
    shown = state.playing || state.meterRun;
  // Al editar la disposición siempre se ve (con valores de muestra) para poder colocarlo y escalarlo.
  if (!S.meter || !(state.edit || shown)) {
    cv.style.display = 'none';
    return;
  }
  const stage = $('stage'),
    w = stage.clientWidth,
    h = stage.clientHeight,
    scale = (S.meterSize || 100) / 100,
    u0 = h / 1080, // el medidor del juego escala con la altura de pantalla
    D = 82 * u0 * scale,
    off = S.offsets[L()]?.meter || { x: 0, y: 0 },
    // Posición del juego a 1920×1080: centro en (64,6; 805,8). Los desplazamientos son % del ancho/alto.
    cx = 64.6 * u0 + (off.x / 100) * w,
    cy = 805.8 * u0 + (off.y / 100) * h;
  cv.style.display = 'block';
  cv.style.width = cv.style.height = D + 'px';
  cv.style.left = cx - D / 2 + 'px';
  cv.style.top = cy - D / 2 + 'px';
  const total = meterTotal(),
    live = b > a ? Math.max(0, Math.min(1, (clock() - a) / (b - a))) : 0;
  // Parado, el anillo se queda donde estaba (completo si la pasada terminó).
  if (state.playing) meterRing = live;
  else if (state.position >= b - 1 && state.meterRun) meterRing = 1;
  const ring = state.edit ? 0.62 : meterRing,
    fill = state.edit ? 0.45 : total ? Math.max(0, Math.min(1, (state.meterHits || 0) / total)) : 0;
  meterDraw(cv, D, ring, fill);
}
// En edición de teclas el medidor se arrastra como una tecla más (su posición se guarda por disposición).
function initMeter() {
  const cv = $('meterCanvas');
  if (cv) cv.addEventListener('pointerdown', (e) => state.edit && drag(e, 'meter'));
  meterGlyph.onload = () => (meterLast = '');
}
