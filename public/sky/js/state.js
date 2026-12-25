// Estado compartido, ajustes guardados, guardar y sincronizar ventanas.
// Scripts clásicos que comparten ámbito global; el orden en app.html importa.
const C = window.SkyCore,
  mode = new URLSearchParams(location.search).get('mode') || 'control',
  bridge = window.skyBridge;
document.documentElement.className = mode;
document.body.className = mode;
const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const now = () => performance.timeOrigin + performance.now();
let saved;
try {
  saved = JSON.parse(localStorage.getItem('skyOverlaySettings') || '{}');
} catch {}
let S = C.startup(saved);
let userSongs;
try {
  userSongs = JSON.parse(localStorage.getItem('skyLibrary') || '[]');
} catch {
  userSongs = [];
}
const examples = C.EXAMPLES.map((e) => ({ id: e.id, cat: 'examples', song: C.parseSong(e.text, e.name) }));
const allSongs = () => [...examples, ...userSongs.map((u) => ({ ...u, cat: 'mine' }))];
let song = (allSongs().find((x) => x.id === S.songId) || examples[0]).song;
let state = { playing: false, position: 0, epoch: now(), edit: false, loopA: 0, loopB: 0, meterHits: 0 };
let keys = [],
  signature = '',
  selected = 0,
  groups = [],
  editBackup = null,
  hookActive = false,
  libCat = 'all';
let audio,
  banks = {},
  sources = [],
  scheduledUntil = -1;
const tr = (k) => C.t(S.lang, k);
const L = () => C.activeLayout(S);
// El reloj no avanza durante la cuenta atrás: epoch marca su fin, así que el tiempo transcurrido se recorta a 0 hasta entonces.
// En práctica, además, se detiene 1 ms antes de la nota pendiente (state.practice.t) hasta que se toca.
const clock = () => {
  if (!state.playing) return state.position;
  const t = state.position + Math.max(0, now() - state.epoch) * S.speed;
  return S.practice && state.practice ? Math.min(t, state.practice.t - 1) : t;
};
const time = (ms) =>
  `${Math.floor(Math.max(0, ms) / 60000)}:${String(Math.floor(Math.max(0, ms) / 1000) % 60).padStart(2, '0')}`;
const count = () => C.noteCount(S);
const pitchList = () => C.pitches(S);
const toDisplayFn = () => {
  const list = pitchList();
  return (k) => list.indexOf(k);
};
function regroup() {
  groups = C.groups(C.playable(song.notes, count()), S.chordWindow, S.chordColors.length);
}
// La partitura (miles de notas) solo viaja al overlay cuando cambia o cuando una ventana nueva la pide (`full`);
// el resto de snapshots llevan solo ajustes y estado, que es lo que cambia constantemente.
let sentSong = null;
function snapshot(full = false) {
  if (!bridge || mode === 'overlay') return;
  const msg = { type: 'snapshot', S, state };
  if (full || song !== sentSong) {
    msg.song = song;
    sentSong = song;
  }
  bridge.send(msg);
}
// Para deslizadores que se mueven decenas de veces por segundo: el aviso al overlay se agrupa (cada 100 ms).
let snapTimer = 0;
function snapshotSoon() {
  if (snapTimer) return;
  snapTimer = setTimeout(() => {
    snapTimer = 0;
    snapshot();
  }, 100);
}
function persist() {
  const persisted = { ...S, visible: false, offsets: { ...S.offsets } };
  if (state.edit) persisted.offsets[L()] = editBackup || {};
  localStorage.setItem('skyOverlaySettings', JSON.stringify(persisted));
}
function save() {
  persist();
  regroup();
  build();
  snapshot();
}
// Guardado ligero (volumen, velocidad, anticipación…): no cambia las notas ni la disposición de las teclas,
// así que no hace falta reagrupar ni redibujar; solo guardar y avisar al overlay de forma agrupada.
function saveLight() {
  persist();
  snapshotSoon();
}

