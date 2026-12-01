import { access } from 'node:fs/promises';

/** Whether a file can be reached now. Asynchronous: on a network drive that is offline the answer can take seconds. */
export const fileExists = (filePath: string): Promise<boolean> => access(filePath).then(() => true, () => false);
