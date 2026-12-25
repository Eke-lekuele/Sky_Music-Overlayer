// Panel de control: ajustes, idioma y selectores.
// Scripts clásicos que comparten ámbito global; el orden en app.html importa.
// ---------- Control panel ----------
function updateKeyInputs() {
  if (mode === 'overlay') return;
  const offset = S.offsets[L()]?.[selected] || { x: 0, y: 0 };
  $('keyX').value = offset.x;
  $('keyY').value = offset.y;
  $('pitch').value = pitchList()[selected];
}
function keyOptions() {
  if (selected >= count()) selected = 0;
  $('selectedKey').replaceChildren();
  labels().forEach((l, i) => {
    const o = document.createElement('option');
    o.value = i;
    o.textContent = `${i + 1} · ${l.replace(/^d([UDLR])$/, (m, d) => '✚' + { U: '↑', D: '↓', L: '←', R: '→' }[d]).replace(/^([LR])([UDLR])$/, (m, s, d) => s + '3 ' + { U: '↑', D: '↓', L: '←', R: '→' }[d])}`;
    $('selectedKey').append(o);
  });
  $('selectedKey').value = selected;
  pitchOptions();
  updateKeyInputs();
}
function pitchOptions() {
  $('pitch').replaceChildren();
  C.NOTE_NAMES.slice(0, count()).forEach((n, i) => {
    const o = document.createElement('option');
    o.value = i;
    o.textContent = `${n} · ${tr('note')} ${['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][C.midi(i) % 12]}${Math.floor(C.midi(i) / 12) - 1}`;
    $('pitch').append(o);
  });
}
function instrumentOptions() {
  $('instrument').replaceChildren();
  for (const fam of ['keys', 'strings', 'wind', 'perc']) {
    const og = document.createElement('optgroup');
    og.label = tr('fam' + fam);
    C.INSTRUMENTS.filter((i) => i.family === fam).forEach((i) => {
      const o = document.createElement('option');
      o.value = i.id;
      o.textContent = tr(i.id);
      og.append(o);
    });
    $('instrument').append(og);
  }
  $('instrument').value = S.instrument;
  $('percNote').hidden = count() !== 8;
}
// Sliders no lineales: la posición 100 de la barra es el valor por defecto
// (x1 y 2 s quedan en el centro); los extremos conservan los límites reales.
const sliderPos = {
  speed: (v) => Math.round(v <= 1 ? ((v - 0.1) / 0.9) * 100 : 100 + ((v - 1) / 3) * 100),
  lead: (v) => Math.round(v <= 2 ? (v / 2) * 100 : 100 + ((v - 2) / 6) * 100),
};
const sliderVal = {
  speed: (p) => +(p <= 100 ? 0.1 + p * 0.009 : 1 + (p - 100) * 0.03).toFixed(2),
  lead: (p) => +(p <= 100 ? p * 0.02 : 2 + (p - 100) * 0.06).toFixed(1),
};
const sliders = {
  speed: (v) => v + '×',
  lead: (v) => v + ' s',
  latency: (v) => v + ' ms',
  size: (v) => v + '%',
  meterSize: (v) => v + '%',
  gap: (v) => v + '%',
  top: (v) => v + '%',
  offX: (v) => v + '%',
  op: (v) => Math.round(v * 100) + '%',
  volume: (v) => Math.round(v * 100) + '%',
  chordWindow: (v) => v + ' ms',
  countdown: (v) => v + ' s',
};
const checks = ['ghost', 'line', 'meter', 'visible', 'input', 'inputSound', 'notesPress', 'practice', 'practiceStrict'];
function refreshPlayMenu() {
  $('optSound').setAttribute('aria-checked', String(!!S.sound));
  $('optRepeat').setAttribute('aria-checked', String(!!S.repeat));
}
function songInfo() {
  $('songName').textContent = song.name;
  $('songInfo').textContent = `${song.notes.length} ${tr('notes')} · ${time(song.dur)}`;
}
function applySongLang() {
  const id = S.songId || '';
  if (id.includes(':')) {
    // oficial: `${o.id}:${part}`
    const [oid, part] = id.split(':');
    const o = C.OFFICIAL.find((x) => x.id === oid);
    if (!o) return;
    song.name = `${C.officialTitle(o, S.lang)} · ${tr('part_' + part)}`;
  } else {
    const ex = C.EXAMPLES.find((e) => e.id === id); // ejemplo: ex-*
    if (ex) song.name = S.lang === 'en' ? ex.en : ex.es;
  }
}
function translate() {
  document.documentElement.lang = S.lang;
  applySongLang();
  document.querySelectorAll('[data-i18n]').forEach((e) => (e.textContent = tr(e.dataset.i18n)));
  document.querySelectorAll('[data-i18n-ph]').forEach((e) => (e.placeholder = tr(e.dataset.i18nPh)));
  document.querySelectorAll('[data-i18n-title]').forEach((e) => (e.title = tr(e.dataset.i18nTitle)));
  if (mode !== 'overlay') {
    songInfo();
    instrumentOptions();
    keyOptions();
    renderLibrary();
  }
}
function refreshSettings() {
  if (mode === 'overlay') return;
  Object.entries(sliders).forEach(([k, f]) => {
    $(k).value = sliderPos[k] ? sliderPos[k](S[k]) : S[k];
    $(k + 'V').textContent = f(S[k]);
  });
  checks.forEach((k) => ($(k).checked = S[k]));
  refreshPracticeUi();
  refreshPlayMenu();
  $('layout').value = S.layout;
  $('lang').value = S.lang;
  $('singleColor').value = S.singleColor;
  [0, 1, 2].forEach((i) => ($('chord' + i).value = S.chordColors[i] || '#ffffff'));
  instrumentOptions();
  keyOptions();
  Object.entries(S.shortcuts).forEach(([k, v]) => ($('shortcut-' + k).value = v));
}

// Selector de pantalla del overlay: solo aparece si hay más de una pantalla conectada.
function fillDisplays(list) {
  const sel = $('overlayDisplay');
  $('displayRow').hidden = list.length < 2;
  sel.replaceChildren();
  const add = (value, text) => {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = text;
    sel.append(o);
  };
  add('auto', tr('displayAuto'));
  list.forEach((d, i) => add(String(d.id), `${i + 1}. ${d.width}×${d.height}${d.primary ? ' · ' + tr('displayMain') : ''}`));
  sel.value = list.some((d) => String(d.id) === S.overlayDisplay) ? S.overlayDisplay : 'auto';
}
