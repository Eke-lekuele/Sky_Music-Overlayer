// Atajos, eventos, mensajes entre ventanas y arranque (se carga el último).
// Scripts clásicos que comparten ámbito global; el orden en app.html importa.
function registerShortcuts() {
  if (bridge) bridge.send({ type: 'shortcuts', shortcuts: S.shortcuts });
}
function accelerator(e) {
  const special = {
    ' ': 'Space',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    Escape: 'Esc',
    Control: '',
    Shift: '',
    Alt: '',
    Meta: '',
  };
  const key = special[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  if (!key) return '';
  return [
    ...(e.ctrlKey ? ['Control'] : []),
    ...(e.altKey ? ['Alt'] : []),
    ...(e.shiftKey ? ['Shift'] : []),
    ...(e.metaKey ? ['Super'] : []),
    key,
  ].join('+');
}
if (mode !== 'overlay') {
  translate();
  refreshSettings();
  const tabs = ['player', 'customize', 'shortcuts'];
  tabs.forEach(
    (tab) =>
      ($('tab-' + tab).onclick = () =>
        tabs.forEach((t) => {
          $(t).hidden = t !== tab;
          $('tab-' + t).setAttribute('aria-selected', String(t === tab));
        })),
  );
  $('openLibrary').onclick = () => {
    renderLibrary();
    showView('libraryView');
  };
  $('closeLibrary').onclick = () => showView('mainView');
  $('libSearch').oninput = renderLibrary;
  $('libStars').onchange = renderLibrary;
  $('libCats')
    .querySelectorAll('button')
    .forEach(
      (b) =>
        (b.onclick = () => {
          libCat = b.dataset.cat;
          renderLibrary();
        }),
    );
  $('file').onchange = () => {
    importFiles([...$('file').files]);
    $('file').value = '';
  };
  $('lang').onchange = () => {
    S.lang = $('lang').value;
    translate();
    save();
  };
  $('instrument').onchange = () => {
    if (state.edit) command('editConfirm');
    silence();
    S.instrument = $('instrument').value;
    instrumentOptions();
    keyOptions();
    save();
    unlockAudio().catch(() => {});
  };
  const LIGHT_SLIDERS = ['volume', 'speed', 'latency', 'lead', 'countdown', 'meterSize'];
  Object.entries(sliders).forEach(([k, f]) => {
    $(k).oninput = () => {
      if (k === 'speed') {
        state.position = C.seek(clock(), song.dur);
        state.epoch = now();
      }
      S[k] = sliderVal[k] ? sliderVal[k](+$(k).value) : +$(k).value;
      $(k + 'V').textContent = f(S[k]);
      if (LIGHT_SLIDERS.includes(k)) {
        // Sin cortar el sonido ni redibujar: volumen en vivo y, con velocidad/latencia, solo se reprograman
        // las notas que aún no han empezado.
        if (k === 'volume') applyVolume();
        if (k === 'speed' || k === 'latency') retimeAudio();
        saveLight();
      } else save();
    };
    // Al soltar el deslizador: guardado completo, por si quedó algo pendiente.
    $(k).onchange = () => save();
  });
  checks.forEach((k) => {
    const el = $(k);
    el.onchange = () => {
      S[k] = el.checked;
      save();
    };
    // Tras clickear, soltar el foco: la checkbox debe actuar como un botón y no
    // capturar las teclas siguientes (Espacio/Esc volverían a activarla).
    el.addEventListener('click', () => el.blur());
  });
  // Práctica necesita recalcular el cursor al activarse o desactivarse con la partitura sonando.
  $('practice').onchange = () => setPractice($('practice').checked);

  const playMenu = $('playMenu');
  const closePlayMenu = () => {
    playMenu.hidden = true;
    $('playMenuBtn').setAttribute('aria-expanded', 'false');
  };
  $('playMenuBtn').onclick = () => {
    const open = playMenu.hidden;
    playMenu.hidden = !open;
    $('playMenuBtn').setAttribute('aria-expanded', String(open));
  };
  document.addEventListener('pointerdown', (e) => {
    if (!playMenu.hidden && !e.target.closest('.playwrap')) closePlayMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !playMenu.hidden) closePlayMenu();
  });
  [['optSound', 'sound'], ['optRepeat', 'repeat']].forEach(([id, k]) => {
    $(id).onclick = () => {
      S[k] = !S[k];
      if (k === 'sound') {
        silence();
        unlockAudio().catch(() => {});
      }
      refreshPlayMenu();
      save();
      closePlayMenu();
    };
  });
  $('singleColor').oninput = () => {
    S.singleColor = $('singleColor').value;
    save();
  };
  [0, 1, 2].forEach(
    (i) =>
      ($('chord' + i).oninput = () => {
        S.chordColors[i] = $('chord' + i).value;
        save();
      }),
  );
  $('layout').onchange = () => {
    if (state.edit) command('editConfirm');
    S.layout = $('layout').value;
    keyOptions();
    save();
  };
  $('selectedKey').onchange = () => {
    selected = +$('selectedKey').value;
    updateKeyInputs();
    build();
  };
  $('pitch').onchange = () => {
    const list = (S.pitches[L()] ||= pitchList()),
      next = +$('pitch').value,
      old = list[selected],
      other = list.indexOf(next);
    if (other >= 0) list[other] = old;
    list[selected] = next;
    save();
  };
  ['keyX', 'keyY'].forEach(
    (id, i) =>
      ($(id).oninput = () => {
        const value = Number($(id).value);
        if (!Number.isFinite(value)) return;
        S.offsets[L()] ||= {};
        S.offsets[L()][selected] ||= { x: 0, y: 0 };
        S.offsets[L()][selected][i ? 'y' : 'x'] = value;
        save();
      }),
  );
  $('resetKey').onclick = () => {
    if (S.offsets[L()]) delete S.offsets[L()][selected];
    updateKeyInputs();
    save();
  };
  // «Restablecer diseño completo»: pide confirmación y devuelve también los colores de anticipación.
  const confirmReset = $('confirmReset');
  $('resetLayout').onclick = () => (confirmReset.hidden = false);
  $('resetNo').onclick = () => (confirmReset.hidden = true);
  confirmReset.onclick = (e) => {
    if (e.target === confirmReset) confirmReset.hidden = true;
  };
  $('resetYes').onclick = () => {
    confirmReset.hidden = true;
    // Velocidad: con la canción sonando, se ancla el reloj antes de cambiarla para que no dé un salto.
    if (state.playing) {
      state.position = C.seek(clock(), song.dur);
      state.epoch = now();
    }
    ['speed', 'volume', 'lead', 'latency', 'countdown', 'size', 'gap', 'top', 'offX', 'op', 'ghost', 'line', 'meter', 'meterSize', 'singleColor'].forEach((k) => (S[k] = C.DEFAULTS[k]));
    S.chordColors = [...C.DEFAULTS.chordColors];
    practiceLoopReset(); // también devuelve los marcadores A/B a los extremos de la barra
    meterReset(); // y borra los resultados del medidor de precisión
    refreshLoopMarks();
    S.offsets[L()] = {};
    delete S.pitches[L()];
    refreshSettings();
    applyVolume();
    retimeAudio();
    save();
  };
  ['play', 'stop'].forEach((k) => ($(k).onclick = () => command(k)));
  $('timeline').oninput = () => seek($('timeline').value);
  initLoopMarks();
  initTimelineZoom();
  $('editStart').onclick = () => command('edit');
  $('editConfirm').onclick = () => command('editConfirm');
  $('editCancel').onclick = () => command('editCancel');
  Object.keys(S.shortcuts).forEach(
    (action) =>
      ($('shortcut-' + action).onkeydown = (e) => {
        e.preventDefault();
        const value = accelerator(e);
        if (!value) return;
        if (Object.entries(S.shortcuts).some(([k, v]) => k !== action && v === value)) {
          $('shortcutStatus').textContent = tr('scTaken');
          return;
        }
        S.shortcuts[action] = value;
        refreshSettings();
        save();
        registerShortcuts();
      }),
  );
  $('resetShortcuts').onclick = () => {
    S.shortcuts = { ...C.DEFAULTS.shortcuts };
    refreshSettings();
    save();
    registerShortcuts();
  };
  document.addEventListener('keydown', (e) => {
    if (bridge || e.target.matches('input,select,textarea')) return;
    const action = Object.keys(S.shortcuts).find((k) => S.shortcuts[k] === accelerator(e));
    if (action) {
      e.preventDefault();
      command(action);
    }
  });
  document.addEventListener('pointerdown', () => unlockAudio().catch(() => {}), { once: true });
  registerShortcuts();
  if (bridge) {
    bridge.send({ type: 'overlayDisplay', id: S.overlayDisplay }); // pantalla elegida la última vez
    bridge.send({ type: 'getDisplays' });
    $('overlayDisplay').onchange = () => {
      S.overlayDisplay = $('overlayDisplay').value;
      bridge.send({ type: 'overlayDisplay', id: S.overlayDisplay });
      save();
      $('overlayDisplay').blur();
    };
  }
} else translate();
$('editConfirm2').onclick = () =>
  mode === 'overlay'
    ? bridge && bridge.send({ type: 'editCommand', action: 'editConfirm' })
    : command('editConfirm');
$('editCancel2').onclick = () =>
  mode === 'overlay'
    ? bridge && bridge.send({ type: 'editCommand', action: 'editCancel' })
    : command('editCancel');
let overlayGroupKey = '';
if (bridge)
  bridge.on((msg) => {
    if (mode === 'overlay' && msg.type === 'snapshot') {
      const lang = S.lang;
      S = C.settings(msg.S);
      S.visible = msg.S.visible;
      if (msg.song) song = msg.song; // la partitura solo llega cuando cambia
      state = msg.state;
      // Reagrupar las notas solo si algo que las afecta ha cambiado.
      const gkey = [song.name, song.notes.length, count(), S.chordWindow, S.chordColors.length].join('|');
      if (gkey !== overlayGroupKey) {
        overlayGroupKey = gkey;
        regroup();
      }
      if (lang !== S.lang) translate();
      build();
    }
    if (mode === 'overlay' && msg.type === 'press') spin(msg.index);
    if (mode === 'control' && msg.type === 'noteClick') press(msg.index);
    if (mode !== 'overlay' && msg.type === 'command') command(msg.action);
    if (mode === 'control' && msg.type === 'hook') hookActive = !!msg.ok;
    if (mode === 'control' && msg.type === 'input') {
      if (!(document.hasFocus() && document.activeElement?.matches('input,select,textarea')))
        handleInput({ code: msg.code });
    }
    if (mode === 'control' && msg.type === 'pad') handleInput({ button: msg.button });
    if (mode === 'control' && msg.type === 'offset' && state.edit && msg.layout === L()) {
      S.offsets[L()] ||= {};
      S.offsets[L()][msg.index] = { x: msg.x, y: msg.y };
      if (msg.index !== 'meter') {
        selected = msg.index;
        $('selectedKey').value = selected;
      }
      save();
    }
    if (mode === 'control' && msg.type === 'sync') snapshot(true);
    if (mode === 'control' && msg.type === 'displays') fillDisplays(msg.list);
    // Ventana de la barra ampliada: pide ir a un punto o mover un marcador.
    if (mode === 'control' && msg.type === 'zoomSeek') seek(msg.ms);
    if (mode === 'control' && msg.type === 'zoomLoop') {
      loopSet(msg.which, msg.ms);
      snapshot();
    }
    if (mode === 'control' && msg.type === 'zoomLoopEnd') loopChanged();
    // The overlay window was just shown by Electron: ask the main window for a fresh snapshot.
    if (mode === 'overlay' && msg.type === 'overlayShow') bridge.send({ type: 'requestSnapshot' });
    // Main window received a request from the overlay: send it the current state.
    if (mode !== 'overlay' && msg.type === 'requestSnapshot') snapshot(true); // ventana nueva: partitura completa
    if (mode === 'control' && msg.type === 'shortcutResult')
      $('shortcutStatus').textContent = msg.errors.length ? tr('scFail') + msg.errors.join(', ') : '';
  });
regroup();
window.addEventListener('resize', build);
build();
requestAnimationFrame(frame);
snapshot();
// The overlay loads after the first show: ask for the current state once ready.
if (bridge && mode === 'overlay') bridge.send({ type: 'requestSnapshot' });
setInterval(() => {
  tick();
  pollPads();
}, 16);
// Overlay: capture the mouse only while it is over a note and click-through is off.
if (bridge && mode === 'overlay' && !zoomWin) {
  let ignoring = true;
  // Electron resets the window to click-through after each snapshot, so forget the old state.
  bridge.on((msg) => {
    if (msg.type !== 'snapshot') return;
    ignoring = true;
    document.body.classList.toggle('capture', S.notesPress);
  });
  document.addEventListener('mousemove', (e) => {
    if (state.edit) {
      // Edición de teclas: toda la ventana debe capturar el ratón. Se vuelve a pedir tras cada snapshot
      // (el movimiento del ratón se reenvía aunque la ventana esté en click-through), para que
      // arrastrar no dependa de que nada la haya devuelto a click-through.
      if (ignoring) {
        ignoring = false;
        bridge.send({ type: 'mouseIgnore', ignore: false });
      }
      return;
    }
    const ignore = !S.notesPress || !e.target.closest?.('.key');
    if (ignore === ignoring) return;
    ignoring = ignore;
    bridge.send({ type: 'mouseIgnore', ignore });
  });
}

// Ventana flotante de la barra ampliada (clic derecho en la barra): solo dibuja y reenvía acciones.
if (zoomWin) initZoomWindow();

// Medidor de precisión: se arrastra en edición como una tecla más.
initMeter();
