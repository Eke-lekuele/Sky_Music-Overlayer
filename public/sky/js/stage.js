// Dibujo de teclas, arrastre, animación y curvas guía (overlay).
// Scripts clásicos que comparten ámbito global; el orden en app.html importa.
// ---------- Key rendering (matches the in-game tiles) ----------
function labels() {
  return C.LAYOUTS[L()];
}
const el = (tag, attrs, parent) => {
  const e = document.createElementNS(SVG, tag);
  Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
  parent && parent.append(e);
  return e;
};
function text(parent, value, attrs) {
  const t = el(
    'text',
    { x: 0, y: 0, 'text-anchor': 'middle', 'dominant-baseline': 'central', ...attrs },
    parent,
  );
  t.textContent = value;
  return t;
}
function glyph(g, label) {
  const cream = 'var(--cream)',
    navy = 'var(--navy)';
  if (/^[ABXY]$/.test(label)) {
    el('circle', { r: 23, fill: cream }, g);
    text(g, label, { fill: navy, 'font-size': 30, 'font-weight': 400, y: 1 });
    return;
  }
  if (/^[LR]B$/.test(label)) {
    el('rect', { x: -21, y: -13, width: 42, height: 26, rx: 13, fill: cream }, g);
    text(g, label, { fill: navy, 'font-size': 16, 'font-weight': 900, y: 1 });
    return;
  }
  if (/^[LR]T$/.test(label)) {
    const p =
      label === 'LT'
        ? 'M-15,-22 H12 Q18,-22 18,-15 V20 Q2,13 -15,22 Q-19,0 -15,-22 Z'
        : 'M15,-22 H-12 Q-18,-22 -18,-15 V20 Q-2,13 15,22 Q19,0 15,-22 Z';
    el('path', { d: p, fill: cream }, g);
    text(g, label, { fill: navy, 'font-size': 16, 'font-weight': 900, y: -2 });
    return;
  }
  const d = label.match(/^d([UDLR])$/);
  if (d) {
    const arms = { U: [0, -12], D: [0, 12], L: [-12, 0], R: [12, 0] };
    Object.entries(arms).forEach(([dir, [x, y]]) =>
      el(
        'rect',
        { x: x - 7, y: y - 7, width: 14, height: 14, rx: 4, fill: dir === d[1] ? cream : 'var(--maroon)' },
        g,
      ),
    );
    return;
  }
  const st = label.match(/^([LR])([UDLR])$/);
  if (st) {
    el('circle', { r: 14, fill: 'none', stroke: cream, 'stroke-width': 2.4 }, g);
    text(g, st[1], { fill: cream, 'font-size': 17, 'font-weight': 400, y: 1 });
    const tri = {
      U: 'M-4,-17 L4,-17 L0,-22 Z',
      D: 'M-4,17 L4,17 L0,22 Z',
      L: 'M-17,-4 L-17,4 L-22,0 Z',
      R: 'M17,-4 L17,4 L22,0 Z',
    }[st[2]];
    el('path', { d: tri, fill: cream }, g);
    return;
  }
  text(g, label, { fill: 'var(--cream)', 'font-size': 24, 'font-weight': 400, y: 1 });
}
const MAX_RINGS = 4;
function makeKey(index, label) {
  const key = document.createElement('div');
  key.className = 'key';
  key.dataset.index = index;
  // Un anillo por cada nota futura de la tecla (hasta MAX_RINGS): crecen a la vez, así se ven concéntricos.
  const rings = Array.from({ length: MAX_RINGS }, () => {
    const r = document.createElement('div');
    r.className = 'ring';
    return r;
  });
  key._rings = rings;
  const flash = document.createElement('div');
  flash.className = 'flash';
  const spinner = document.createElement('div');
  spinner.className = 'spin';
  const svg = el('svg', { viewBox: '-50 -50 100 100', class: 'face' }),
    g = el('g', {}, svg);
  const shape = C.PRESETS[L()].shapes[index],
    dia = shape === 'both' ? 47 : 41;
  if (shape !== 'circle')
    el('polygon', { points: `0,${-dia} ${dia},0 0,${dia} ${-dia},0`, class: 'stroke' }, g);
  if (shape !== 'diamond') el('circle', { r: shape === 'both' ? 33 : 31, class: 'stroke' }, g);
  if (L().startsWith('xbox')) glyph(el('g', {}, g), label);
  else text(g, label, { fill: 'var(--cream)', 'font-size': 24, 'font-weight': 400, y: 1 });
  spinner.append(svg);
  // Destello de nota acertada: baldosa gris que «salta», con rayos y una estrella de cuatro puntas (ver meter.js).
  const hit = document.createElement('div');
  hit.className = 'hit';
  hit.innerHTML =
    '<i class="rays"></i><svg class="star" viewBox="-1 -1 2 2"><path d="M0,-1 Q0.07,-0.07 1,0 Q0.07,0.07 0,1 Q-0.07,0.07 -1,0 Q-0.07,-0.07 0,-1Z"/></svg>';
  key.append(rings[0], flash, spinner, hit, ...rings.slice(1));
  key.addEventListener('pointerdown', (e) => {
    if (state.edit) drag(e, index);
    else if (mode !== 'overlay') press(index);
    else if (bridge && S.notesPress) bridge.send({ type: 'noteClick', index });
  });
  return key;
}
let prevVisible = S.visible;
function build() {
  // Send visibility change to Electron main process for overlay window control.
  if (bridge && mode !== 'overlay' && prevVisible !== S.visible) {
    prevVisible = S.visible;
    bridge.send({ type: 'overlayVisible', v: S.visible });
  }
  const stage = $('stage'),
    width = stage.clientWidth,
    height = stage.clientHeight,
    lbls = labels();
  const sig = L() + '|' + lbls.join(',');
  if (sig !== signature) {
    signature = sig;
    keys = lbls.map((l, i) => makeKey(i, l));
    $('grid').replaceChildren(...keys);
  }
  $('grid').className = L().startsWith('xbox') ? 'xb' : 'kb';
  $('grid').style.setProperty('--op', S.op);
  document.body.classList.toggle('ghost', S.ghost);
  document.body.classList.toggle('editing', state.edit);
  stage.style.visibility = S.visible || (mode !== 'overlay' && state.edit) ? 'visible' : 'hidden';
  keys.forEach((key, i) => {
    const p = C.position(i, S, width, height);
    Object.assign(key.style, {
      left: p.x + 'px',
      top: p.y + 'px',
      width: p.size + 'px',
      height: p.height + 'px',
    });
    key.classList.toggle('selected', state.edit && i === selected);
  });
  refreshEdit();
}
function centerOf(i) {
  const r = keys[i];
  if (!r) return null;
  return [r.offsetLeft + r.offsetWidth / 2, r.offsetTop + r.offsetHeight / 2];
}

// ---------- Drag-to-position (per key, per layout) ----------
function drag(e, index) {
  e.preventDefault();
  if (index !== 'meter') selected = index; // el medidor no es una tecla: no cambia la tecla seleccionada
  const stage = $('stage'),
    w = stage.clientWidth,
    h = stage.clientHeight,
    sx = e.clientX,
    sy = e.clientY,
    name = L();
  const start = { ...(S.offsets[name]?.[index] || { x: 0, y: 0 }) },
    target = e.currentTarget;
  target.setPointerCapture(e.pointerId);
  const move = (ev) => {
    const x = +(start.x + ((ev.clientX - sx) / w) * 100).toFixed(2),
      y = +(start.y + ((ev.clientY - sy) / h) * 100).toFixed(2);
    S.offsets[name] ||= {};
    S.offsets[name][index] = { x, y };
    if (mode === 'overlay') {
      bridge.send({ type: 'offset', layout: name, index, x, y });
      build();
    } else {
      save();
      if (index !== 'meter' && $('selectedKey')) {
        $('selectedKey').value = index;
        updateKeyInputs();
      }
    }
  };
  const up = () => {
    target.removeEventListener('pointermove', move);
    target.removeEventListener('pointerup', up);
  };
  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', up);
  target.addEventListener('pointercancel', up, { once: true });
}

// ---------- Frame (visuals only) ----------
function frame() {
  const t = clock();
  const lead = S.lead * 1000 * S.speed,
    toDisplay = toDisplayFn(),
    // Durante la cuenta atrás no hay ninguna anticipación: ni brillos ni guías.
    counting = state.playing && now() < state.epoch,
    active = !counting && (state.playing || state.position > 0) && !state.edit,
    pr = S.practice && state.playing && state.practice;
  const near = new Map(), // tecla → notas futuras, de la más próxima a la más lejana
    flashes = new Map();
  let armed = null; // grupo de la siguiente nota a tocar de toda la partitura
  if (active)
    for (const g of loopGroups()) {
      const dt = g.t - t;
      if (dt < -260) continue;
      if (dt > lead) break;
      const color = g.color < 0 ? S.singleColor : S.chordColors[g.color];
      for (const k of g.keys) {
        const d = toDisplay(k);
        if (d < 0) continue;
        // Práctica: las teclas del acorde ya acertadas dejan de marcarse.
        if (pr && g.t === pr.t && !pr.pending.includes(k)) continue;
        if (dt > 0) {
          if (!armed) armed = g;
          const list = near.get(d) || [];
          if (list.length < MAX_RINGS) list.push({ dt, color, armed: g === armed });
          near.set(d, list);
        } else flashes.set(d, { p: 1 + dt / 260, color });
      }
    }
  $('grid').classList.toggle('sheet', state.playing);
  const miss = new Set(pr ? pr.wrong.map(toDisplay) : []);
  keys.forEach((key, i) => {
    const flash = key.children[1],
      list = near.get(i) || [],
      f = flashes.get(i);
    key.classList.toggle('next', list.length > 0);
    // Tecla de la siguiente nota a tocar: baldosa algo mayor con halo y contorno blanco grueso (como el juego).
    key.classList.toggle('armed', list.some((n) => n.armed));
    key.classList.toggle('practice-miss', miss.has(i));
    key._rings.forEach((ring, r) => {
      const n = list[r];
      if (!n) {
        ring.style.opacity = 0;
        return;
      }
      ring.style.opacity = 0.92 * Math.min(1, (1 - n.dt / lead) / 0.08); // aparece rápido y se queda nítido
      ring.style.transform = `scale(${C.ringScale(n.dt, lead)})`;
      ring.style.setProperty('--c', n.color);
      ring.classList.toggle('armed', n.armed);
    });
    if (f) {
      flash.style.opacity = f.p;
      flash.style.transform = `scale(${1 + (1 - f.p) * 0.2})`;
      flash.style.setProperty('--c', f.color);
    } else flash.style.opacity = 0;
  });
  fxFrame(toDisplay);
  missFrame(t, toDisplay, active);
  drawGuide(t, lead, toDisplay, active);
  const left = state.playing ? C.countdownLeft(state.epoch, now()) : 0;
  $('count').hidden = !(left > 0 && S.countdown > 0);
  if (left > 0) $('count').textContent = left;
  $('status').textContent = state.edit ? tr('dragHelp') : state.playing ? `${song.name} · ${time(t)}` : '';
  if (mode !== 'overlay') {
    $('timeline').max = song.dur;
    refreshLoopMarks();
    // Mientras el usuario arrastra la barra, el reloj no la mueve (se peleaban y la barra «saltaba»).
    if (!tlDragging) $('timeline').value = C.seek(t, song.dur);
    // Tramo ya recorrido (la barra se rellena hasta el pulgar).
    $('timeline').style.setProperty('--fill', `calc(8px + (100% - 16px) * ${song.dur ? Math.max(0, Math.min(1, t / song.dur)) : 0})`);
    $('elapsed').textContent = time(t);
    $('duration').textContent = time(song.dur);
    $('play').textContent = state.playing ? tr('pause') : tr('play');
  }
  meterFrame(); // medidor de precisión (solo en el overlay)
  tlzFrame(); // vista ampliada de la barra (en la ventana de control o en su ventana flotante)
  requestAnimationFrame(frame);
}
const qPath = (q) => `M${q.a[0]},${q.a[1]} Q${q.c[0]},${q.c[1]} ${q.b[0]},${q.b[1]}`;
const STAR =
  'M0,-1 C0.12,-0.12 0.12,-0.12 1,0 C0.12,0.12 0.12,0.12 0,1 C-0.12,0.12 -0.12,0.12 -1,0 C-0.12,-0.12 -0.12,-0.12 0,-1 Z';
// Each target key gets its own curve from the nearest key of the previous step (never a ghost centroid).
function links(from, to, toDisplay) {
  const src = from.keys
    .map(toDisplay)
    .filter((d) => d >= 0)
    .map(centerOf)
    .filter(Boolean);
  return to.keys
    .map(toDisplay)
    .filter((d) => d >= 0)
    .map(centerOf)
    .filter(Boolean)
    .map((b) => {
      if (!src.length) return null;
      const a = src.reduce((m, p) =>
        Math.hypot(p[0] - b[0], p[1] - b[1]) < Math.hypot(m[0] - b[0], m[1] - b[1]) ? p : m,
      );
      return Math.hypot(a[0] - b[0], a[1] - b[1]) < 2 ? null : C.curve(a, b);
    })
    .filter(Boolean);
}
function drawGuide(t, lead, toDisplay, active) {
  const G = $('pathG');
  G.replaceChildren();
  if (!S.line || !active) return;
  const gs = loopGroups(),
    next = gs.findIndex((g) => g.t > t);
  if (next < 1) return;
  const prev = gs[next - 1],
    target = gs[next];
  if (target.t - t > lead * 1.5) return;
  const p = Math.max(0, Math.min(1, (t - prev.t) / (target.t - prev.t)));
  // Estrella de la curva, como en el juego (medida en vídeo): ~1,95 % de la altura de pantalla de punta a punta,
  // algo mayor al acercarse a la nota, y gira sobre su eje (~90°/s).
  const H = $('stage').clientHeight || 1080,
    size = 0.00975 * H * (0.94 + 0.12 * p),
    spin = (performance.now() * 0.09) % 360;
  for (const q of links(prev, target, toDisplay)) {
    const [behind, ahead] = C.split(q, p);
    el('path', { d: qPath(behind), class: 'trail' }, G);
    el('path', { d: qPath(ahead), class: 'curve' }, G);
    const [x, y] = C.pointAt(q, p);
    el('path', { d: STAR, class: 'star', transform: `translate(${x},${y}) rotate(${spin}) scale(${size})` }, G);
  }
  if (gs[next + 1] && gs[next + 1].t - t <= lead * 1.6)
    for (const q of links(target, gs[next + 1], toDisplay))
      el('path', { d: qPath(q), class: 'curve next' }, G);
}

