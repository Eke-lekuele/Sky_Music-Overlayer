// Biblioteca de partituras, favoritas e importación.
// Scripts clásicos que comparten ámbito global; el orden en app.html importa.
// ---------- Library ----------
function selectSong(id) {
  const item = allSongs().find((x) => x.id === id);
  if (!item) return;
  command('stop');
  song = item.song;
  practiceLoopReset();
  meterReset();
  S.songId = id;
  regroup();
  seek(0);
  songInfo();
  save();
  renderLibrary();
}
let favs = JSON.parse(localStorage.getItem('skyFavs') || '[]');
const loaded = {};
let lastParts = {};
try {
  lastParts = JSON.parse(localStorage.getItem('skyParts') || '{}');
} catch {}
const stars = (n) => '★'.repeat(n) + '☆'.repeat(4 - n);
const exName = (id) => {
  const e = C.EXAMPLES.find((x) => x.id === id);
  return e ? (S.lang === 'en' ? e.en : e.es) : null;
};
async function playOfficial(o, part) {
  const id = `${o.id}:${part}`;
  if (!loaded[id]) {
    const r = await fetch(C.sheetFile(o, part));
    if (!r.ok) throw new Error(r.status);
    loaded[id] = C.parseSong(await r.text(), '');
  }
  const sg = loaded[id];
  sg.name = `${C.officialTitle(o, S.lang)} · ${tr('part_' + part)}`;
  lastParts[o.id] = part;
  localStorage.setItem('skyParts', JSON.stringify(lastParts));
  command('stop');
  song = sg;
  practiceLoopReset();
  meterReset();
  S.songId = id;
  regroup();
  seek(0);
  songInfo();
  save();
  showView('mainView');
}
function libItems() {
  const own = allSongs().map((x) => {
    const n = x.cat === 'examples' ? exName(x.id) : x.song.name;
    if (x.cat === 'examples' && n) x.song.name = n;
    return {
      id: x.id,
      cat: x.cat,
      name: n,
      meta: `${tr(x.cat === 'mine' ? 'catMine' : 'catExamples')} · ${x.song.notes.length} ${tr('notes')} · ${time(x.song.dur)}`,
      play: true,
    };
  });
  const off = C.OFFICIAL.map((o) => ({
    id: o.id,
    cat: 'official',
    o,
    name: C.officialTitle(o, S.lang),
    stars: o.stars,
    icon: (C.SEASONS[o.season] || [''])[0],
    meta: [
      C.seasonName(o.season, S.lang),
      o.num
        ? `${tr('current')} ${o.num}` + (o.old && o.old !== o.num ? ` · ${tr('old')} ${o.old}` : '')
        : '',
    ]
      .filter(Boolean)
      .join(' · '),
  }));
  return [...own, ...off];
}
function trackButton(x) {
  const o = x.o,
    part = lastParts[o.id] || C.defaultPart(S.instrument),
    active = S.songId && S.songId.startsWith(o.id + ':');
  const wrap = document.createElement('div');
  wrap.className = 'split';
  const main = document.createElement('button');
  main.className = 'primary';
  main.textContent = `${active ? tr('active') : tr('select')} · ${tr('part_' + part)}`;
  const err = (e) => {
    $('libMsg').textContent = tr('error') + x.name + ': ' + e.message;
  };
  main.onclick = () => playOfficial(o, part).catch(err);
  const caret = document.createElement('button');
  caret.className = 'primary caret';
  caret.textContent = '▾';
  caret.setAttribute('aria-label', tr('chooseTrack'));
  caret.setAttribute('aria-haspopup', 'menu');
  caret.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.className = 'splitmenu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  for (const p of C.PARTS) {
    const it = document.createElement('button');
    it.setAttribute('role', 'menuitem');
    it.textContent = (p === part ? '✓ ' : '') + tr('part_' + p);
    it.onclick = () => {
      menu.hidden = true;
      playOfficial(o, p).catch(err);
    };
    menu.append(it);
  }
  caret.onclick = (e) => {
    e.stopPropagation();
    const open = menu.hidden;
    document.querySelectorAll('.splitmenu').forEach((m) => (m.hidden = true));
    menu.hidden = !open;
    caret.setAttribute('aria-expanded', String(open));
  };
  wrap.append(main, caret, menu);
  return wrap;
}
document.addEventListener('click', () =>
  document.querySelectorAll('.splitmenu').forEach((m) => (m.hidden = true)),
);
function renderLibrary() {
  const q = $('libSearch').value.trim().toLowerCase(),
    list = $('libList'),
    st = +($('libStars')?.value || 0);
  $('libCats')
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === libCat)));
  const items = libItems().filter(
    (x) =>
      (libCat === 'all' || (libCat === 'fav' ? favs.includes(x.id) : x.cat === libCat)) &&
      (!st || x.stars === st) &&
      (x.name + ' ' + x.meta).toLowerCase().includes(q),
  );
  list.replaceChildren();
  if (!items.length) {
    const d = document.createElement('div');
    d.className = 'notice';
    d.textContent = tr('empty');
    list.append(d);
    return;
  }
  for (const x of items) {
    const on = x.o ? (S.songId || '').startsWith(x.o.id + ':') : x.id === S.songId;
    const card = document.createElement('div');
    card.className = 'libcard' + (on ? ' on' : '');
    const fav = document.createElement('button');
    const isF = favs.includes(x.id);
    fav.textContent = isF ? '♥' : '♡';
    fav.setAttribute('aria-label', tr('catFav'));
    fav.setAttribute('aria-pressed', String(isF));
    fav.onclick = () => {
      favs = isF ? favs.filter((f) => f !== x.id) : [...favs, x.id];
      localStorage.setItem('skyFavs', JSON.stringify(favs));
      renderLibrary();
    };
    const info = document.createElement('div');
    info.className = 'libinfo';
    const title = document.createElement('b');
    title.className = 'libtitle';
    if (x.icon) {
      const ic = document.createElement('span');
      ic.className = 'seasonicon';
      ic.textContent = x.icon;
      title.append(ic);
    }
    const nm = document.createElement('span');
    nm.textContent = x.name;
    title.append(nm);
    if (x.stars) {
      const sv = document.createElement('span');
      sv.className = 'stars';
      sv.textContent = stars(x.stars);
      title.append(sv);
    }
    if (x.o && !x.o.file) {
      const pd = document.createElement('em');
      pd.className = 'pending';
      pd.textContent = tr('pending');
      title.append(pd);
    }
    const meta = document.createElement('small');
    meta.textContent = x.meta;
    info.append(title, meta);
    card.append(fav, info);
    if (x.o) {
      if (x.o.file) card.append(trackButton(x));
    } else if (x.play) {
      const sel = document.createElement('button');
      sel.className = on ? '' : 'primary';
      sel.textContent = on ? tr('active') : tr('select');
      sel.onclick = () => {
        selectSong(x.id);
        showView('mainView');
      };
      card.append(sel);
    }
    if (x.cat === 'mine') {
      const del = document.createElement('button');
      del.textContent = '✕';
      del.title = tr('remove');
      del.setAttribute('aria-label', tr('remove'));
      del.onclick = () => {
        userSongs = userSongs.filter((u) => u.id !== x.id);
        localStorage.setItem('skyLibrary', JSON.stringify(userSongs));
        if (S.songId === x.id) selectSong(examples[0].id);
        renderLibrary();
      };
      card.append(del);
    }
    list.append(card);
  }
}
async function importFiles(files) {
  const done = [];
  for (const f of files) {
    try {
      const buf = await f.arrayBuffer(),
        b = new Uint8Array(buf);
      const encoding =
        (b[0] === 255 && b[1] === 254) || b[1] === 0
          ? 'utf-16le'
          : b[0] === 254 && b[1] === 255
            ? 'utf-16be'
            : 'utf-8';
      const s = C.parseSong(new TextDecoder(encoding).decode(buf), f.name.replace(/\.\w+$/, ''));
      const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      userSongs.push({ id, song: s });
      done.push(id);
    } catch (err) {
      $('libMsg').textContent = tr('error') + f.name + ': ' + err.message;
    }
  }
  localStorage.setItem('skyLibrary', JSON.stringify(userSongs));
  if (done.length) {
    $('libMsg').textContent = tr('imported') + done.length;
    libCat = 'mine';
    selectSong(done[done.length - 1]);
  }
  renderLibrary();
}
function showView(id) {
  ['mainView', 'libraryView'].forEach((v) => ($(v).hidden = v !== id));
}
