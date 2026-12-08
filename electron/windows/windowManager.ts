import { BrowserWindow, nativeTheme, screen } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fs from 'node:fs/promises';
import { getWindowBounds, setWindowBounds } from '../store'; // Store uses ConfigService now
import { pythonProvider } from '../infrastructure/PythonAIProvider';
import logger from '../logger';
import { planWindow } from './windowPlacement';
import { ConfigService } from '../core/services/ConfigService';
import { firstPaintColor, nativeThemeSource, resolveTheme } from '../core/services/appearance';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];
export const APP_ROOT = process.env.APP_ROOT || path.join(__dirname, '..');
export const RENDERER_DIST = path.join(APP_ROOT, 'dist');
export const VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(APP_ROOT, 'public') : RENDERER_DIST;

export class WindowManager {
    private static win: BrowserWindow | null = null;
    private static splash: BrowserWindow | null = null;

    static async createSplashWindow() {
        this.splash = new BrowserWindow({
            width: 500,
            height: 300,
            transparent: true,
            frame: false,
            alwaysOnTop: true,
            center: true,
            resizable: false,
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true
            }
        });

        const splashFile = path.join(VITE_PUBLIC, 'splash.html');
        logger.info(`[WindowManager] Loading splash from: ${splashFile}`);

        try {
            await fs.access(splashFile);
            const theme = resolveTheme(ConfigService.getAppearance(), nativeTheme.shouldUseDarkColors);
            this.splash.loadFile(splashFile, { query: { theme } });
        } catch (e) {
            logger.error(`[WindowManager] Splash file not found at ${splashFile}:`, e);
            if (VITE_DEV_SERVER_URL) {
                this.splash.loadURL(`${VITE_DEV_SERVER_URL}/splash.html`);
            }
        }

        this.splash.on('closed', () => (this.splash = null));
        logger.info('[WindowManager] Splash window created');
    }

    static updateSplashStatus(status: string) {
        if (this.splash && !this.splash.isDestroyed()) {
            const safeStatus = status.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"');
            this.splash.webContents.executeJavaScript(`
                  var el = document.getElementById('status');
                  if(el) el.innerText = '${safeStatus}';
              `).catch(() => { });
        }
    }

    static closeSplash() {
        if (this.splash && !this.splash.isDestroyed()) {
            this.splash.close();
            this.splash = null;
        }
    }

    static async createMainWindow() {
        const plan = planWindow(
            getWindowBounds(),
            screen.getAllDisplays().map(display => display.workArea),
            screen.getPrimaryDisplay().workArea,
        );

        const preloadPath = path.join(__dirname, 'preload.mjs');
        const appearance = ConfigService.getAppearance();
        nativeTheme.themeSource = nativeThemeSource(appearance);

        this.win = new BrowserWindow({
            icon: path.join(VITE_PUBLIC, 'icon.png'),
            width: plan.width,
            height: plan.height,
            x: plan.x,
            y: plan.y,
            minWidth: plan.minWidth,
            minHeight: plan.minHeight,
            show: false,
            backgroundColor: firstPaintColor(appearance, nativeTheme.shouldUseDarkColors),
            webPreferences: {
                preload: preloadPath,
                webSecurity: false,
                backgroundThrottling: false, // The face queue lives in this window: keep its timers running when it is hidden or minimized
                // @ts-ignore
                enableAutofill: false, // Fixes DevTools console error
            },
        });

        // Use Provider
        pythonProvider.setMainWindow(this.win);

        // The normal size and position are saved (not the maximised ones), with whether the window was maximised.
        const saveBounds = () => {
            if (!this.win || this.win.isDestroyed()) return;
            const { x, y, width, height } = this.win.getNormalBounds();
            setWindowBounds({ x, y, width, height, maximized: this.win.isMaximized() });
        };

        this.win.on('resized', saveBounds);
        this.win.on('moved', saveBounds);
        this.win.on('maximize', saveBounds);
        this.win.on('unmaximize', saveBounds);
        this.win.on('close', saveBounds);
        if (plan.maximized) this.win.maximize();

        this.win.setMenu(null);

        this.win.webContents.on('before-input-event', (event, input) => {
            if (input.control && input.shift && input.key.toLowerCase() === 'i') {
                this.win?.webContents.toggleDevTools();
                event.preventDefault();
            }
        });

        this.win.once('ready-to-show', () => {
            this.win?.show();
            this.closeSplash();
        });

        this.win.webContents.on('did-finish-load', () => {
            this.win?.webContents.send('main-process-message', (new Date).toLocaleString())
        })

        if (VITE_DEV_SERVER_URL) {
            this.win.loadURL(VITE_DEV_SERVER_URL);
        } else {
            this.win.loadFile(path.join(RENDERER_DIST, 'index.html'));
        }

        logger.info('[WindowManager] Main window created');
        return this.win;
    }

    static getMainWindow() {
        return this.win;
    }
}
