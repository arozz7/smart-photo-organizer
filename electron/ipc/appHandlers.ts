import { ipcMain, shell, app, BrowserWindow } from 'electron';
import logger from '../logger';

export function registerAppHandlers(getMainWindow: () => BrowserWindow | null) {
    ipcMain.handle('app:getVersion', () => app.getVersion());

    // Quit, not exit: the shutdown handler lets running work finish and saves it before the new start.
    ipcMain.handle('app:relaunch', () => {
        app.relaunch();
        app.quit();
    });

    ipcMain.handle('app:focusWindow', () => {
        const win = getMainWindow();
        if (win) {
            if (win.isMinimized()) win.restore();
            win.focus();
            return true;
        }
        return false;
    });

    ipcMain.handle('os:getLogPath', () => {
        return logger.getLogPath();
    });

    ipcMain.handle('os:showInFolder', (_, path) => {
        shell.showItemInFolder(path);
    });

    ipcMain.handle('os:openFolder', (_, path) => {
        shell.openPath(path);
    });

    ipcMain.handle('os:openExternal', (_, url: string) => {
        if (typeof url === 'string' && url.startsWith('https://')) {
            return shell.openExternal(url);
        }
    });
}
