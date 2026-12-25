// Vista ampliada de la barra de posición (clic derecho sobre la barra): la partitura entera en grande, con
// regla de tiempo, densidad de notas, zoom con la rueda, marcadores A/B y salto a cualquier punto.
// En Electron se abre en una ventana flotante propia, más ancha que el panel (zoomWin = true en ella);
// sin Electron se abre como ventana emergente dentro de la página.
// Scripts clásicos que comparten ámbito global; el orden en app.html importa.
const zoomWin = new URLSearchParams(location.search).get('zoom') === '1';
if (zoomWin) document.body.classList.add('zoom');
const TLZ_RULER = 24; // alto (px) de la regla superior; arrastrarla desplaza la vista
const TLZ_MIN_SPAN = 2000; // zoom máximo: 2 s en pantalla
const tlz = { open: zoomWin, v0: 0, v1: 1, panning: false };
const tlzSpan = () => tlz.v1 - tlz.v0;
// Mantiene la ventana visible dentro de la canción y con un tamaño válido.
function tlzClamp() {
  const dur = song.dur,
    span = Math.max(Math.min(TLZ_MIN_SPAN, dur), Math.min(dur, tlzSpan()));
  tlz.v0 = Math.max(0, Math.min(dur - span, tlz.v0));
  tlz.v1 = tlz.v0 + span;
}
const tlzMsAt = (x) => {
  const r = $('tlzCanvas').getBoundingClientRect();
  return tlz.v0 + Math.max(0, Math.min(1, (x - r.left) / Math.max(1, r.width))) * tlzSpan();
};
function tlzFit() {
  tlz.v0 = 0;
  tlz.v1 = song.dur;
}
function tlzOpen() {
  tlzFit();
  if (bridge && !zoomWin) {
    // Ventana flotante centrada sobre la barra y el doble de ancha que el panel.
    const r = $('tlwrap').getBoundingClientRect();
    bridge.send({
      type: 'zoomOpen',
      cx: window.screenX + window.outerWidth / 2,
      cy: window.screenY + (window.outerHeight - window.innerHeight) + r.top + r.height / 2,
    });
    return;
  }
  tlz.open = true;
  $('tlZoom').hidden = false;
}
function tlzClose() {
  if (zoomWin) return bridge.send({ type: 'zoomClose' });
  tlz.open = false;
  $('tlZoom').hidden = true;
}
// Ir a un punto de la partitura (la ventana flotante se lo pide a la ventana de control).
const tlzSeek = (ms) => (zoomWin ? bridge.send({ type: 'zoomSeek', ms }) : seek(ms));
// Separación entre marcas de la regla: la primera que deja al menos ~80 px entre ellas.
function tlzStep(span, width) {
  const steps = [250, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000, 300000, 600000];
  return steps.find((s) => (s / span) * width >= 80) || steps[steps.length - 1];
}
const tlzLabel = (ms, step) => {
  const base = time(ms);
  return step < 1000 ? `${base}.${Math.floor((Math.max(0, ms) % 1000) / 100)}` : base;
};
// Se llama en cada fotograma; solo trabaja con la vista abierta.
function tlzFrame() {
  if (!tlz.open) return;
  const t = clock(),
    dur = song.dur,
    key = song.name + '|' + dur;
  if (tlz.key !== key) {
    tlz.key = key; // otra partitura: se vuelve a ver entera
    tlzFit();
  }
  // Con zoom y reproduciendo, la vista sigue al cursor de reproducción.
  if (state.playing && !tlz.panning && tlzSpan() < dur && (t > tlz.v1 - tlzSpan() * 0.08 || t < tlz.v0)) {
    tlz.v0 = t - tlzSpan() * 0.25;
    tlz.v1 = tlz.v0 + tlzSpan();
  }
  tlzClamp();
  const span = tlzSpan(),
    cv = $('tlzCanvas'),
    w = cv.clientWidth,
    h = cv.clientHeight,
    dpr = window.devicePixelRatio || 1;
  // Marcadores A/B en su sitio (ocultos si quedan fuera de la parte visible).
  for (const [id, ms] of [
    ['zMarkA', loopStart()],
    ['zMarkB', loopEnd()],
  ]) {
    const p = (ms - tlz.v0) / span;
    $(id).hidden = p < -0.01 || p > 1.01;
    $(id).style.setProperty('--p', p);
  }
  if (!w || !h || !cv.getContext) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const g = cv.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const x = (ms) => ((ms - tlz.v0) / span) * w;
  g.fillStyle = '#14131a';
  g.fillRect(0, 0, w, h);
  // Densidad de notas: cuántas notas caen en cada franja de ~3 px.
  const bins = Math.max(1, Math.floor(w / 3)),
    count = new Array(bins).fill(0);
  for (const grp of groups) {
    const b = Math.floor(((grp.t - tlz.v0) / span) * bins);
    if (b >= 0 && b < bins) count[b] += grp.keys.length;
  }
  const peak = Math.max(1, ...count),
    area = h - TLZ_RULER - 6;
  g.fillStyle = 'rgba(245, 213, 138, 0.75)';
  count.forEach((c, i) => {
    if (!c) return;
    const bh = Math.max(2, Math.pow(c / peak, 0.6) * area);
    g.fillRect((i / bins) * w, h - 4 - bh, Math.max(1, w / bins - 1), bh);
  });
  // Fuera del tramo A–B, atenuado.
  g.fillStyle = 'rgba(8, 10, 18, 0.62)';
  const xa = x(loopStart()),
    xb = x(loopEnd());
  if (xa > 0) g.fillRect(0, TLZ_RULER, Math.min(w, xa), h - TLZ_RULER);
  if (xb < w) g.fillRect(Math.max(0, xb), TLZ_RULER, w - Math.max(0, xb), h - TLZ_RULER);
  // Regla de tiempo.
  g.fillStyle = 'rgba(255, 255, 255, 0.06)';
  g.fillRect(0, 0, w, TLZ_RULER);
  const step = tlzStep(span, w);
  g.font = '11px system-ui, sans-serif';
  g.textBaseline = 'middle';
  g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  g.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (let m = Math.ceil(tlz.v0 / step) * step; m <= tlz.v1; m += step) {
    const px = Math.round(x(m)) + 0.5;
    g.beginPath();
    g.moveTo(px, TLZ_RULER - 7);
    g.lineTo(px, TLZ_RULER);
    g.stroke();
    g.fillText(tlzLabel(m, step), px + 4, TLZ_RULER / 2 - 1);
  }
  // Cursor de reproducción.
  const px = Math.round(x(t)) + 0.5;
  if (px >= 0 && px <= w) {
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(px, 0);
    g.lineTo(px, h);
    g.stroke();
    g.lineWidth = 1;
  }
}
// Eventos de la gráfica y de los marcadores (iguales en la ventana flotante y en la emergente).
function tlzBind() {
  const cv = $('tlzCanvas');
  // Rueda: zoom alrededor del puntero.
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = cv.getBoundingClientRect(),
        f = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
        anchor = tlz.v0 + f * tlzSpan(),
        span = tlzSpan() * Math.exp(e.deltaY * 0.0015);
      tlz.v0 = anchor - f * span;
      tlz.v1 = tlz.v0 + span;
      tlzClamp();
    },
    { passive: false },
  );
  // Doble clic: volver a ver toda la partitura.
  cv.addEventListener('dblclick', tlzFit);
  // Clic o arrastre en la gráfica: ir a ese punto. Arrastrar la regla: desplazar la vista.
  cv.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    cv.setPointerCapture(e.pointerId);
    const r = cv.getBoundingClientRect(),
      pan = e.clientY - r.top < TLZ_RULER,
      startX = e.clientX,
      startV0 = tlz.v0,
      span = tlzSpan();
    tlz.panning = pan;
    if (!pan) tlzSeek(Math.round(tlzMsAt(e.clientX)));
    const move = (ev) => {
      if (pan) {
        tlz.v0 = startV0 - ((ev.clientX - startX) / r.width) * span;
        tlz.v1 = tlz.v0 + span;
        tlzClamp();
      } else tlzSeek(Math.round(tlzMsAt(ev.clientX)));
    };
    const up = () => {
      tlz.panning = false;
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointercancel', up);
    };
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
  });
  // Los marcadores se agarran por su letra.
  for (const [id, which] of [
    ['zMarkA', 'a'],
    ['zMarkB', 'b'],
  ]) {
    const letter = $(id).querySelector('.lm-letter');
    letter.addEventListener('pointerdown', (e) => {
      if (!zoomWin) return loopDrag(which, letter, e, tlzMsAt);
      // En la ventana flotante el estado vive en la de control: se mueve aquí (para que responda al
      // instante) y se le avisa para que lo aplique de verdad.
      e.preventDefault();
      letter.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const ms = tlzMsAt(ev.clientX);
        loopSet(which, ms);
        bridge.send({ type: 'zoomLoop', which, ms });
      };
      const up = () => {
        letter.removeEventListener('pointermove', move);
        letter.removeEventListener('pointerup', up);
        letter.removeEventListener('pointercancel', up);
        bridge.send({ type: 'zoomLoopEnd' });
      };
      letter.addEventListener('pointermove', move);
      letter.addEventListener('pointerup', up);
      letter.addEventListener('pointercancel', up);
    });
  }
  // Cerrar: clic derecho o Esc.
  document.addEventListener('contextmenu', (e) => {
    if (!tlz.open) return;
    e.preventDefault();
    tlzClose();
  });
  document.addEventListener('keydown', (e) => {
    if (tlz.open && e.key === 'Escape') tlzClose();
  });
}
// Ventana de control: el clic derecho sobre la barra abre la vista ampliada.
function initTimelineZoom() {
  $('tlwrap').addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tlz.open) tlzOpen();
  });
  $('tlZoom').addEventListener('click', (e) => {
    if (e.target === $('tlZoom')) tlzClose();
  });
  tlzBind();
}
// Ventana flotante: ocupa toda la ventana con la barra y espera los snapshots de la de control.
function initZoomWindow() {
  $('tlZoom').hidden = false;
  tlzFit();
  tlzBind();
}
