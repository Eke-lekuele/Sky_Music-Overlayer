// Carga de muestras y programación del sonido (solo ventana principal).
// Scripts clásicos que comparten ámbito global; el orden en app.html importa.
// ---------- Instruments (real Sky samples, scheduled on the audio clock; control renderer only) ----------
function loadSample(inst, i) {
  // Desktop packages materialize these assets locally; the preview uses their CDN pointers.
  const file = C.sample(i, inst);
  const response = fetch(file);
  return response
    .then((r) => {
      if (!r.ok) throw new Error('Sample unavailable');
      return r.arrayBuffer();
    })
    .then((b) => audio.decodeAudioData(b))
    .then(
      (b) => {
        banks[inst].buffers[i] = b;
      },
      () => {},
    );
}
let master; // volumen general: se puede cambiar en vivo sin tocar las notas que están sonando
async function unlockAudio() {
  if (mode === 'overlay') return;
  if (!audio) {
    audio = new AudioContext({ latencyHint: 'interactive' });
    master = audio.createGain();
    master.gain.value = S.volume;
    master.connect(audio.destination);
  }
  if (audio.state !== 'running') await audio.resume();
  const inst = S.instrument;
  if (!banks[inst]) {
    banks[inst] = { buffers: [] };
    banks[inst].ready = Promise.all(
      Array.from({ length: C.instrument(inst).count }, (_, i) => loadSample(inst, i)),
    );
  }
  await banks[inst].ready;
}
function silence() {
  sources.forEach((s) => {
    try {
      s.stop();
    } catch {}
  });
  sources = [];
  scheduledUntil = clock() - 0.001;
}
function playAt(k, when) {
  const b = banks[S.instrument]?.buffers[k];
  if (!audio || !b) return;
  const src = audio.createBufferSource();
  src.buffer = b;
  src.connect(master);
  src._at = Math.max(audio.currentTime, when); // cuándo empieza (reloj de audio), para poder reprogramar solo lo futuro
  src.start(src._at);
  sources.push(src);
  src.onended = () => {
    sources = sources.filter((s) => s !== src);
    src.disconnect();
  };
}
// Volumen en vivo, con un pequeño fundido para evitar chasquidos.
function applyVolume() {
  if (master) master.gain.setTargetAtTime(S.volume, audio.currentTime, 0.015);
}
// Cambio de velocidad o de latencia con la canción sonando: las notas que ya empezaron siguen sonando y
// solo se reprograman las que aún no habían empezado (antes se cortaba todo en cada movimiento del deslizador).
function retimeAudio() {
  if (!audio) return;
  const at = audio.currentTime;
  sources = sources.filter((s) => {
    if (s._at <= at) return true;
    try {
      s.stop();
    } catch {}
    return false;
  });
  scheduledUntil = clock();
}
function schedule(t) {
  const horizon = t + 200 * S.speed;
  // Cuenta atrás activa: no se programa ni suena ninguna nota hasta que termine.
  if (state.playing && now() < state.epoch) return;
  // Modo práctica: el fondo no suena solo; únicamente tus notas correctas.
  if (S.practice) {
    scheduledUntil = horizon;
    return;
  }
  if (!state.playing || !S.sound || !S.volume || !audio || audio.state !== 'running') {
    scheduledUntil = horizon;
    return;
  }
  const out = audio.outputLatency || audio.baseLatency || 0;
  for (const g of C.due(loopGroups(), scheduledUntil, t, horizon))
    for (const k of g.keys)
      playAt(k, audio.currentTime + (g.t - t) / S.speed / 1000 - out + S.latency / 1000);
  scheduledUntil = horizon;
}
function seek(value) {
  state.position = C.seek(value, song.dur);
  if (S.practice && state.playing) practiceTarget(practiceIndexAt(state.position));
  state.epoch = now();
  silence();
  scheduledUntil = state.position - 0.001;
  snapshot();
}
// Runs on a timer (not requestAnimationFrame) so repeat and audio keep going when the window is in the background.
function tick() {
  if (mode === 'overlay') return;
  let t = clock();
  if (state.playing && t >= loopEnd()) {
    if (S.repeat) {
      // Con cuenta atrás configurada, la repetición también la respeta y arranca como un inicio normal
      // (con la señal de anticipación). Sin cuenta atrás se repite al instante, como siempre.
      const wait = S.countdown * 1000;
      meterStart(); // otra pasada: el medidor vuelve a cero
      const from = loopStart(); // inicio de la partitura, o marcador A
      // Igual que al dar Play: desde un marcador A se empieza justo en A, sin retroceder la anticipación.
      state.position = from > 0 ? from : wait > 0 ? -(S.lead * 1000 * S.speed) : 0;
      state.epoch = now() + wait;
      silence();
      scheduledUntil = state.position - 0.001;
      if (S.practice) practiceTarget(practiceIndexAt(from));
      snapshot();
    } else {
      state.playing = false;
      seek(loopEnd());
    }
    t = clock();
  }
  schedule(t);
}

