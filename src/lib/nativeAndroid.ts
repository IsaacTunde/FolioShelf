import { Capacitor, registerPlugin } from '@capacitor/core';

export interface ScannedDeviceFile {
  path: string;
  fileName: string;
  folderName: string;
  size: number;
  modifiedAt: number;
  extension: string;
}

export interface DeviceBooksPlugin {
  checkPermission(): Promise<{ granted: boolean; androidVersion: number }>;
  requestPermission(): Promise<{ granted: boolean; openedSettings?: boolean }>;
  scanBooks(): Promise<{ books: ScannedDeviceFile[]; scannedCount: number }>;
  renderPdfThumbnail(options: {
    path: string;
    maxWidth?: number;
  }): Promise<{ coverDataUrl?: string; pageCount?: number }>;
  readFileBase64(options: { path: string }): Promise<{ data: string; mimeType: string }>;
  openWithSystemApp(options: { path: string; mimeType?: string }): Promise<{ opened: boolean }>;
}

const DeviceBooks = registerPlugin<DeviceBooksPlugin>('DeviceBooks');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function checkStoragePermission(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await DeviceBooks.checkPermission();
    return Boolean(res.granted);
  } catch (err) {
    console.error('checkStoragePermission failed:', err);
    return false;
  }
}

export async function requestStoragePermission(): Promise<{
  granted: boolean;
  openedSettings?: boolean;
}> {
  if (!isNativeAndroid()) return { granted: false };
  return DeviceBooks.requestPermission();
}

export async function scanDeviceBooks(): Promise<ScannedDeviceFile[]> {
  if (!isNativeAndroid()) return [];
  const res = await DeviceBooks.scanBooks();
  return res.books ?? [];
}

export async function renderNativePdfThumbnail(
  path: string,
  maxWidth = 300,
): Promise<{ coverDataUrl?: string; pageCount?: number }> {
  if (!isNativeAndroid()) return {};
  try {
    return await DeviceBooks.renderPdfThumbnail({ path, maxWidth });
  } catch {
    return {};
  }
}

export async function loadDeviceFileAsBlob(path: string, mimeType?: string): Promise<Blob> {
  // Fast zero-copy path via Capacitor's local WebView asset server
  try {
    const fileUrl = Capacitor.convertFileSrc(path);
    const res = await fetch(fileUrl);
    if (res.ok) {
      const blob = await res.blob();
      if (blob.size > 0) {
        return mimeType && !blob.type ? new Blob([blob], { type: mimeType }) : blob;
      }
    }
  } catch (err) {
    console.warn('convertFileSrc fetch failed, falling back to native bridge:', err);
  }

  // Fallback: direct native bridge base64 read
  const result = await DeviceBooks.readFileBase64({ path });
  const byteChars = atob(result.data);
  const bytes = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    bytes[i] = byteChars.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || result.mimeType || 'application/octet-stream' });
}

export async function openDeviceBookExternally(path: string, mimeType?: string): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await DeviceBooks.openWithSystemApp({ path, mimeType });
    return Boolean(res.opened);
  } catch (err) {
    console.error('openDeviceBookExternally failed:', err);
    return false;
  }
}
