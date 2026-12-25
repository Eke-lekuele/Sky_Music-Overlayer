const { app, BrowserWindow, ipcMain, screen, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');

// Portable mode: keep all user data (localStorage) in a `data/` folder next to the executable.
if (!app.isPackaged && process.env.PORTABLE_EXECUTABLE_DIR) {
  app.setPath('userData', path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'data'));
} else if (process.platform === 'win32') {
  const portableDir = path.dirname(app.getPath('exe'));
  if (fs.existsSync(path.join(portableDir, 'data'))) {
    app.setPath('userData', path.join(portableDir, 'data'));
  }
}

let mainWindow = null;
let overlayWindow = null;
let zoomWindow = null; // barra de posición ampliada (clic derecho en la barra)
let zoomOpenedAt = 0;
let overlayVisible = false;
// True while the user drags keys (layout edit / calibration): the overlay must then capture the mouse.
// Kept here, not only on the window, because a freshly created overlay resets itself to click-through.
let overlayEditing = false;

// Pantalla donde se dibuja el overlay: 'auto' = la principal, o el id de una pantalla elegida en Personalización.
let overlayDisplayId = 'auto';
function targetDisplay() {
  const found = overlayDisplayId !== 'auto' && screen.getAllDisplays().find((d) => String(d.id) === overlayDisplayId);
  return found || screen.getPrimaryDisplay();
}
// El overlay cubre exactamente la pantalla elegida (se repite la orden: con escalas de pantalla distintas
// Windows a veces solo aplica bien el tamaño en la segunda).
function fitOverlay() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const b = targetDisplay().bounds;
  overlayWindow.setBounds(b);
  overlayWindow.setBounds(b);
}
// Lista de pantallas para el selector de la ventana de control.
function sendDisplays() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const primary = screen.getPrimaryDisplay().id;
  mainWindow.webContents.send('sky-msg', {
    type: 'displays',
    list: screen.getAllDisplays().map((d) => ({ id: d.id, width: d.size.width, height: d.size.height, primary: d.id === primary })),
  });
}

// En edición de teclas (o calibración) el overlay captura el ratón y la ventana de control pasa a estar
// siempre encima para seguir siendo alcanzable; fuera de la edición vuelve a ser una ventana normal.
function setEditing(on) {
  const changed = overlayEditing !== on;
  overlayEditing = on;
  setMouse(overlayWindow, !on);
  if (changed && mainWindow && !mainWindow.isDestroyed()) mainWindow.setAlwaysOnTop(on, 'screen-saver');
}

// Windows: `{ forward: true }` solo debe usarse al ignorar el ratón. Si se pasa también al capturarlo
// (ignore = false), el overlay deja de recibir los clics (en la versión antigua, que sí arrastraba,
// se capturaba con una llamada simple). Todas las llamadas pasan por aquí.
function setMouse(win, ignore) {
  if (!win || win.isDestroyed()) return;
  if (ignore) win.setIgnoreMouseEvents(true, { forward: true });
  else win.setIgnoreMouseEvents(false);
}

// The overlay is a separate always-on-top, transparent window covering the whole screen.
function createOverlayWindow() {
  if (overlayWindow && !overlayWindow.isDestroyed()) return overlayWindow;

  // Cover every display and sit above fullscreen games: 'screen-saver' level + setIgnoreMouseEvents({forward:true}).
  const bounds = targetDisplay().bounds;
  overlayWindow = new BrowserWindow({
    ...bounds,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    focusable: false, // clicking a note must not steal focus from the game
    alwaysOnTop: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // preload uses require('electron') for the skyBridge IPC contract
      backgroundThrottling: false,
    },
  });

  // 'screen-saver' keeps the overlay above games running in exclusive fullscreen.
  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  // Load the sky app directly in overlay mode (transparent stage only).
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    overlayWindow.loadURL(devUrl + '/sky/app.html?mode=overlay');
  } else {
    // Packaged build: public/ is copied into dist/, so load the sky app from there.
    const packaged = path.join(__dirname, '../dist/sky/app.html');
    if (fs.existsSync(packaged)) overlayWindow.loadFile(packaged, { query: { mode: 'overlay' } });
    else overlayWindow.loadFile(path.join(__dirname, '../public/sky/app.html'), { query: { mode: 'overlay' } });
  }

  // Click-through unless the user is dragging keys (edit mode).
  const applyClickThrough = () => {
    setMouse(overlayWindow, !overlayEditing);
  };
  overlayWindow.webContents.on('did-finish-load', applyClickThrough);
  // The renderer navigates to the sky app after load (dev server), so re-apply click-through there too.
  overlayWindow.webContents.on('did-navigate-in-page', applyClickThrough);

  // If the user closes it via task manager, recreate on demand.
  overlayWindow.on('closed', () => { overlayWindow = null; overlayVisible = false; });

  return overlayWindow;
}

// Ventana flotante con la barra de posición ampliada: el doble de ancha que el panel, centrada sobre la barra
// (sobresale por ambos lados) y sin marco. Se cierra al hacer clic fuera, con Esc o con clic derecho.
function openZoomWindow(cx, cy) {
  if (zoomWindow && !zoomWindow.isDestroyed()) {
    zoomWindow.focus();
    return;
  }
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const mb = mainWindow.getBounds();
  const area = screen.getDisplayMatching(mb).workArea;
  const width = Math.min(mb.width * 2, area.width - 24);
  const height = 230;
  const x = Math.round(Math.max(area.x + 12, Math.min(area.x + area.width - width - 12, cx - width / 2)));
  // La gráfica queda a 127 px del borde superior: se alinea con la barra del panel.
  const y = Math.round(Math.max(area.y, Math.min(area.y + area.height - height, cy - 127)));
  zoomWindow = new BrowserWindow({
    x, y, width, height,
    useContentSize: true,
    show: false,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    parent: mainWindow, // siempre por encima de la ventana de control, sin necesitar «siempre encima»
    hasShadow: true,
    backgroundColor: '#14131a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });
  zoomWindow.setMenuBarVisibility(false);
  // Misma página que el overlay (solo recibe snapshots y no reproduce nada), en su modo «zoom».
  if (process.env.VITE_DEV_SERVER_URL) zoomWindow.loadURL(process.env.VITE_DEV_SERVER_URL + '/sky/app.html?mode=overlay&zoom=1');
  else zoomWindow.loadFile(path.join(__dirname, '../dist/sky/app.html'), { query: { mode: 'overlay', zoom: '1' } });
  zoomWindow.once('ready-to-show', () => {
    if (!zoomWindow || zoomWindow.isDestroyed()) return;
    zoomOpenedAt = Date.now();
    zoomWindow.show();
    zoomWindow.focus();
  });
  // Clic fuera = cerrar (con un pequeño margen para que no se cierre al abrirse).
  zoomWindow.on('blur', () => {
    if (Date.now() - zoomOpenedAt > 400) closeZoomWindow();
  });
  zoomWindow.on('closed', () => { zoomWindow = null; });
}
function closeZoomWindow() {
  if (zoomWindow && !zoomWindow.isDestroyed()) zoomWindow.close();
}

function showOverlay() {
  const win = createOverlayWindow();
  if (!win || win.isDestroyed()) return;
  overlayVisible = true;
  // Cover the chosen display and stay above fullscreen games.
  fitOverlay();
  win.showInactive();
  win.moveTop();
  // Click-through by default; edit mode re-enables mouse via the 'editMode' message.
  setMouse(win, !overlayEditing);
  // Let the renderer know it should paint (it also receives snapshots via IPC).
  win.webContents.send('sky-msg', { type: 'overlayShow' });
}

// Keep covering all screens if monitors change while the overlay is up.
app.whenReady().then(() => {
  // Cambios de resolución, escala, orientación o de pantallas conectadas: el overlay se reajusta
  // y la lista de pantallas del selector se actualiza.
  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed'])
    screen.on(ev, () => {
      fitOverlay();
      sendDisplays();
    });
});

function hideOverlay() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  overlayVisible = false;
  // Destroy instead of hiding: on Windows a re-shown window can stop receiving the forwarded
  // mouse moves, which leaves the notes untouchable. A fresh window is created on the next show.
  overlayWindow.destroy();
}

// The renderer toggles the overlay via skyBridge messages.
ipcMain.on('sky-msg', (_e, msg) => {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'overlayVisible') { msg.v ? showOverlay() : hideOverlay(); return; }
  if (msg.type === 'editMode') {
    setEditing(!!msg.editing);
    return;
  }
  if (msg.type === 'mouseIgnore' && overlayWindow && !overlayWindow.isDestroyed()) {
    setMouse(overlayWindow, !!msg.ignore);
    return;
  }
  // Relay state between windows: snapshots go to the overlay, everything else goes to the main window.
  const relay = (win) => { if (win && !win.isDestroyed() && win.webContents) win.webContents.send('sky-msg', msg); };
  if (msg.type === 'shortcuts') { registerShortcuts(msg.shortcuts); return; }
  // Barra ampliada: la ventana de control la abre; la flotante pide ir a un punto o mover un marcador.
  if (msg.type === 'overlayDisplay') { overlayDisplayId = String(msg.id || 'auto'); fitOverlay(); return; }
  if (msg.type === 'getDisplays') { sendDisplays(); return; }
  if (msg.type === 'zoomOpen') { openZoomWindow(msg.cx, msg.cy); return; }
  if (msg.type === 'zoomClose') { closeZoomWindow(); return; }
  if (msg.type === 'zoomSeek' || msg.type === 'zoomLoop' || msg.type === 'zoomLoopEnd') { relay(mainWindow); return; }
  if (msg.type === 'snapshot') relay(zoomWindow);
  // Como en la versión antigua: mientras se editan las teclas, cada snapshot vuelve a pedir la captura del ratón.
  if (msg.type === 'snapshot' && msg.state && msg.state.edit) { setEditing(true); setMouse(overlayWindow, false); }
  if (msg.type === 'snapshot' || msg.type === 'press') relay(overlayWindow);
  else if (msg.type === 'requestSnapshot' || msg.type === 'command' || msg.type === 'noteClick') relay(mainWindow);
  // Overlay-originated messages: key drags and gamepad presses go to the main window, edit confirm/cancel back to the overlay.
  else if (msg.type === 'offset' || msg.type === 'pad') { relay(overlayWindow); relay(mainWindow); }
  // Confirm/cancel clicked on the overlay is executed by the main window.
  else if (msg.type === 'editCommand' && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('sky-msg', { type: 'command', action: msg.action });
});

// Global shortcuts, so they also work while the game has focus.
function registerShortcuts(shortcuts) {
  globalShortcut.unregisterAll();
  const errors = [];
  for (const [action, accelerator] of Object.entries(shortcuts || {})) {
    let ok = false;
    try {
      ok = globalShortcut.register(accelerator, () => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('sky-msg', { type: 'command', action });
      });
    } catch {}
    if (!ok) errors.push(accelerator);
  }
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('sky-msg', { type: 'shortcutResult', errors });
}

// ---------- Global input (Windows): read keyboard and XInput pads even when a game has focus ----------
// Passive polling: keys are only read, never blocked, so the game still receives them.
const SCAN_CODES = {
  KeyY: 0x15, KeyU: 0x16, KeyI: 0x17, KeyO: 0x18, KeyP: 0x19, KeyH: 0x23, KeyJ: 0x24, KeyK: 0x25,
  KeyL: 0x26, Semicolon: 0x27, KeyN: 0x31, KeyM: 0x32, Comma: 0x33, Period: 0x34, Slash: 0x35,
};
const PAD_BUTTONS = { dU: 0x1, dD: 0x2, dL: 0x4, dR: 0x8, LB: 0x100, RB: 0x200, A: 0x1000, B: 0x2000, X: 0x4000, Y: 0x8000 };

function startGlobalInput() {
  if (process.platform !== 'win32') return;
  let isDown, keys, getState;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    isDown = user32.func('int16 __stdcall GetAsyncKeyState(int key)');
    const mapKey = user32.func('uint32 __stdcall MapVirtualKeyW(uint32 code, uint32 type)');
    // Physical key position -> virtual key of the active layout (so the Spanish "ñ" works).
    keys = Object.entries(SCAN_CODES).map(([code, scan]) => [code, mapKey(scan, 3)]);
    koffi.struct('XINPUT_GAMEPAD', {
      buttons: 'uint16', lt: 'uint8', rt: 'uint8', lx: 'int16', ly: 'int16', rx: 'int16', ry: 'int16',
    });
    koffi.struct('XINPUT_STATE', { packet: 'uint32', pad: 'XINPUT_GAMEPAD' });
    getState = koffi.load('xinput1_4.dll').func('uint32 __stdcall XInputGetState(uint32 index, _Out_ XINPUT_STATE *state)');
  } catch (error) {
    console.error('Global input unavailable:', error.message);
    return;
  }

  const send = (msg) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('sky-msg', msg);
  };
  // Hide XInput pads from the pages, so each press is not counted twice. Other pads still work there.
  const hidePads = (win) => win.webContents.executeJavaScript(`{
    const original = navigator.getGamepads.bind(navigator);
    navigator.getGamepads = () => Array.from(original()).filter((p) => p && !/xinput|xbox|045e/i.test(p.id));
  }`).catch(() => {});
  app.on('browser-window-created', (_e, win) => win.webContents.on('did-finish-load', () => {
    hidePads(win);
    if (win === mainWindow) send({ type: 'hook', ok: true });
  }));

  const connected = [true, true, true, true];
  let previousKeys = new Set();
  let previousPad = new Set();
  let ticks = 0;
  const timer = setInterval(() => {
    const keysNow = new Set(keys.filter(([, vk]) => isDown(vk) & 0x8000).map(([code]) => code));
    for (const code of keysNow) if (!previousKeys.has(code)) send({ type: 'input', code });
    previousKeys = keysNow;

    const padNow = new Set();
    const rescan = ticks++ % 125 === 0; // look for newly plugged pads about once a second
    for (let i = 0; i < 4; i++) {
      if (!connected[i] && !rescan) continue;
      const state = {};
      connected[i] = getState(i, state) === 0;
      if (!connected[i]) continue;
      const p = state.pad;
      for (const [name, bit] of Object.entries(PAD_BUTTONS)) if (p.buttons & bit) padNow.add(name);
      const edge = 0.6 * 32767;
      const checks = {
        LT: p.lt > 127, RT: p.rt > 127,
        LL: p.lx < -edge, LR: p.lx > edge, LU: p.ly > edge, LD: p.ly < -edge,
        RL: p.rx < -edge, RR: p.rx > edge, RU: p.ry > edge, RD: p.ry < -edge,
      };
      for (const [name, on] of Object.entries(checks)) if (on) padNow.add(name);
    }
    for (const button of padNow) if (!previousPad.has(button)) send({ type: 'pad', button });
    previousPad = padNow;
  }, 8);
  app.on('will-quit', () => clearInterval(timer));
}

// Ventana de control: siempre arranca con su tamaño de diseño (600 de ancho; de alto, hasta 1100 si la pantalla lo
// permite), centrada. Se puede redimensionar a gusto durante la sesión, pero no se recuerda al cerrar.
const WIN_MIN_W = 420; // por debajo de esto el panel no cabe bien (sin máximo: el panel se estira)
function defaultMainBounds() {
  const area = screen.getPrimaryDisplay().workArea;
  const width = Math.min(600, area.width);
  const height = Math.min(1100, area.height);
  return { width, height, x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + (area.height - height) / 2) };
}

function createMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) return;

  mainWindow = new BrowserWindow({
    ...defaultMainBounds(),
    minWidth: WIN_MIN_W,
    minHeight: 360,
    backgroundColor: '#111521',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // preload uses require('electron') for the skyBridge IPC contract
      backgroundThrottling: false,
    },
  });

  // Load the sky app directly (not inside an iframe) so the preload bridge is available.
  if (process.env.VITE_DEV_SERVER_URL) mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL + '/sky/app.html?mode=control');
  else mainWindow.loadFile(path.join(__dirname, '../dist/sky/app.html'), { query: { mode: 'control' } });
  mainWindow.setMenuBarVisibility(false);

  // Closing the main window quits the app, including the hidden overlay.
  mainWindow.on('closed', () => { mainWindow = null; app.quit(); });
}

// Single instance: a second launch focuses the existing window.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

app.whenReady().then(() => {
  startGlobalInput(); // before creating windows, so their load events are caught
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});