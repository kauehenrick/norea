import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { StorageAccessFramework } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { BACKUP_VERSION, MAX_BACKUP_CHARS } from '../constants';
import { getAllSessions } from '../storage/database';
import type { Settings } from '../types';
import { dayKey } from '../utils/date';
import { BackupError, parseBackup, sanitizeSettings } from '../utils/sanitize';

type BackupFile = { content: string; fileName: string };

export const createBackup = async (settings: Settings): Promise<BackupFile> => {
  const payload = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    sessions: await getAllSessions(),
    settings: sanitizeSettings(settings),
  };
  const content = JSON.stringify(payload, null, 2);
  if (content.length > MAX_BACKUP_CHARS) throw new BackupError('too-large');
  return { content, fileName: `norea-backup-${dayKey(new Date())}.json` };
};

export const shareBackup = async ({ content, fileName }: BackupFile, dialogTitle: string) => {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle });
};

/** Android only. Asks for a folder before building the backup; returns false when denied. */
export const saveBackupToDevice = async (build: () => Promise<BackupFile>) => {
  const directory = await StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!directory.granted) return false;

  const { content, fileName } = await build();
  const fileUri = await StorageAccessFramework.createFileAsync(
    directory.directoryUri,
    fileName,
    'application/json',
  );
  await StorageAccessFramework.writeAsStringAsync(fileUri, content);
  return true;
};

/** Returns null when the user cancels; throws BackupError for invalid files. */
export const pickBackup = async () => {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/json',
    copyToCacheDirectory: true,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  return parseBackup(await new File(asset.uri).text());
};
