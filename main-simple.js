const { app, BrowserWindow } = require('electron');

let mainWindow;

function createWindow() {
  console.log('Creating window...');
  
  // Get primary display dimensions
  const { screen } = require('electron');
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;
  
  // Create ultra-minimal floating sidebar window
  mainWindow = new BrowserWindow({
    width: 320,
    height: 140,
    x: screenWidth - 320, // Position at right edge
    y: Math.floor((screenHeight - 140) / 2), // Center vertically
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
  
  console.log('Window created');

  mainWindow.webContents.on('dom-ready', () => {
    console.log('DOM ready');
  });

  mainWindow.on('closed', () => {
    console.log('Window closed');
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  console.log('App ready');
  createWindow();
});