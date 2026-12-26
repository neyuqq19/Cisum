import { app, BrowserWindow, Tray, Menu, ipcMain, globalShortcut, nativeImage, shell, session } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import { startServer } from '../server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. Single Instance Lock (Đảm bảo chỉ 1 ứng dụng Cisum chạy ngầm)
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });
}

// Bật các cờ Chromium ngăn chặn đóng băng/throttle khi thu nhỏ hoặc ẩn xuống khay hệ thống
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let playbackState = {
  isPlaying: false,
  title: '',
  artist: ''
};

const isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');
const DEV_URL = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
const PROD_PORT = 3000;
const PROD_URL = `http://localhost:${PROD_PORT}`;
const CHROME_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

// Thiết lập AppUserModelId cho Windows để hiển thị tên và icon chuẩn xác
if (process.platform === 'win32') {
  app.setAppUserModelId('com.cisum.musicplayer');
}

// Khởi tạo icon khay hệ thống & ứng dụng
function getAppIcon() {
  const iconPath = path.join(__dirname, '../public/icons/icon-512.png');
  const img = nativeImage.createFromPath(iconPath);
  return img.isEmpty() ? undefined : img;
}

function getTrayIcon() {
  const iconPath = path.join(__dirname, '../public/icons/icon-192.png');
  let img = nativeImage.createFromPath(iconPath);
  if (img.isEmpty()) {
    const fallbackPath = path.join(__dirname, '../public/apple-touch-icon.png');
    img = nativeImage.createFromPath(fallbackPath);
  }
  return img.resize({ width: 20, height: 20 });
}

// Cập nhật giao diện menu khay hệ thống (Tray Context Menu)
function updateTray() {
  if (!tray) return;

  const tooltip = playbackState.title 
    ? `Cisum: ${playbackState.title} - ${playbackState.artist || 'Cisum'}`
    : 'Cisum - Trình phát nhạc';
  tray.setToolTip(tooltip.slice(0, 127)); // Giới hạn ký tự của Windows Tooltip

  const nowPlayingLabel = playbackState.title 
    ? `🎵 ${playbackState.title} - ${playbackState.artist || 'Cisum'}`
    : '🎵 Chưa phát bản nhạc nào';

  const contextMenu = Menu.buildFromTemplate([
    {
      label: nowPlayingLabel,
      enabled: false
    },
    { type: 'separator' },
    {
      label: playbackState.isPlaying ? '⏸️ Tạm dừng' : '▶️ Tiếp tục phát',
      click: () => {
        mainWindow?.webContents.send('media-control', 'toggle-play');
      }
    },
    {
      label: '⏭️ Bài kế tiếp',
      click: () => {
        mainWindow?.webContents.send('media-control', 'next');
      }
    },
    {
      label: '⏮️ Bài trước',
      click: () => {
        mainWindow?.webContents.send('media-control', 'prev');
      }
    },
    { type: 'separator' },
    {
      label: '🪟 Mở giao diện Cisum',
      click: () => {
        showMainWindow();
      }
    },
    { type: 'separator' },
    {
      label: '❌ Thoát hoàn toàn Cisum',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
}

function showMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

// Khởi tạo khay hệ thống (System Tray)
function createTray() {
  const trayIcon = getTrayIcon();
  tray = new Tray(trayIcon);
  updateTray();

  // Click vào icon khay hệ thống để bật/tắt cửa sổ
  tray.on('click', () => {
    if (mainWindow.isVisible()) {
      if (mainWindow.isFocused()) {
        mainWindow.hide();
      } else {
        mainWindow.focus();
      }
    } else {
      showMainWindow();
    }
  });

  tray.on('double-click', () => {
    showMainWindow();
  });
}

// Tạo cửa sổ chính (Main Window)
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: 'Cisum - Trình phát nhạc Apple Music Liquid Glass',
    backgroundColor: '#07050a',
    autoHideMenuBar: true,
    icon: getAppIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false, // Cho phép stream mượt mà
      backgroundThrottling: false // QUAN TRỌNG: Không bị ngắt audio hay timer khi ẩn xuống khay hoặc thu nhỏ
    }
  });

  // Tất cả các liên kết bên ngoài luôn mở bằng trình duyệt hệ thống mặc định
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // TÍNH NĂNG CHỦ ĐẠO: Chặn nút 'X' để ẩn vào khay hệ thống, nhạc tiếp tục chạy ngầm
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  // Load URL tương ứng dev hoặc production
  loadApp();
}

async function checkUrlAvailable(url, retries = 25, delay = 400) {
  for (let i = 0; i < retries; i++) {
    try {
      await new Promise((resolve, reject) => {
        const req = http.get(url, (res) => {
          resolve(res);
        });
        req.on('error', reject);
        req.setTimeout(1000, () => req.destroy());
      });
      return true;
    } catch (e) {
      await new Promise(r => setTimeout(r, delay));
    }
  }
  return false;
}

async function loadApp() {
  if (isDev) {
    console.log(`Đang đợi Vite dev server tại ${DEV_URL}...`);
    const available = await checkUrlAvailable(DEV_URL);
    if (available) {
      mainWindow.loadURL(DEV_URL);
    } else {
      console.warn('Không thể kết nối đến Vite dev server, chuyển sang chế độ dự phòng.');
      mainWindow.loadURL(DEV_URL);
    }
  } else {
    // Production mode: khởi động server Cisum nội bộ
    try {
      process.env.ELECTRON_RUN = 'true';
      await startServer(PROD_PORT);
    } catch (e) {
      console.log('Server có thể đã đang chạy:', e.message);
    }
    mainWindow.loadURL(PROD_URL);
  }
}

// 2. Vòng đời ứng dụng Electron
app.whenReady().then(async () => {
  // Thiết lập User-Agent chuẩn Chrome cho TOÀN BỘ session (bao gồm popup Google Auth)
  session.defaultSession.setUserAgent(CHROME_USER_AGENT);

  createWindow();
  createTray();

  // Đăng ký phím tắt Media toàn hệ thống (Global Shortcuts)
  try {
    globalShortcut.register('MediaPlayPause', () => {
      mainWindow?.webContents.send('media-control', 'toggle-play');
    });
    globalShortcut.register('MediaNextTrack', () => {
      mainWindow?.webContents.send('media-control', 'next');
    });
    globalShortcut.register('MediaPreviousTrack', () => {
      mainWindow?.webContents.send('media-control', 'prev');
    });
  } catch (err) {
    console.warn('Không thể đăng ký phím tắt media toàn hệ thống:', err);
  }

  // Khôi phục cửa sổ khi người dùng click vào icon app lần 2
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      showMainWindow();
    }
  });
});

// IPC: Nhận trạng thái phát nhạc từ React để cập nhật Tray
ipcMain.on('playback-state', (_event, state) => {
  playbackState = { ...playbackState, ...state };
  updateTray();
});

// IPC: Xác thực Google qua System Browser chuẩn Google OAuth (tránh lỗi disallowed_useragent)
let authLoopbackServer = null;

ipcMain.handle('start-google-auth', async () => {
  return new Promise((resolve, reject) => {
    if (authLoopbackServer) {
      try { authLoopbackServer.close(); } catch(e) {}
      authLoopbackServer = null;
    }

    const server = http.createServer((req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
      }

      if (req.url === '/callback' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));

          try {
            server.close();
            authLoopbackServer = null;
          } catch(e) {}

          showMainWindow();

          try {
            const data = JSON.parse(body);
            resolve(data);
          } catch (jsonErr) {
            reject(new Error('Dữ liệu xác thực không hợp lệ'));
          }
        });
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      authLoopbackServer = server;

      const hostUrl = isDev ? DEV_URL : 'https://cisum-music.vercel.app';
      const authUrl = `${hostUrl}/auth-login.html?port=${port}`;
      shell.openExternal(authUrl);
    });

    server.on('error', (err) => {
      authLoopbackServer = null;
      reject(err);
    });

    // Timeout sau 2 phút
    setTimeout(() => {
      if (authLoopbackServer === server) {
        try { server.close(); } catch(e) {}
        authLoopbackServer = null;
        reject(new Error('Hết thời gian chờ đăng nhập Google (2 phút)'));
      }
    }, 120000);
  });
});

// IPC: Lệnh mở cửa sổ
ipcMain.on('show-window', () => {
  showMainWindow();
});

// IPC: Lệnh thoát hoàn toàn
ipcMain.on('quit-app', () => {
  isQuitting = true;
  app.quit();
});

// Hủy phím tắt khi thoát ứng dụng
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('before-quit', () => {
  isQuitting = true;
});
