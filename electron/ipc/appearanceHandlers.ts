import { ipcMain, nativeTheme } from 'electron';
import { z } from 'zod';
import logger from '../logger';
import { ConfigService } from '../core/services/ConfigService';
import { APPEARANCE_CHOICES, nativeThemeSource } from '../core/services/appearance';

export const setAppearanceSchema = z.object({ appearance: z.enum(APPEARANCE_CHOICES) }).strict();

/** The look of the app (Graphite, Sand, or the system's): `appearance:*`. */
export function registerAppearanceHandlers() {
    ipcMain.handle('appearance:get', () => ({ success: true, appearance: ConfigService.getAppearance() }));

    ipcMain.handle('appearance:set', (_event, payload: unknown) => {
        const parsed = setAppearanceSchema.safeParse(payload);
        if (!parsed.success) return { success: false, error: 'Invalid request' };
        try {
            ConfigService.setAppearance(parsed.data.appearance);
            nativeTheme.themeSource = nativeThemeSource(parsed.data.appearance);
            return { success: true, appearance: parsed.data.appearance };
        } catch (error) {
            logger.error(`[IPC] appearance:set failed: ${String(error)}`);
            return { success: false, error: String(error) };
        }
    });
}
