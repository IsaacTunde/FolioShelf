import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  Download,
  FileText,
  Minus,
  Plus,
  Share2,
} from 'lucide-react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import mammoth from 'mammoth';
import type { Bookmark, BookRecord, ReaderTheme } from '../../types/library';
import { formatBytes, formatLabel } from '../../lib/formatUtils';
import { isNativeAndroid, openDeviceBookExternally, shareBook } from '../../lib/nativeAndroid';
import { BookmarksDrawer } from './BookmarksDrawer';

interface DocumentReaderProps {
  book: BookRecord;
  blob: Blob;
  onUpdateBook: (book: BookRecord) => void;
  onClose: () => void;
}

const THEME_STYLES: Record<ReaderTheme, { bg: string; text: string; bar: string }> = {
  paper: {
    bg: 'bg-[#fcfaf5]',
    text: 'text-[#221c16]',
    bar: 'bg-[#f1eadc] text-[#2b2118] border-[#d9ccb4]',
  },
  sepia: {
    bg: 'bg-[#f4ebd8]',
    text: 'text-[#332414]',
    bar: 'bg-[#e7d8bc] text-[#332414] border-[#cfb994]',
  },
  night: {
    bg: 'bg-[#171412]',
    text: 'text-[#e5d9c7]',
    bar: 'bg-[#221a15] text-[#f5ebd8] border-amber-200/15',
  },
};

export const DocumentReader: React.FC<DocumentReaderProps> = ({
  book,
  blob,
  onUpdateBook,
  onClose,
}) => {
  const [renderedHtml, setRenderedHtml] = useState<string | null>(null);
  const [plainParagraphs, setPlainParagraphs] = useState<string[] | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [theme, setTheme] = useState<ReaderTheme>('sepia');
  const [fontSize, setFontSize] = useState<number>(17);
  const [scrollPct, setScrollPct] = useState<number>(Math.round(book.progress?.percent ?? 0));
  const [bookmarksOpen, setBookmarksOpen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const restoredRef = useRef(false);
  const bookRef = useRef(book);
  bookRef.current = book;

  useEffect(() => {
    let active = true;
    restoredRef.current = false;

    async function load() {
      setLoading(true);
      setError(null);
      setUnsupported(false);
      setRenderedHtml(null);
      setPlainParagraphs(null);

      try {
        if (book.format === 'docx') {
          const buffer = await blob.arrayBuffer();
          const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
          if (!active) return;
          const clean = DOMPurify.sanitize(result.value);
          setRenderedHtml(clean || '<p><em>This document appears to be empty.</em></p>');
        } else if (book.format === 'md') {
          const text = await blob.text();
          const parsed = await marked.parse(text);
          if (!active) return;
          setRenderedHtml(DOMPurify.sanitize(parsed));
        } else if (book.format === 'txt') {
          const raw = await blob.text();
          if (!active) return;
          const ext = book.fileName.split('.').pop()?.toLowerCase();
          if (ext === 'html' || ext === 'htm') {
            setRenderedHtml(DOMPurify.sanitize(raw));
          } else {
            // Strip basic RTF control words if .rtf
            const cleanText =
              ext === 'rtf'
                ? raw
                    .replace(/\\par[d]?/g, '\n\n')
                    .replace(/\\[a-z]+\d* ?/gi, '')
                    .replace(/[{}]/g, '')
                : raw;
            const paragraphs = cleanText
              .split(/\r?\n\s*\r?\n/)
              .map((p) => p.trim())
              .filter(Boolean);
            setPlainParagraphs(paragraphs.length > 0 ? paragraphs : [cleanText]);
          }
        } else {
          setUnsupported(true);
        }
      } catch (err) {
        if (active) {
          console.error(err);
          setError('Could not render this document inside the built-in reader.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [blob, book.format, book.fileName]);

  const persistScroll = useCallback(
    (ratio: number) => {
      const pct = Math.min(100, Math.max(0, Math.round(ratio * 100)));
      setScrollPct(pct);
      const current = bookRef.current;
      onUpdateBook({
        ...current,
        progress: {
          ...current.progress,
          scrollRatio: ratio,
          percent: pct,
          updatedAt: Date.now(),
        },
      });
    },
    [onUpdateBook],
  );

  // Restore scroll position after content renders
  useEffect(() => {
    if (loading || restoredRef.current || !scrollRef.current) return;
    if (!renderedHtml && !plainParagraphs) return;
    restoredRef.current = true;
    const savedRatio = book.progress?.scrollRatio ?? 0;
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (!el) return;
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      if (savedRatio > 0 && maxScroll > 0) {
        el.scrollTop = Math.round(maxScroll * savedRatio);
      } else if (maxScroll === 0) {
        persistScroll(1);
      }
    });
  }, [loading, renderedHtml, plainParagraphs, book.progress?.scrollRatio, persistScroll]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const ratio = Math.min(1, Math.max(0, el.scrollTop / maxScroll));
    setScrollPct(Math.round(ratio * 100));

    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      persistScroll(ratio);
    }, 350);
  };

  const handleDownload = () => {
    if (book.devicePath && isNativeAndroid()) {
      openDeviceBookExternally(book.devicePath, book.mimeType);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = book.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleAddBookmark = (note: string) => {
    const el = scrollRef.current;
    const maxScroll = el ? Math.max(1, el.scrollHeight - el.clientHeight) : 1;
    const ratio = el ? Math.min(1, Math.max(0, el.scrollTop / maxScroll)) : 0;
    const pct = Math.round(ratio * 100);
    const newBm: Bookmark = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label: `Position ${pct}%`,
      note: note || undefined,
      scrollRatio: ratio,
      percent: pct,
      createdAt: Date.now(),
    };
    onUpdateBook({
      ...book,
      bookmarks: [newBm, ...book.bookmarks],
    });
  };

  const styles = THEME_STYLES[theme];

  return (
    <div className={`fixed inset-0 z-40 flex flex-col ${styles.bg} ${styles.text}`}>
      {/* Header Toolbar */}
      <header
        className={`shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b ${styles.bar}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/10 hover:bg-black/15 text-xs font-medium shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Shelf</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-semibold truncate">{book.title}</h1>
            <p className="text-[10px] opacity-70 truncate">
              {formatLabel(book.format)} · {scrollPct}% read
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!unsupported && (
            <>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.max(13, s - 2))}
                aria-label="Decrease font size"
                className="p-1.5 rounded-lg hover:bg-black/10"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-[11px] font-medium tabular-nums opacity-80">
                {fontSize}px
              </span>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.min(28, s + 2))}
                aria-label="Increase font size"
                className="p-1.5 rounded-lg hover:bg-black/10"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>

              <div className="hidden sm:flex items-center gap-1 mx-1">
                {(['paper', 'sepia', 'night'] as ReaderTheme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTheme(t)}
                    title={`${t} theme`}
                    className={`w-5 h-5 rounded-full border-2 transition ${
                      t === 'paper'
                        ? 'bg-[#fcfaf5]'
                        : t === 'sepia'
                          ? 'bg-[#ebd9b8]'
                          : 'bg-[#1a1614]'
                    } ${theme === t ? 'border-amber-500 scale-110' : 'border-black/25'}`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  setTheme((t) => (t === 'paper' ? 'sepia' : t === 'sepia' ? 'night' : 'paper'))
                }
                className="sm:hidden px-2 py-1 rounded-lg bg-black/10 text-[10px] font-semibold capitalize"
              >
                {theme}
              </button>

              <button
                type="button"
                onClick={() => setBookmarksOpen(true)}
                title="Bookmarks"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-black/10 text-xs"
              >
                <BookmarkIcon className="w-4 h-4" />
                {book.bookmarks.length > 0 && (
                  <span className="text-[11px] font-semibold">{book.bookmarks.length}</span>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => shareBook(book, blob).catch(console.error)}
            title="Share document to WhatsApp, Gmail, or other apps"
            aria-label="Share document"
            className="p-2 rounded-lg hover:bg-black/10"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Content */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-5 sm:px-8 py-8"
      >
        {loading && (
          <div className="text-center py-20 text-sm opacity-70 animate-pulse">
            Opening document...
          </div>
        )}

        {error && (
          <div className="max-w-md mx-auto my-12 p-6 rounded-xl bg-rose-500/15 border border-rose-500/30 text-center space-y-3">
            <p className="text-sm">{error}</p>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold"
            >
              <Download className="w-4 h-4" />
              Open / Download Original File
            </button>
          </div>
        )}

        {!loading && unsupported && (
          <div className="max-w-md mx-auto my-12 p-6 rounded-2xl bg-black/10 border border-black/10 text-center space-y-4">
            <FileText className="w-12 h-12 mx-auto opacity-60" />
            <div>
              <h2 className="text-lg font-bold">{book.title}</h2>
              <p className="text-xs opacity-70 mt-1">
                {book.fileName} · {formatBytes(book.size)}
              </p>
            </div>
            <p className="text-xs opacity-80 leading-relaxed">
              This document format cannot be rendered directly inside a web browser. You can still
              keep it organized on your shelf and open it with your phone&apos;s default app below.
            </p>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold shadow transition"
            >
              <Download className="w-4 h-4" />
              Open / Download File
            </button>
          </div>
        )}

        {!loading && renderedHtml && (
          <article
            className="reader-prose max-w-2xl mx-auto pb-20"
            style={{
              fontSize: `${fontSize}px`,
              fontFamily: 'var(--font-sans)',
            }}
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />
        )}

        {!loading && plainParagraphs && (
          <article
            className="reader-prose max-w-2xl mx-auto pb-20"
            style={{
              fontSize: `${fontSize}px`,
              fontFamily: 'var(--font-sans)',
            }}
          >
            {plainParagraphs.map((para, idx) => (
              <p key={idx} className="whitespace-pre-line">
                {para}
              </p>
            ))}
          </article>
        )}
      </div>

      {/* Bottom Reading Progress Bar */}
      {!unsupported && (
        <footer className={`shrink-0 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-t ${styles.bar}`}>
          <div className="max-w-2xl mx-auto flex items-center gap-3">
            <div className="flex-1 h-1.5 rounded-full bg-black/15 overflow-hidden">
              <div
                className="h-full bg-amber-600 rounded-full transition-all"
                style={{ width: `${scrollPct}%` }}
              />
            </div>
            <span className="text-[11px] opacity-75 tabular-nums">{scrollPct}%</span>
          </div>
        </footer>
      )}

      <BookmarksDrawer
        isOpen={bookmarksOpen}
        bookmarks={book.bookmarks}
        currentLocationLabel={`Position ${scrollPct}%`}
        onAdd={handleAddBookmark}
        onJump={(bm) => {
          if (scrollRef.current && bm.scrollRatio !== undefined) {
            const maxScroll = Math.max(
              0,
              scrollRef.current.scrollHeight - scrollRef.current.clientHeight,
            );
            scrollRef.current.scrollTo({
              top: Math.round(maxScroll * bm.scrollRatio),
              behavior: 'smooth',
            });
          }
        }}
        onDelete={(id) =>
          onUpdateBook({
            ...book,
            bookmarks: book.bookmarks.filter((b) => b.id !== id),
          })
        }
        onClose={() => setBookmarksOpen(false)}
      />
    </div>
  );
};
