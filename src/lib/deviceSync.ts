import type { BookRecord } from '../types/library';
import {
  cleanFileNameToTitle,
  detectBookFormat,
  generateSpineStyle,
} from './formatUtils';
import {
  loadDeviceFileAsBlob,
  renderNativePdfThumbnail,
  scanDeviceBooks,
  type ScannedDeviceFile,
} from './nativeAndroid';
import { extractEpubMetadata } from './epubParser';
import { deleteBook, updateBook } from './storage';

function mimeForExt(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'pdf':
      return 'application/pdf';
    case 'epub':
      return 'application/epub+zip';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'doc':
      return 'application/msword';
    case 'md':
    case 'markdown':
      return 'text/markdown';
    case 'txt':
      return 'text/plain';
    case 'rtf':
      return 'application/rtf';
    case 'html':
    case 'htm':
      return 'text/html';
    default:
      return 'application/octet-stream';
  }
}

export interface SyncDeviceResult {
  books: BookRecord[];
  addedCount: number;
  removedCount: number;
  totalScanned: number;
}

export async function syncAndroidDeviceBooks(
  existingBooks: BookRecord[],
): Promise<SyncDeviceResult> {
  const scanned: ScannedDeviceFile[] = await scanDeviceBooks();
  const existingByPath = new Map<string, BookRecord>();
  const manualBooks: BookRecord[] = [];

  for (const book of existingBooks) {
    if (book.devicePath) {
      existingByPath.set(book.devicePath, book);
    } else {
      manualBooks.push(book);
    }
  }

  const seenPaths = new Set<string>();
  const mergedDeviceBooks: BookRecord[] = [];
  let addedCount = 0;

  for (const file of scanned) {
    seenPaths.add(file.path);
    const existing = existingByPath.get(file.path);
    if (existing) {
      // Preserve user's custom title, shelf, favorites, progress, bookmarks & cover
      const updated =
        existing.size !== file.size
          ? { ...existing, size: file.size, sourceFolder: file.folderName }
          : existing;
      if (updated !== existing) {
        await updateBook(updated);
      }
      mergedDeviceBooks.push(updated);
    } else {
      const mimeType = mimeForExt(file.extension);
      const format = detectBookFormat(file.fileName, mimeType);
      const title = cleanFileNameToTitle(file.fileName);
      const id = `dev-${Math.abs(hashPath(file.path))}-${file.size}`;
      const newBook: BookRecord = {
        id,
        title,
        author: file.folderName || 'Phone Storage',
        fileName: file.fileName,
        format,
        mimeType,
        size: file.size,
        addedAt: file.modifiedAt || Date.now(),
        lastOpenedAt: null,
        shelfId: 'general',
        isFavorite: false,
        spineStyle: generateSpineStyle(`${title}-${file.path}`, file.size),
        devicePath: file.path,
        sourceFolder: file.folderName,
        progress: {
          percent: 0,
          page: format === 'pdf' ? 1 : undefined,
          chapterIndex: format === 'epub' ? 0 : undefined,
          scrollRatio: 0,
          updatedAt: Date.now(),
        },
        bookmarks: [],
      };
      await updateBook(newBook);
      mergedDeviceBooks.push(newBook);
      addedCount++;
    }
  }

  // Remove device books whose files no longer exist on the phone
  let removedCount = 0;
  for (const [path, book] of existingByPath.entries()) {
    if (!seenPaths.has(path)) {
      await deleteBook(book.id);
      removedCount++;
    }
  }

  return {
    books: [...mergedDeviceBooks, ...manualBooks],
    addedCount,
    removedCount,
    totalScanned: scanned.length,
  };
}

function hashPath(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}

/**
 * Lazily hydrates real cover thumbnails & page counts for scanned Android PDFs/EPUBs
 * in the background so the wooden bookshelf stays responsive even with 100+ books.
 */
export async function hydrateNativeCovers(
  books: BookRecord[],
  onBookHydrated: (updated: BookRecord) => void,
  signal?: { cancelled: boolean },
): Promise<void> {
  const candidates = books.filter(
    (b) => b.devicePath && !b.coverDataUrl && (b.format === 'pdf' || b.format === 'epub'),
  );

  for (const book of candidates) {
    if (signal?.cancelled) return;
    if (!book.devicePath) continue;

    try {
      if (book.format === 'pdf') {
        const res = await renderNativePdfThumbnail(book.devicePath, 300);
        if (signal?.cancelled) return;
        if (res.coverDataUrl || res.pageCount) {
          const updated: BookRecord = {
            ...book,
            coverDataUrl: res.coverDataUrl ?? book.coverDataUrl,
            pageCount: res.pageCount ?? book.pageCount,
            progress: {
              ...book.progress,
              totalPages: res.pageCount ?? book.progress.totalPages,
            },
          };
          await updateBook(updated);
          onBookHydrated(updated);
        }
      } else if (book.format === 'epub') {
        const blob = await loadDeviceFileAsBlob(book.devicePath, book.mimeType);
        if (signal?.cancelled) return;
        const meta = await extractEpubMetadata(blob);
        if (meta.coverDataUrl || meta.title || meta.author || meta.chapterCount) {
          const updated: BookRecord = {
            ...book,
            title: meta.title || book.title,
            author: meta.author || book.author,
            coverDataUrl: meta.coverDataUrl ?? book.coverDataUrl,
            pageCount: meta.chapterCount ?? book.pageCount,
          };
          await updateBook(updated);
          onBookHydrated(updated);
        }
      }
    } catch {
      // Skip thumbnail errors cleanly so book keeps its styled cloth cover
    }
  }
}
