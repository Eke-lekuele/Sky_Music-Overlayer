// Órdenes (play, stop, overlay, edición) y entrada de teclado/mando.
// Scripts clásicos que comparten ámbito global; el orden en app.html importa.
function command(type) {
  if (type === 'play') {
    if (state.playing) {
      state.position = C.seek(clock(), song.dur);
      state.playing = false;
      silence();
    } else {
      if (state.position >= loopEnd() || state.position < loopStart()) state.position = loopStart();
      // Al empezar desde el inicio, el reloj arranca en -lead: cuando termine la cuenta atrás,
      // la señal de anticipación aparecerá desde cero y durará lo estipulado antes de la primera nota.
      // Desde el inicio de la partitura el reloj arranca en -anticipación (así la primera nota la tiene completa).
      // Desde un marcador A arranca justo en A: es el punto de inicio, y la anticipación ya viene empezada,
      // con solo el tiempo que de verdad queda hasta la nota.
      if (state.position <= loopStart()) {
        meterStart(); // empieza una pasada nueva: el medidor vuelve a cero y se muestra
        state.position = loopStart() > 0 ? loopStart() : -(S.lead * 1000 * S.speed);
      }
      unlockAudio()
        .catch(() => {})
        .finally(() => {
          state.epoch = now() + 250 + S.countdown * 1000;
          scheduledUntil = state.position - 0.001;
          state.playing = true;
          if (S.practice) practiceTarget(practiceIndexAt(state.position));
          snapshot();
        });
      return;
    }
  }
  if (type === 'stop') {
    if (state.playing) {
      // Primer toque: congela la partitura en la posición actual sin reiniciarla.
      state.position = C.seek(clock(), song.dur);
      state.playing = false;
      silence();
      snapshot();
    } else if (state.position > loopStart()) {
      // Segundo toque con la canción ya parada: reinicia desde el principio (o desde el marcador A).
      seek(loopStart());
    } else if (state.loopA > 0 || state.loopB > 0) {
      // Tercer toque: los marcadores A y B vuelven a las esquinas de la barra.
      practiceLoopReset();
      refreshLoopMarks();
      seek(0);
    }
  }
  if (type === 'toggle') {
    S.visible = !S.visible;
    // Notify Electron main process to show/hide the overlay window.
    if (bridge && mode !== 'overlay') bridge.send({ type: 'overlayVisible', v: S.visible });
    refreshSettings();
    save();
  }
  // Toggle the overlay's click-through, same as the "notesPress" checkbox.
  if (type === 'clickthrough') {
    S.notesPress = !S.notesPress;
    refreshSettings();
  }
  if (type === 'edit') return state.edit ? command('editConfirm') : startEdit();
  if (type === 'editConfirm' && state.edit) {
    state.edit = false;
    editBackup = null;
  }
  if (type === 'editCancel' && state.edit) {
    state.edit = false;
    S.offsets[L()] = editBackup || {};
    editBackup = null;
  }
  save();
  refreshEdit();
}
function startEdit() {
  editBackup = JSON.parse(JSON.stringify(S.offsets[L()] || {}));
  state.edit = true;
  S.visible = true;
  refreshSettings();
  save();
  refreshEdit();
}
function refreshEdit() {
  $('editBar').hidden = !state.edit;
  // The overlay window is click-through unless keys are being dragged.
  if (mode === 'overlay') document.body.classList.toggle('editing', state.edit);
  else {
    $('editRow').hidden = !state.edit;
    $('editStart').hidden = state.edit;
    updateKeyInputs();
  }
  // Edit mode needs mouse interaction with the overlay window.
  if (bridge && mode !== 'overlay') bridge.send({ type: 'editMode', editing: state.edit });
}

// ---------- Live input: keyboard + Xbox controller -> spin animation and sound ----------
function spin(i) {
  const k = keys[i];
  if (!k) return;
  k.classList.remove('pressed');
  void k.offsetWidth;
  k.classList.add('pressed');
}
function press(i) {
  if (i < 0 || i >= count()) return;
  spin(i);
  if (mode === 'overlay') return;
  if (bridge) bridge.send({ type: 'press', index: i });
  if (S.practice && state.playing) return practicePress(i);
  if (state.playing) meterPress(i); // modo normal: ¿nota tocada a tiempo?
  if (S.inputSound && S.volume)
    unlockAudio()
      .then(() => playAt(pitchList()[i], 0))
      .catch(() => {});
}
function handleInput(input) {
  if ((!S.input && !S.practice) || state.edit) return;
  const next = C.automaticInputLayout(S, input, state.edit);
  if (S.layout === 'auto' && next !== S.autoLayout) {
    S.autoLayout = next;
    keyOptions();
    save();
  }
  press(C.inputIndex(S, input));
}
let padPrev = new Set();
function pollPads() {
  const pollHere = mode === 'overlay' ? S.visible : !(bridge && S.visible);
  if ((!S.input && !S.practice) || !pollHere || !navigator.getGamepads) {
    padPrev = new Set();
    return;
  }
  const down = new Set();
  for (const p of navigator.getGamepads()) {
    if (!p) continue;
    for (const [name, src] of Object.entries(C.PAD)) {
      const on = Array.isArray(src)
        ? (p.axes[src[0]] || 0) * src[1] > 0.6
        : (p.buttons[src]?.value || 0) > 0.5;
      if (on) down.add(name);
    }
  }
  for (const b of down)
    if (!padPrev.has(b)) {
      if (mode === 'overlay') bridge && bridge.send({ type: 'pad', button: b });
      else handleInput({ button: b });
    }
  padPrev = down;
}
document.addEventListener('keydown', (e) => {
  if (mode === 'overlay' || e.repeat || hookActive || e.target.matches('input,select,textarea')) return;
  handleInput({ code: e.code });
});

