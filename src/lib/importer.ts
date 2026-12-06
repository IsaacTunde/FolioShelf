import type { BookRecord } from '../types/library';
import {
  cleanFileNameToTitle,
  detectBookFormat,
  generateSpineStyle,
  isSupportedBookFile,
} from './formatUtils';
import { getPdfJs } from './pdfWorker';
import { extractEpubMetadata } from './epubParser';
import { saveBookWithFile } from './storage';

async function extractPdfMetadataAndCover(
  file: Blob,
): Promise<{ title?: string; author?: string; pageCount?: number; coverDataUrl?: string }> {
  try {
    const pdfjs = getPdfJs();
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
    const pdf = await loadingTask.promise;

    let title: string | undefined;
    let author: string | undefined;
    try {
      const meta = await pdf.getMetadata();
      const info = meta.info as Record<string, unknown> | undefined;
      if (info && typeof info.Title === 'string' && info.Title.trim().length > 1) {
        const rawTitle = info.Title.trim();
        // Ignore generic junk PDF titles
        if (!/^microsoft word|untitled|document\d*$/i.test(rawTitle)) {
          title = rawTitle;
        }
      }
      if (info && typeof info.Author === 'string' && info.Author.trim().length > 0) {
        author = info.Author.trim();
      }
    } catch {
      // ignore metadata errors
    }

    let coverDataUrl: string | undefined;
    try {
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 1 });
      const targetWidth = 300;
      const scale = targetWidth / viewport.width;
      const scaledViewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(scaledViewport.width));
      canvas.height = Math.max(1, Math.round(scaledViewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: scaledViewport }).promise;
        coverDataUrl = canvas.toDataURL('image/jpeg', 0.8);
      }
    } catch {
      // cover rendering fallback -> generated hardcover
    }

    const pageCount = pdf.numPages;
    await pdf.destroy();
    return { title, author, pageCount, coverDataUrl };
  } catch {
    return {};
  }
}

async function extractTextPreviewTitle(file: Blob, isMarkdown: boolean): Promise<string | undefined> {
  try {
    const slice = file.slice(0, 2048);
    const text = await slice.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return undefined;
    if (isMarkdown) {
      const h1 = lines.find((l) => l.startsWith('# '));
      if (h1) {
        const cleaned = h1.replace(/^#+\s*/, '').trim();
        if (cleaned.length >= 2 && cleaned.length <= 100) return cleaned;
      }
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export interface ImportProgress {
  current: number;
  total: number;
  fileName: string;
}

export async function importSingleFile(file: File, shelfId = 'general'): Promise<BookRecord> {
  const format = detectBookFormat(file.name, file.type);
  const fallbackTitle = cleanFileNameToTitle(file.name);

  let title = fallbackTitle;
  let author = 'Local Library';
  let coverDataUrl: string | undefined;
  let pageCount: number | undefined;

  if (format === 'pdf') {
    const pdfInfo = await extractPdfMetadataAndCover(file);
    if (pdfInfo.title) title = pdfInfo.title;
    if (pdfInfo.author) author = pdfInfo.author;
    coverDataUrl = pdfInfo.coverDataUrl;
    pageCount = pdfInfo.pageCount;
  } else if (format === 'epub') {
    const epubInfo = await extractEpubMetadata(file);
    if (epubInfo.title) title = epubInfo.title;
    if (epubInfo.author) author = epubInfo.author;
    coverDataUrl = epubInfo.coverDataUrl;
    pageCount = epubInfo.chapterCount;
  } else if (format === 'md') {
    const mdTitle = await extractTextPreviewTitle(file, true);
    if (mdTitle) title = mdTitle;
    author = 'Markdown Document';
  } else if (format === 'docx') {
    author = 'Word Document';
  } else if (format === 'txt') {
    author = 'Text Document';
  }

  const now = Date.now();
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${now}-${Math.random().toString(36).slice(2, 10)}`;

  const book: BookRecord = {
    id,
    title,
    author,
    fileName: file.name,
    format,
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    addedAt: now,
    lastOpenedAt: null,
    shelfId,
    isFavorite: false,
    coverDataUrl,
    spineStyle: generateSpineStyle(`${title}-${file.name}`, file.size),
    pageCount,
    progress: {
      percent: 0,
      page: format === 'pdf' ? 1 : undefined,
      totalPages: format === 'pdf' ? pageCount : undefined,
      chapterIndex: format === 'epub' ? 0 : undefined,
      totalChapters: format === 'epub' ? pageCount : undefined,
      scrollRatio: 0,
      updatedAt: now,
    },
    bookmarks: [],
  };

  await saveBookWithFile(book, file);
  return book;
}

export async function importFilesBatch(
  files: File[],
  shelfId = 'general',
  onProgress?: (p: ImportProgress) => void,
): Promise<{ imported: BookRecord[]; skipped: number }> {
  const validFiles = files.filter(isSupportedBookFile);
  const skipped = files.length - validFiles.length;
  const imported: BookRecord[] = [];

  for (let i = 0; i < validFiles.length; i++) {
    const file = validFiles[i];
    onProgress?.({ current: i + 1, total: validFiles.length, fileName: file.name });
    try {
      const book = await importSingleFile(file, shelfId);
      imported.push(book);
    } catch (err) {
      console.error('Failed to import file:', file.name, err);
    }
  }

  return { imported, skipped };
}

export async function pickDirectoryFiles(): Promise<File[] | null> {
  const win = window as unknown as {
    showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
  };
  if (typeof win.showDirectoryPicker !== 'function') {
    return null;
  }

  const dirHandle = await win.showDirectoryPicker();
  const collected: File[] = [];

  async function walk(handle: FileSystemDirectoryHandle, depth = 0) {
    if (depth > 4) return;
    // @ts-expect-error values() is available on FileSystemDirectoryHandle in supporting browsers
    for await (const entry of handle.values()) {
      if (entry.kind === 'file') {
        try {
          const file: File = await entry.getFile();
          if (isSupportedBookFile(file)) {
            collected.push(file);
          }
        } catch {
          // skip unreadable file
        }
      } else if (entry.kind === 'directory') {
        await walk(entry, depth + 1);
      }
    }
  }

  await walk(dirHandle);
  return collected;
}
