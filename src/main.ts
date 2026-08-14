import { app, BrowserWindow, dialog, Menu, nativeImage, shell, Tray } from 'electron';
import type { MenuItemConstructorOptions } from 'electron';
import { resolve } from 'node:path';
import { HostSupervisor, sourceProjectRoot } from './host-supervisor.js';

const host = new HostSupervisor();
let mainWindow: BrowserWindow | undefined;
let tray: Tray | undefined;
let quitting = false;

const PRODUCT_NAME = 'Harness Dock';
const ABOUT_DETAIL = [
  'DeepSeek Harness 的独立社区桌面启动器。',
  '',
  '负责在本机启动、监控并安全呈现公开发布的 Harness Web UI。',
  'Harness Dock 与 DeepSeek 无隶属关系，也未获得其官方认可。'
].join('\n');

app.setName(PRODUCT_NAME);

function runtimeRoot(): string {
  return app.isPackaged ? resolve(process.resourcesPath, 'runtime') : sourceProjectRoot();
}

function trayImage() {
  const iconPath = app.isPackaged
    ? resolve(process.resourcesPath, 'branding/icon.png')
    : resolve(sourceProjectRoot(), 'build/icon.png');
  const brandedIcon = nativeImage.createFromPath(iconPath);
  if (!brandedIcon.isEmpty()) return brandedIcon.resize({ width: 18, height: 18 });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18"><path fill="black" d="M9 1.5A7.5 7.5 0 1 0 9 16.5 7.5 7.5 0 0 0 9 1.5Zm-3 5h6v1.6H7.6v1.1H12v1.6H7.6v2H6V6.5Z"/></svg>`;
  const image = nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
  image.setTemplateImage(true);
  return image;
}

function createTray(): void {
  tray = new Tray(trayImage());
  tray.setToolTip(PRODUCT_NAME);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `显示 ${PRODUCT_NAME}`, click: () => mainWindow?.show() },
    { type: 'separator' },
    { label: '退出', click: () => { quitting = true; app.quit(); } }
  ]));
  tray.on('click', () => mainWindow?.show());
}

function showAbout(): void {
  void dialog.showMessageBox({
    type: 'info',
    icon: trayImage().resize({ width: 64, height: 64 }),
    title: `关于 ${PRODUCT_NAME}`,
    message: `${PRODUCT_NAME} ${app.getVersion()}`,
    detail: ABOUT_DETAIL,
    buttons: ['好']
  });
}

function createApplicationMenu(): void {
  const template: MenuItemConstructorOptions[] = [];
  if (process.platform === 'darwin') {
    template.push({
      label: PRODUCT_NAME,
      submenu: [
        { role: 'about', label: `关于 ${PRODUCT_NAME}` },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit', label: `退出 ${PRODUCT_NAME}` }
      ]
    });
  }
  template.push({
    label: '帮助',
    submenu: [
      { label: `关于 ${PRODUCT_NAME}`, click: showAbout },
      { label: '项目主页', click: () => void shell.openExternal('https://github.com/roger-wang-2026/dsp-desktop') }
    ]
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createWindow(url: URL): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    title: PRODUCT_NAME,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });
  const allowedOrigin = url.origin;
  mainWindow.webContents.setWindowOpenHandler(({ url: target }) => {
    const targetUrl = new URL(target);
    if (targetUrl.origin === allowedOrigin) return { action: 'allow' };
    if (targetUrl.protocol === 'https:') void shell.openExternal(target);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, target) => {
    if (new URL(target).origin !== allowedOrigin) event.preventDefault();
  });
  mainWindow.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('close', event => {
    if (!quitting && process.platform === 'darwin') {
      event.preventDefault();
      mainWindow?.hide();
    }
  });
  await mainWindow.loadURL(url.toString());
}

app.whenReady().then(async () => {
  try {
    if (process.platform === 'win32') app.setAppUserModelId('dev.harnessdock.desktop');
    app.setAboutPanelOptions({
      applicationName: PRODUCT_NAME,
      applicationVersion: app.getVersion(),
      copyright: 'Independent community project',
      credits: ABOUT_DETAIL
    });
    createApplicationMenu();
    createTray();
    host.on('log', line => process.stdout.write(`[dsh] ${line}`));
    host.on('unexpected-exit', async (error: Error) => {
      await dialog.showMessageBox({ type: 'error', title: 'Harness 已停止', message: error.message });
      quitting = true;
      app.quit();
    });
    const url = await host.start({ electronExecutable: process.execPath, runtimeRoot: runtimeRoot() });
    await createWindow(url);
  } catch (error) {
    dialog.showErrorBox('无法启动 DeepSeek Harness', error instanceof Error ? error.message : String(error));
    quitting = true;
    app.quit();
  }
});

app.on('activate', () => mainWindow?.show());
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', event => {
  if (quitting && !host.listenerCount('shutdown-pending')) {
    host.emit('shutdown-pending');
    event.preventDefault();
    void host.stop().finally(() => app.exit(0));
  }
});
