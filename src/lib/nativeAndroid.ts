import { Capacitor, registerPlugin } from '@capacitor/core';
import type { BookRecord } from '../types/library';
import { getBookFile } from './storage';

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
  shareFile(options: {
    path?: string;
    base64Data?: string;
    fileName: string;
    title?: string;
    mimeType?: string;
  }): Promise<{ shared: boolean }>;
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

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to encode file'));
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

/**
 * Shares any PDF or document directly to WhatsApp, Gmail, Telegram, or other apps
 * using Android's native Share Sheet on APK, or the Web Share API in mobile browsers.
 */
export async function shareBook(
  book: BookRecord,
  existingBlob?: Blob,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (isNativeAndroid()) {
    if (book.devicePath) {
      await DeviceBooks.shareFile({
        path: book.devicePath,
        fileName: book.fileName,
        title: book.title,
        mimeType: book.mimeType,
      });
      return 'shared';
    }
    const blob = existingBlob ?? (await getBookFile(book.id));
    if (!blob) throw new Error('Book file not found');
    const base64Data = await blobToBase64(blob);
    await DeviceBooks.shareFile({
      base64Data,
      fileName: book.fileName,
      title: book.title,
      mimeType: book.mimeType,
    });
    return 'shared';
  }

  const blob = existingBlob ?? (await getBookFile(book.id));
  if (!blob) throw new Error('Book file not found');

  const file = new File([blob], book.fileName, {
    type: book.mimeType || blob.type || 'application/octet-stream',
  });

  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
  };
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: book.title,
        text: `Sharing "${book.title}" from FolioShelf`,
      });
      return 'shared';
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  // Fallback for desktop browsers without Web Share file support
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = book.fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
