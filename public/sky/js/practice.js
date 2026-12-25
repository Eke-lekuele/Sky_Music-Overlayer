// Modo práctica: la partitura corre con normalidad pero se detiene en cada nota hasta que la toques.
// Scripts clásicos que comparten ámbito global; el orden en app.html importa.
// state.practice = { t, pending, wrong, hits } (nota pendiente, teclas que faltan, teclas falladas y,
// en modo estricto, cuándo se tocó cada tecla del acorde) viaja en el snapshot al overlay;
// clock() (state.js) usa state.practice.t como tope. Sin pendiente (null), la partitura corre libre hasta el final.
// Modo estricto: margen (ms) en el que deben sonar todas las notas de un acorde para darlo por tocado.
const PRACTICE_STRICT_MS = 150;
// Primer grupo que aún no se ha tocado desde la posición dada (groups.length si no queda ninguno).
function practiceIndexAt(pos) {
  const from = Math.max(pos, loopStart());
  const i = groups.findIndex((g) => g.t >= from);
  return i < 0 ? groups.length : i;
}
// Fija el grupo `idx` como la próxima nota a tocar (null si ya no queda ninguna).
function practiceTarget(idx) {
  const g = groups[idx];
  // Más allá del marcador B ya no hay notas que tocar: el reloj corre libre hasta el final del tramo.
  state.practice = g && g.t <= loopEnd() ? { t: g.t, pending: [...g.keys], wrong: [], hits: {} } : null;
}
// Llamado desde press() con cualquier entrada (teclado, mando o nota tocada con el ratón).
// Acierto: suena y se marca la tecla; con el grupo completo se libera el reloj hasta la siguiente nota.
// Cualquier otra tecla queda marcada en rojo (wrong) hasta que aciertes una nota.
function practicePress(i) {
  const p = state.practice;
  if (!p || now() < state.epoch) return; // sin objetivo, o aún en la cuenta atrás
  const pitch = pitchList()[i],
    at = p.pending.indexOf(pitch);
  if (at < 0) {
    // Una tecla de este mismo acorde que ya habías acertado no cuenta como fallo.
    const g = groups.find((x) => x.t === p.t);
    if (g && g.keys.includes(pitch)) return;
    p.dirty = true; // un fallo en esta nota: no suma al medidor de precisión
    meterStreak = 0;
    if (!p.wrong.includes(pitch)) {
      p.wrong.push(pitch);
      snapshot();
    }
    return;
  }
  p.wrong = []; // acertar rectifica: desaparece el marcado en rojo
  if (S.volume && (S.sound || S.inputSound))
    unlockAudio()
      .then(() => playAt(pitch, 0))
      .catch(() => {});
  const g = groups.find((x) => x.t === p.t);
  let done;
  if (S.practiceStrict && g && g.keys.length > 1) {
    // Estricto: el acorde solo cuenta si todas sus notas se tocan casi a la vez. Las pulsaciones sueltas
    // caducan y el acorde sigue como si no se hubiera tocado nada.
    const when = now();
    p.hits = p.hits || {};
    p.hits[pitch] = when;
    for (const k of Object.keys(p.hits)) if (when - p.hits[k] > PRACTICE_STRICT_MS) delete p.hits[k];
    done = g.keys.every((k) => k in p.hits);
    if (done && !p.dirty) for (const k of g.keys) meterCredit(p.t, k);
    if (done) for (const k of g.keys) fxPush(k, p.dirty ? 0.6 : 1, 1, p.t); // el acorde completo destella en todas sus teclas
  } else {
    p.pending.splice(p.pending.indexOf(pitch), 1);
    done = !p.pending.length;
    if (!p.dirty) meterCredit(p.t, pitch); // acierto sin fallos previos en esta nota
    fxPush(pitch, p.dirty ? 0.6 : 1, 1, p.t); // el destello sale siempre que la tecla es la correcta
  }
  if (done) {
    // Se ancla el reloj donde está parado y se suelta hasta la siguiente nota.
    state.position = clock();
    state.epoch = now();
    practiceTarget(groups.findIndex((g) => g.t === p.t) + 1);
  }
  snapshot();
}
// Casilla «Práctica»: con la partitura sonando, la activa o desactiva sin saltos en la posición.
function setPractice(on) {
  if (state.playing) {
    const t = C.seek(clock(), song.dur);
    silence();
    S.practice = on;
    meterReset();
    state.position = t;
    state.epoch = now();
    scheduledUntil = t - 0.001;
    if (on) practiceTarget(practiceIndexAt(t));
    else state.practice = null;
  } else {
    S.practice = on;
    meterReset();
  }
  refreshPracticeUi();
  save();
}
// El modo estricto solo tiene sentido con la práctica activada: si no, su casilla queda bloqueada (en gris).
function refreshPracticeUi() {
  if (mode === 'overlay') return;
  $('practiceStrict').disabled = !S.practice;
}

// ---------- Tramo A–B ----------
// Dos marcadores sobre la barra de posición acotan un tramo de la partitura (en modo normal y en práctica).
// Se guardan en state (ms) y no en los ajustes: valen hasta cambiar de partitura o devolverlos a los extremos.
// loopB = 0 significa «hasta el final». Con «repetir» activado, solo se repite ese tramo.
const LOOP_MIN_GAP = 500;
let tlDragging = false; // el usuario está arrastrando la barra de posición: el reloj no debe pelearse con él
function loopStart() {
  return state.loopA || 0;
}
function loopEnd() {
  return state.loopB > 0 ? Math.min(state.loopB, song.dur) : song.dur;
}
function practiceLoopReset() {
  state.loopA = 0;
  state.loopB = 0;
}
// Grupos de notas dentro del tramo.
let loopMemo = { g: null, a: -1, b: -1, v: [] };
function loopGroups() {
  const a = loopStart(),
    b = loopEnd();
  if (loopMemo.g !== groups || loopMemo.a !== a || loopMemo.b !== b)
    loopMemo = { g: groups, a, b, v: groups.filter((g) => g.t >= a && g.t <= b) };
  return loopMemo.v;
}
// Coloca los marcadores sobre la barra.
function refreshLoopMarks() {
  for (const [id, ms] of [
    ['markA', loopStart()],
    ['markB', loopEnd()],
  ])
    $(id).style.setProperty('--p', song.dur ? ms / song.dur : 0);
}
// Tras mover un marcador: si la posición queda fuera del tramo, se vuelve al marcador A.
function loopChanged() {
  const pos = state.playing ? clock() : state.position;
  meterReset(); // el tramo ha cambiado: otra cuenta de notas
  if (pos < loopStart() || pos > loopEnd()) seek(loopStart());
  else snapshot();
}
// Coloca un marcador en `ms` (A no pasa de B ni al revés: siempre queda un mínimo entre ambos).
function loopSet(which, ms) {
  ms = Math.round(Math.max(0, Math.min(song.dur, ms)));
  const gap = Math.min(LOOP_MIN_GAP, song.dur / 2);
  if (which === 'a') state.loopA = Math.max(0, Math.min(ms, loopEnd() - gap));
  else state.loopB = Math.min(song.dur, Math.max(ms, loopStart() + gap));
}
// Arrastre de un marcador (se agarra por su letra). `toMs` convierte la X del puntero en milisegundos de la partitura
// (distinto en la barra normal y en la vista ampliada).
function loopDrag(which, el, e, toMs) {
  e.preventDefault();
  el.setPointerCapture(e.pointerId);
  let lastSnap = 0;
  const move = (ev) => {
    loopSet(which, toMs(ev.clientX));
    if (now() - lastSnap > 120) {
      lastSnap = now();
      snapshot();
    }
  };
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    loopChanged();
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}
function initLoopMarks() {
  // El carril del control va de medio pulgar a medio pulgar (8 px a cada lado).
  const toMs = (x) => {
    const r = $('timeline').getBoundingClientRect();
    return Math.max(0, Math.min(1, (x - r.left - 8) / Math.max(1, r.width - 16))) * song.dur;
  };
  for (const [id, which] of [
    ['markA', 'a'],
    ['markB', 'b'],
  ])
    $(id)
      .querySelector('.lm-letter')
      .addEventListener('pointerdown', (e) => loopDrag(which, e.currentTarget, e, toMs));
  // Barra de posición: mientras se arrastra, el reloj no sobrescribe el valor.
  const tl = $('timeline');
  tl.addEventListener('pointerdown', (e) => {
    if (e.button === 0) tlDragging = true;
  });
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => (tlDragging = false));
}
