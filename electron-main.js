const { app, BrowserWindow } = require("electron");
const path = require("path");
const isDev = require("electron-is-dev");
const { spawn } = require("child_process");

let mainWindow;
let serverProcess;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: "PulseBot Desktop",
    backgroundColor: "#0B0D13",
    icon: path.join(__dirname, "public/favicon.ico"),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // In production, we assume the Next.js server is started by our script
  const url = "http://localhost:3000";

  if (isDev) {
    mainWindow.loadURL(url);
    mainWindow.webContents.openDevTools();
  } else {
    // Wait for the server to be ready before loading
    const checkServer = () => {
      fetch(url)
        .then(() => mainWindow.loadURL(url))
        .catch(() => setTimeout(checkServer, 1000));
    };
    checkServer();
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function startNextServer() {
  if (isDev) return;

  // Run 'npm run start' as a child process
  serverProcess = spawn("npm", ["run", "start"], {
    cwd: process.cwd(),
    shell: true,
    env: { ...process.env, NODE_ENV: "production" },
  });

  serverProcess.stdout.on("data", (data) => {
    console.log(`Server: ${data}`);
  });

  serverProcess.stderr.on("data", (data) => {
    console.error(`Server Error: ${data}`);
  });
}

app.on("ready", () => {
  startNextServer();
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    if (serverProcess) serverProcess.kill();
    app.quit();
  }
});

app.on("activate", () => {
  if (mainWindow === null) {
    createWindow();
  }
});
