const { app, BrowserWindow, ipcMain, clipboard, screen } = require('electron');
const path = require('path');

let mainWindow;
let lastClipboardContent = '';

function createWindow() {
  console.log('Creating window...');
  
  // Get primary display dimensions
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;
  
  // Create floating sidebar window
  mainWindow = new BrowserWindow({
    width: 60,
    height: 200,
    x: screenWidth - 60, // Position at right edge
    y: Math.floor((screenHeight - 200) / 2), // Center vertically
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    transparent: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  mainWindow.loadFile('simple-index.html');
  
  console.log('Window created, loading index.html...');

  mainWindow.webContents.on('dom-ready', () => {
    console.log('DOM ready');
  });

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error('Failed to load:', errorCode, errorDescription);
  });

  mainWindow.on('closed', () => {
    console.log('Window closed');
    mainWindow = null;
  });

  // Don't start clipboard monitoring in main process - let renderer handle it
}

function startClipboardMonitoring() {
  setInterval(() => {
    const currentClipboard = clipboard.readText();
    if (currentClipboard && currentClipboard !== lastClipboardContent) {
      lastClipboardContent = currentClipboard;
      // Send clipboard content to renderer
      if (mainWindow) {
        mainWindow.webContents.send('clipboard-changed', currentClipboard);
      }
    }
  }, 500); // Check every 500ms
}

// IPC handlers - TTS will be handled by renderer process using Web Speech API
ipcMain.handle('speak-text', async (event, text, options = {}) => {
  // Forward to renderer process for Web Speech API
  if (mainWindow) {
    mainWindow.webContents.send('tts-speak', { text, options });
  }
  return { success: true };
});

ipcMain.handle('get-voices', async () => {
  // Voices will be handled by renderer process using Web Speech API
  return [];
});

ipcMain.handle('stop-speech', async () => {
  if (mainWindow) {
    mainWindow.webContents.send('tts-stop');
  }
  return { success: true };
});

ipcMain.handle('get-clipboard', () => {
  return clipboard.readText();
});

ipcMain.handle('minimize-app', () => {
  if (mainWindow) {
    mainWindow.hide();
  }
});

ipcMain.handle('quit-app', () => {
  app.quit();
});

// App event handlers
app.whenReady().then(() => {
  console.log('App ready, creating window...');
  createWindow();
});

// Ensure single instance
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}