import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  ChevronLeft,
  ChevronRight,
  List,
  Minus,
  Plus,
  Share2,
  X,
} from 'lucide-react';
import type { Bookmark, BookRecord, ReaderTheme } from '../../types/library';
import { parseEpubForReader, type ParsedEpub } from '../../lib/epubParser';
import { shareBook } from '../../lib/nativeAndroid';
import { BookmarksDrawer } from './BookmarksDrawer';

interface EpubReaderProps {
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

export const EpubReader: React.FC<EpubReaderProps> = ({
  book,
  blob,
  onUpdateBook,
  onClose,
}) => {
  const [parsed, setParsed] = useState<ParsedEpub | null>(null);
  const [chapterIndex, setChapterIndex] = useState<number>(book.progress?.chapterIndex ?? 0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [theme, setTheme] = useState<ReaderTheme>('sepia');
  const [fontSize, setFontSize] = useState<number>(17);
  const [tocOpen, setTocOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const pendingScrollRatio = useRef<number | null>(book.progress?.scrollRatio ?? null);
  const saveTimerRef = useRef<number | null>(null);
  const bookRef = useRef(book);
  bookRef.current = book;

  useEffect(() => {
    let active = true;
    let cleanupFn: (() => void) | undefined;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await parseEpubForReader(blob, book.title);
        if (!active) {
          result.cleanup();
          return;
        }
        cleanupFn = result.cleanup;
        setParsed(result);
        setChapterIndex((prev) =>
          Math.min(Math.max(0, prev), Math.max(0, result.chapters.length - 1)),
        );
      } catch (err) {
        if (active) {
          console.error(err);
          setError('Could not parse this EPUB file.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
      cleanupFn?.();
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [blob, book.title]);

  const computeOverallPercent = useCallback(
    (chIdx: number, totalCh: number, scrollRatio: number) => {
      if (totalCh <= 0) return 0;
      const raw = ((chIdx + Math.min(1, Math.max(0, scrollRatio))) / totalCh) * 100;
      return Math.min(100, Math.max(1, Math.round(raw)));
    },
    [],
  );

  const persistProgress = useCallback(
    (chIdx: number, scrollRatio: number) => {
      if (!parsed || parsed.chapters.length === 0) return;
      const total = parsed.chapters.length;
      const percent = computeOverallPercent(chIdx, total, scrollRatio);
      const current = bookRef.current;
      onUpdateBook({
        ...current,
        pageCount: total,
        progress: {
          ...current.progress,
          chapterIndex: chIdx,
          totalChapters: total,
          scrollRatio,
          percent,
          updatedAt: Date.now(),
        },
      });
    },
    [parsed, computeOverallPercent, onUpdateBook],
  );

  // Restore scroll position on chapter load
  useEffect(() => {
    if (!parsed || !scrollRef.current) return;
    const el = scrollRef.current;
    const ratio = pendingScrollRatio.current;
    pendingScrollRatio.current = null;

    requestAnimationFrame(() => {
      if (ratio !== null && ratio > 0) {
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
        el.scrollTop = Math.round(maxScroll * ratio);
      } else {
        el.scrollTop = 0;
      }
      persistProgress(chapterIndex, ratio ?? 0);
    });
  }, [parsed, chapterIndex, persistProgress]);

  const handleScroll = () => {
    if (!scrollRef.current || !parsed) return;
    const el = scrollRef.current;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const ratio = Math.min(1, Math.max(0, el.scrollTop / maxScroll));

    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      persistProgress(chapterIndex, ratio);
    }, 350);
  };

  const currentChapter = parsed?.chapters[chapterIndex];
  const totalChapters = parsed?.chapters.length ?? 0;

  const getCurrentScrollRatio = () => {
    const el = scrollRef.current;
    if (!el) return 0;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    return Math.min(1, Math.max(0, el.scrollTop / maxScroll));
  };

  const handleAddBookmark = (note: string) => {
    const ratio = getCurrentScrollRatio();
    const chTitle = currentChapter?.title || `Chapter ${chapterIndex + 1}`;
    const newBm: Bookmark = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label: chTitle,
      note: note || undefined,
      chapterIndex,
      chapterTitle: chTitle,
      scrollRatio: ratio,
      percent: computeOverallPercent(chapterIndex, totalChapters, ratio),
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
              {currentChapter ? currentChapter.title : 'EPUB'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* TOC toggle */}
          <button
            type="button"
            onClick={() => setTocOpen(true)}
            title="Table of Contents"
            className="p-2 rounded-lg hover:bg-black/10"
          >
            <List className="w-4 h-4" />
          </button>

          {/* Font size */}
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

          {/* Theme pills */}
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

          {/* Mobile cycle theme button */}
          <button
            type="button"
            onClick={() =>
              setTheme((t) => (t === 'paper' ? 'sepia' : t === 'sepia' ? 'night' : 'paper'))
            }
            className="sm:hidden px-2 py-1 rounded-lg bg-black/10 text-[10px] font-semibold capitalize"
          >
            {theme}
          </button>

          {/* Share */}
          <button
            type="button"
            onClick={() => shareBook(book, blob).catch(console.error)}
            title="Share EPUB to WhatsApp, Gmail, or other apps"
            aria-label="Share EPUB"
            className="p-2 rounded-lg hover:bg-black/10"
          >
            <Share2 className="w-4 h-4" />
          </button>

          {/* Bookmarks */}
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
        </div>
      </header>

      {/* Main Reading Canvas */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-5 sm:px-8 py-8"
      >
        {loading && (
          <div className="text-center py-20 text-sm opacity-70 animate-pulse">
            Opening EPUB chapters...
          </div>
        )}
        {error && (
          <div className="max-w-md mx-auto my-12 p-5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-sm text-center">
            {error}
          </div>
        )}
        {!loading && !error && currentChapter && (
          <article
            className="reader-prose max-w-2xl mx-auto pb-16"
            style={{
              fontSize: `${fontSize}px`,
              fontFamily: 'var(--font-sans)',
            }}
            dangerouslySetInnerHTML={{ __html: currentChapter.html }}
          />
        )}
      </div>

      {/* Bottom Chapter Navigation */}
      <footer
        className={`shrink-0 flex items-center justify-between gap-3 px-3 sm:px-5 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] border-t ${styles.bar}`}
      >
        <button
          type="button"
          disabled={chapterIndex <= 0}
          onClick={() => setChapterIndex((i) => Math.max(0, i - 1))}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black/10 hover:bg-black/15 disabled:opacity-35 text-xs font-medium"
        >
          <ChevronLeft className="w-4 h-4" />
          Prev Chapter
        </button>

        <span className="text-xs opacity-75 tabular-nums">
          Ch. {totalChapters > 0 ? chapterIndex + 1 : 0} / {totalChapters} ·{' '}
          {Math.round(book.progress?.percent ?? 0)}%
        </span>

        <button
          type="button"
          disabled={chapterIndex >= totalChapters - 1}
          onClick={() => setChapterIndex((i) => Math.min(totalChapters - 1, i + 1))}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black/10 hover:bg-black/15 disabled:opacity-35 text-xs font-medium"
        >
          Next Chapter
          <ChevronRight className="w-4 h-4" />
        </button>
      </footer>

      {/* Table of Contents Drawer */}
      {tocOpen && parsed && (
        <div
          className="fixed inset-0 z-50 flex justify-start bg-black/65 backdrop-blur-xs"
          onClick={() => setTocOpen(false)}
        >
          <div
            className="w-full max-w-xs h-full bg-[#1f1510] text-amber-50 border-r border-amber-200/15 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-amber-200/10">
              <h3 className="font-semibold text-sm text-amber-100">Table of Contents</h3>
              <button
                type="button"
                onClick={() => setTocOpen(false)}
                className="p-1.5 rounded-lg text-amber-200/70 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {parsed.toc.map((item, idx) => {
                const active = item.chapterIndex === chapterIndex;
                return (
                  <button
                    key={`${item.href}-${idx}`}
                    type="button"
                    onClick={() => {
                      setChapterIndex(item.chapterIndex);
                      setTocOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition ${
                      active
                        ? 'bg-amber-600/30 text-amber-200 font-semibold border border-amber-400/25'
                        : 'text-amber-100/80 hover:bg-white/10'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <BookmarksDrawer
        isOpen={bookmarksOpen}
        bookmarks={book.bookmarks}
        currentLocationLabel={currentChapter?.title || `Chapter ${chapterIndex + 1}`}
        onAdd={handleAddBookmark}
        onJump={(bm) => {
          if (bm.chapterIndex !== undefined) {
            pendingScrollRatio.current = bm.scrollRatio ?? 0;
            if (bm.chapterIndex === chapterIndex && scrollRef.current) {
              const maxScroll = Math.max(
                0,
                scrollRef.current.scrollHeight - scrollRef.current.clientHeight,
              );
              scrollRef.current.scrollTop = Math.round(maxScroll * (bm.scrollRatio ?? 0));
            } else {
              setChapterIndex(bm.chapterIndex);
            }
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
