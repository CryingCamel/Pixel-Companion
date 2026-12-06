const koffi = require('koffi');
const path = require('node:path');

const user32 = koffi.load('user32.dll');
const gdi32 = koffi.load('gdi32.dll');
const kernel32 = koffi.load('kernel32.dll');
const dwm = koffi.load('dwmapi.dll');
const RECT = koffi.struct('PrismRect', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
const POINT = koffi.struct('PrismPoint', { x: 'long', y: 'long' });
const RawInputDevice = koffi.struct('PrismRawInputDevice', { usagePage: 'uint16_t', usage: 'uint16_t', flags: 'uint32_t', target: 'uintptr_t' });
const RawInputHeader = koffi.struct('PrismRawInputHeader', { type: 'uint32_t', size: 'uint32_t', device: 'uintptr_t', input: 'uintptr_t' });
const RawMouse = koffi.struct('PrismRawMouse', { flags: 'uint16_t', buttons: 'uint32_t', rawButtons: 'uint32_t', x: 'long', y: 'long', extra: 'uint32_t' });
const registerRawInput = user32.func('int __stdcall RegisterRawInputDevices(const PrismRawInputDevice *devices, uint32_t count, uint32_t size)');
const getRawInputData = user32.func('uint32_t __stdcall GetRawInputData(void *input, uint32_t command, void *data, _Inout_ uint32_t *size, uint32_t headerSize)');
const getWindow = user32.func('void * __stdcall GetWindow(void *window, uint32_t command)');
const setWindowStyle = user32.func('intptr_t __stdcall SetWindowLongPtrW(void *window, int index, intptr_t style)');
const getWindowStyle = user32.func('intptr_t __stdcall GetWindowLongPtrW(void *window, int index)');
const setWindowPos = user32.func('int __stdcall SetWindowPos(void *window, void *after, int x, int y, int width, int height, uint32_t flags)');
const getForegroundWindow = user32.func('void * __stdcall GetForegroundWindow()');
const isWindow = user32.func('int __stdcall IsWindow(void *window)');
const isIconic = user32.func('int __stdcall IsIconic(void *window)');
const isVisible = user32.func('int __stdcall IsWindowVisible(void *window)');
const getWindowProcess = user32.func('uint32_t __stdcall GetWindowThreadProcessId(void *window, _Out_ uint32_t *pid)');
const getClientRect = user32.func('int __stdcall GetClientRect(void *window, _Out_ PrismRect *rect)');
const clientToScreen = user32.func('int __stdcall ClientToScreen(void *window, _Inout_ PrismPoint *point)');
const getWindowRect = user32.func('int __stdcall GetWindowRect(void *window, _Out_ PrismRect *rect)');
const setWindowRegion = user32.func('int __stdcall SetWindowRgn(void *window, void *region, int redraw)');
const createRegion = gdi32.func('void * __stdcall CreateRectRgn(int left, int top, int right, int bottom)');
const combineRegion = gdi32.func('int __stdcall CombineRgn(void *result, void *first, void *second, int mode)');
const deleteRegion = gdi32.func('int __stdcall DeleteObject(void *region)');
const getFrame = dwm.func('long __stdcall DwmGetWindowAttribute(void *window, uint32_t attribute, _Out_ PrismRect *rect, uint32_t size)');
const getDwmColor = dwm.func('long __stdcall DwmGetWindowAttribute(void *window, uint32_t attribute, _Out_ uint32_t *value, uint32_t size)');
const windowAt = user32.func('void * __stdcall WindowFromPoint(PrismPoint point)');
const getAncestor = user32.func('void * __stdcall GetAncestor(void *window, uint32_t flag)');
const getDC = user32.func('void * __stdcall GetDC(void *window)');
const releaseDC = user32.func('int __stdcall ReleaseDC(void *window, void *dc)');
const getPixel = gdi32.func('uint32_t __stdcall GetPixel(void *dc, int x, int y)');
const openProcess = kernel32.func('void * __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)');
const getProcessImage = kernel32.func('int __stdcall QueryFullProcessImageNameW(void *process, uint32_t flags, _Out_ uint8_t *image, _Inout_ uint32_t *length)');
const closeHandle = kernel32.func('int __stdcall CloseHandle(void *process)');
const enumProc = koffi.proto('int __stdcall PrismEnumWindow(void *window, intptr_t data)');
const enumWindows = user32.func('EnumWindows', 'int', [koffi.pointer(enumProc), 'intptr_t']);
const winEvent = koffi.proto('void __stdcall PrismWinEvent(void *hook, uint32_t event, void *window, int32_t object, int32_t child, uint32_t thread, uint32_t time)');
const hookEvents = user32.func('void * __stdcall SetWinEventHook(uint32_t first, uint32_t last, void *module, PrismWinEvent *callback, uint32_t process, uint32_t thread, uint32_t flags)');
const unhookEvents = user32.func('int __stdcall UnhookWinEvent(void *hook)');

function isOpenAIClient(executable) {
  const normalized = path.win32.normalize(executable).toLowerCase();
  return /\\windowsapps\\openai\.(codex|chatgpt)_[^\\]+\\(?:app\\)?(?:codex|chatgpt)\.exe$/.test(normalized)
    || ['ChatGPT', 'Codex'].some((name) => {
      const local = process.env.LOCALAPPDATA;
      return local && normalized === path.join(local, 'Programs', name, name + '.exe').toLowerCase();
    });
}

const PROCESS_IMAGE_BUF = Buffer.allocUnsafe(2048);

function isOpenAIProcess(pid) {
  const processHandle = openProcess(0x1000, 0, pid); // PROCESS_QUERY_LIMITED_INFORMATION
  if (!processHandle) return false;
  try {
    const length = [PROCESS_IMAGE_BUF.length / 2];
    return Boolean(getProcessImage(processHandle, 0, PROCESS_IMAGE_BUF, length))
      && isOpenAIClient(PROCESS_IMAGE_BUF.toString('utf16le', 0, length[0] * 2));
  } finally {
    closeHandle(processHandle);
  }
}

let cachedPid = 0;
let cachedMatch = false;
let cachedAt = 0;

function isMainSurface(window) {
  if (getWindow(window, 4)) return false; // GW_OWNER
  const style = Number(getWindowStyle(window, -16));
  const extendedStyle = Number(getWindowStyle(window, -20));
  // The Codex tray menu is an ownerless tool window in the same process.
  if ((style & 0x40000000) || (extendedStyle & (0x80 | 0x08000000))) return false;
  return !(style & 0x80000000) || Boolean(style & 0x40000);
}

function clientRect(window) {
  if (!window || isIconic(window) || !isVisible(window) || !isMainSurface(window)) return null;

  const processId = [0];
  getWindowProcess(window, processId);
  const [pid] = processId;
  if (!pid) return null;
  if (pid !== cachedPid || Date.now() - cachedAt >= 2000) {
    cachedMatch = isOpenAIProcess(pid);
    cachedPid = pid;
    cachedAt = Date.now();
  }
  if (!cachedMatch) return null;

  const rect = {};
  const extendedFrameBounds = 9;
  if (getFrame(window, extendedFrameBounds, rect, koffi.sizeof(RECT)) !== 0 && !getWindowRect(window, rect)) return null;
  const width = rect.right - rect.left;
  const height = rect.bottom - rect.top;
  return width > 0 && height > 0 ? { handle: window, pid, x: rect.left, y: rect.top, width, height } : null;
}

function foregroundClientRect() {
  return clientRect(getForegroundWindow());
}

function findClientWindow(preferred) {
  const client = clientRect(preferred);
  if (client) return client;

  const preferredPid = [0];
  getWindowProcess(preferred, preferredPid);
  let found = null;
  enumWindows((window) => {
    const candidate = clientRect(window);
    if (!candidate) return 1;
    if (preferredPid[0] && candidate.pid !== preferredPid[0]) {
      found ??= candidate;
      return 1;
    }
    found = candidate;
    return 0;
  }, 0);
  return found;
}

function isClientWindowOpen(client) {
  if (!isWindow(client.handle)) return false;
  const processId = [0];
  return Boolean(getWindowProcess(client.handle, processId)) && processId[0] === client.pid;
}

function isClientVisible(client) {
  return isVisible(client.handle) && !isIconic(client.handle);
}

function clientFrame(client) {
  const rect = {};
  const origin = { x: 0, y: 0 };
  if (!getClientRect(client.handle, rect) || !clientToScreen(client.handle, origin)) return null;
  return { ...origin, width: rect.right - rect.left, height: rect.bottom - rect.top };
}

// 优先读取零开销的 DWM 窗口属性，仅在系统未提供标题栏色时回退到 3 点像素采样，避免周期性 GetPixel 触发 DWM 显存回读
function clientTheme(client, sampleBackground) {
  if (!client || !isClientVisible(client)) return null;
  const window = client.handle;
  function luminance(color) {
    return .2126 * (color & 255) + .7152 * ((color >>> 8) & 255) + .0722 * ((color >>> 16) & 255);
  }
  const color = [0];
  if (getDwmColor(window, 35, color, 4) === 0 && color[0] <= 0xffffff) return luminance(color[0]) < 140 ? 'dark' : 'light';
  if (getDwmColor(window, 20, color, 4) === 0 && color[0]) return 'dark';
  const frame = sampleBackground && clientFrame(client);
  if (frame) {
    const dc = getDC(null);
    let dark = 0, light = 0;
    try {
      if (dc) for (const [x, y] of [[.57, .13], [.78, .36], [.64, .72]]) {
        const point = { x: Math.round(frame.x + frame.width * x), y: Math.round(frame.y + frame.height * y) };
        const hit = windowAt(point);
        if (!hit || getAncestor(hit, 2) !== window) continue;
        const px = getPixel(dc, point.x, point.y);
        if (px === 0xffffffff) continue;
        const channels = [px & 255, (px >>> 8) & 255, (px >>> 16) & 255];
        if (Math.max(...channels) - Math.min(...channels) > 40) continue;
        const level = luminance(px);
        if (level < 105) dark++;
        if (level > 175) light++;
      }
    } finally { if (dc) releaseDC(null, dc); }
    if (dark >= 2 || light >= 2) return dark >= 2 ? 'dark' : 'light';
  }
  return null;
}

function watchClientWindow(client, onChange) {
  let queued;
  const callback = koffi.register((_hook, _event, window, object, child) => {
    if (window !== client.handle || object !== 0 || child !== 0 || queued) return;
    queued = setImmediate(() => { queued = undefined; onChange(); });
  }, koffi.pointer(winEvent));
  // Minimize lifecycle, show/hide and native position changes for this process.
  const hooks = [[0x03, 0x03], [0x16, 0x17], [0x8002, 0x8003], [0x800b, 0x800b]]
    .map(([first, last]) => hookEvents(first, last, null, callback, client.pid, 0, 0)).filter(Boolean);
  return () => {
    clearImmediate(queued);
    hooks.forEach((hook) => unhookEvents(hook));
    koffi.unregister(callback);
  };
}

function keepOffTaskbar(owner) {
  const window = owner.readBigUInt64LE(0);
  const style = Number(getWindowStyle(window, -20));
  const tool = (style | 0x80 | 0x08000000) & ~0x40000; // TOOLWINDOW, NOACTIVATE
  if (style !== tool) {
    setWindowStyle(window, -20, tool);
    setWindowPos(window, null, 0, 0, 0, 0, 0x1 | 0x2 | 0x4 | 0x10 | 0x20);
  }
}

function keepAboveClient(owner, client) {
  const window = owner.readBigUInt64LE(0);
  if (BigInt(getWindowStyle(window, -8)) !== client.handle) setWindowStyle(window, -8, client.handle);
  // Put characters above other layers owned by Codex, while keeping them below unrelated apps.
  let above = getWindow(client.handle, 3);
  let highestOwned;
  while (above && getWindow(above, 4) === client.handle) {
    highestOwned = above;
    above = getWindow(above, 3);
  }
  if (highestOwned === window || above === window) return;
  const topmost = above && (Number(getWindowStyle(above, -20)) & 0x8);
  const noMoveResizeOrActivation = 0x1 | 0x2 | 0x10 | 0x200;
  setWindowPos(window, topmost ? null : above, 0, 0, 0, 0, noMoveResizeOrActivation);
}

function clipImageFromWindow(owner, image, previous) {
  const window = owner.readBigUInt64LE(0);
  if (image) {
    const frame = {};
    if (!getWindowRect(window, frame)) return previous;
    const width = frame.right - frame.left;
    const height = frame.bottom - frame.top;
    const left = Math.max(0, Math.floor(image.x - frame.left));
    const top = Math.max(0, Math.floor(image.y - frame.top));
    const right = Math.min(width, Math.ceil(image.x + image.width - frame.left));
    const bottom = Math.min(height, Math.ceil(image.y + image.height - frame.top));
    if (left < right && top < bottom) {
      const key = [width, height, left, top, right, bottom].join(',');
      if (key === previous) return previous;

      const region = createRegion(0, 0, width, height);
      if (!region) return previous;
      const cutout = createRegion(left, top, right, bottom);
      // RGN_DIFF clips both painting and hit-testing. Windows owns the region after installation.
      const applied = cutout && combineRegion(region, region, cutout, 4) && setWindowRegion(window, region, 1);
      if (cutout) deleteRegion(cutout);
      if (!applied) deleteRegion(region);
      return applied ? key : previous;
    }
  }
  return previous && !setWindowRegion(window, null, 1) ? previous : null;
}

function watchMenuMouseDown(window, onPress) {
  const wmInput = 0xff;
  const ridInput = 0x10000003;
  const mouseButtonDown = 0x155;
  const headerSize = koffi.sizeof(RawInputHeader);
  const buttonOffset = headerSize + koffi.offsetof(RawMouse, 'buttons');
  const packet = Buffer.alloc(headerSize + koffi.sizeof(RawMouse));
  const mouse = { usagePage: 1, usage: 2 };
  const deviceSize = koffi.sizeof(RawInputDevice);
  const target = window.getNativeWindowHandle().readBigUInt64LE(0);
  if (!registerRawInput({ ...mouse, flags: 0x100, target }, 1, deviceSize)) return null;
  window.hookWindowMessage(wmInput, (_wParam, lParam) => {
    const handle = lParam.readBigUInt64LE(0);
    const bytes = getRawInputData(handle, ridInput, packet, [packet.length], headerSize);
    if (bytes !== packet.length || packet.readUInt32LE(0) !== 0) return;
    if (packet.readUInt16LE(buttonOffset) & mouseButtonDown) onPress();
  });
  return () => {
    registerRawInput({ ...mouse, flags: 1, target: 0 }, 1, deviceSize);
    if (!window.isDestroyed()) window.unhookWindowMessage(wmInput);
  };
}

module.exports = { clientTheme, clientRect, clientFrame, foregroundClientRect, findClientWindow, isClientWindowOpen, isClientVisible,
  isClientMinimized: (client) => isIconic(client.handle), watchClientWindow,
  isLayerVisible: (owner) => isVisible(owner.readBigUInt64LE(0)),
  keepAboveClient, keepOffTaskbar, clipImageFromWindow, isOpenAIClient, watchMenuMouseDown };
