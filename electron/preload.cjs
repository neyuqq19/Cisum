const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,

  // Lắng nghe lệnh điều khiển media từ khay hệ thống hoặc phím tắt
  onMediaControl: (callback) => {
    const handler = (_event, action) => {
      if (typeof callback === 'function') {
        callback(action);
      }
    };
    ipcRenderer.on('media-control', handler);
    return () => {
      ipcRenderer.removeListener('media-control', handler);
    };
  },

  // Gửi trạng thái đang phát nhạc lên Main Process để cập nhật Tray
  sendPlaybackState: (state) => {
    ipcRenderer.send('playback-state', state);
  },

  // Mở cửa sổ ứng dụng
  showWindow: () => {
    ipcRenderer.send('show-window');
  },

  // Bắt đầu quy trình xác thực Google qua System Browser
  startGoogleAuth: () => {
    return ipcRenderer.invoke('start-google-auth');
  },

  // Thoát hoàn toàn ứng dụng
  quitApp: () => {
    ipcRenderer.send('quit-app');
  }
});
