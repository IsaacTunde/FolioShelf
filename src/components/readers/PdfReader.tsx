import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { Bookmark, BookRecord } from '../../types/library';
import { getPdfJs } from '../../lib/pdfWorker';
import { BookmarksDrawer } from './BookmarksDrawer';

interface PdfReaderProps {
  book: BookRecord;
  blob: Blob;
  onUpdateBook: (book: BookRecord) => void;
  onClose: () => void;
}

export const PdfReader: React.FC<PdfReaderProps> = ({
  book,
  blob,
  onUpdateBook,
  onClose,
}) => {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(book.pageCount ?? 1);
  const [pageNum, setPageNum] = useState<number>(Math.max(1, book.progress?.page ?? 1));
  const [zoom, setZoom] = useState<number>(1.0); // multiplier on top of fit-width
  const [nightMode, setNightMode] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const bookRef = useRef(book);
  bookRef.current = book;

  // Load PDF document
  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const pdfjs = getPdfJs();
        const buffer = await blob.arrayBuffer();
        const task = pdfjs.getDocument({ data: new Uint8Array(buffer) });
        const doc = await task.promise;
        if (cancelled) {
          await doc.destroy();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setPageNum((prev) => Math.min(Math.max(1, prev), doc.numPages));
      } catch (err) {
        if (!cancelled) {
          console.error(err);
          setError('Unable to open this PDF file. It may be corrupted or password-protected.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      loadedDoc?.destroy();
    };
  }, [blob]);

  // Save reading progress whenever page changes
  const persistProgress = useCallback(
    (currentPage: number, total: number) => {
      if (total <= 0) return;
      const percent = total === 1 ? 100 : Math.round((currentPage / total) * 100);
      const current = bookRef.current;
      onUpdateBook({
        ...current,
        pageCount: total,
        progress: {
          ...current.progress,
          page: currentPage,
          totalPages: total,
          percent,
          updatedAt: Date.now(),
        },
      });
    },
    [onUpdateBook],
  );

  // Render current page onto canvas
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || !containerRef.current) return;
    let active = true;

    async function renderPage() {
      try {
        renderTaskRef.current?.cancel();
        const page = await pdfDoc!.getPage(pageNum);
        if (!active || !canvasRef.current || !containerRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const containerWidth = Math.max(280, containerRef.current.clientWidth - 24);
        const fitWidthScale = Math.min(containerWidth / baseViewport.width, 1.8);
        const finalScale = fitWidthScale * zoom;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

        const viewport = page.getViewport({ scale: finalScale * dpr });
        const canvas = canvasRef.current;
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        canvas.style.width = `${Math.round(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.round(viewport.height / dpr)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;

        if (active) {
          persistProgress(pageNum, pdfDoc!.numPages);
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
          console.error('PDF render error:', err);
        }
      }
    }

    renderPage();

    const onResize = () => {
      renderPage();
    };
    window.addEventListener('resize', onResize);
    return () => {
      active = false;
      window.removeEventListener('resize', onResize);
      renderTaskRef.current?.cancel();
    };
  }, [pdfDoc, pageNum, zoom, persistProgress]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (bookmarksOpen) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        setPageNum((p) => Math.min(numPages, p + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        setPageNum((p) => Math.max(1, p - 1));
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [numPages, bookmarksOpen, onClose]);

  const handleAddBookmark = (note: string) => {
    const newBm: Bookmark = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label: `Page ${pageNum} of ${numPages}`,
      note: note || undefined,
      page: pageNum,
      percent: Math.round((pageNum / Math.max(1, numPages)) * 100),
      createdAt: Date.now(),
    };
    onUpdateBook({
      ...book,
      bookmarks: [newBm, ...book.bookmarks],
    });
  };

  const handleDeleteBookmark = (id: string) => {
    onUpdateBook({
      ...book,
      bookmarks: book.bookmarks.filter((b) => b.id !== id),
    });
  };

  const isCurrentPageBookmarked = book.bookmarks.some((b) => b.page === pageNum);

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#16110e] text-amber-50">
      {/* Top Reader Toolbar */}
      <header className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-[#221610] border-b border-amber-200/15 shadow-md">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-amber-100 transition shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Shelf</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-semibold text-amber-50 truncate">
              {book.title}
            </h1>
            <p className="text-[10px] text-amber-200/60 truncate">
              PDF · Page {pageNum} of {numPages}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
            aria-label="Zoom out"
            className="p-2 rounded-lg hover:bg-white/10 text-amber-100/85"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1.0)}
            title="Reset Zoom"
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/10 text-[11px] font-medium tabular-nums text-amber-200"
          >
            {Math.round(zoom * 100)}%
            {zoom !== 1 && <RotateCcw className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.15).toFixed(2)))}
            aria-label="Zoom in"
            className="p-2 rounded-lg hover:bg-white/10 text-amber-100/85"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setNightMode((n) => !n)}
            title={nightMode ? 'Switch to Paper View' : 'Night Reading Filter'}
            className={`p-2 rounded-lg transition ${
              nightMode ? 'bg-amber-500/25 text-amber-300' : 'hover:bg-white/10 text-amber-100/85'
            }`}
          >
            {nightMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setBookmarksOpen(true)}
            title="Bookmarks"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
              isCurrentPageBookmarked
                ? 'bg-amber-600/35 text-amber-200 border border-amber-400/30'
                : 'hover:bg-white/10 text-amber-100/85'
            }`}
          >
            <BookmarkIcon
              className={`w-4 h-4 ${isCurrentPageBookmarked ? 'fill-amber-300 text-amber-300' : ''}`}
            />
            {book.bookmarks.length > 0 && (
              <span className="text-[11px] tabular-nums">{book.bookmarks.length}</span>
            )}
          </button>
        </div>
      </header>

      {/* Main PDF Viewport */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto flex justify-center items-start p-3 sm:p-5 bg-[#120d0a]"
      >
        {loading && (
          <div className="my-auto text-center text-sm text-amber-200/70 animate-pulse">
            Opening PDF pages...
          </div>
        )}
        {error && (
          <div className="my-auto max-w-sm text-center p-6 rounded-xl bg-rose-950/40 border border-rose-500/30 text-sm text-rose-200">
            {error}
          </div>
        )}
        {!loading && !error && (
          <div
            className="shadow-2xl rounded-sm overflow-hidden transition-all"
            style={{
              filter: nightMode ? 'invert(0.88) hue-rotate(180deg) sepia(0.18)' : 'none',
            }}
          >
            <canvas ref={canvasRef} className="block bg-white" />
          </div>
        )}
      </div>

      {/* Bottom Page Navigation Bar */}
      <footer className="shrink-0 flex items-center justify-between gap-3 px-3 sm:px-5 py-2.5 bg-[#221610] border-t border-amber-200/15">
        <button
          type="button"
          disabled={pageNum <= 1}
          onClick={() => {
            setPageNum((p) => Math.max(1, p - 1));
            containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-35 text-xs font-medium transition"
        >
          <ChevronLeft className="w-4 h-4" />
          Prev
        </button>

        <div className="flex-1 max-w-md flex items-center gap-3">
          <input
            type="range"
            min={1}
            max={Math.max(1, numPages)}
            value={pageNum}
            onChange={(e) => {
              setPageNum(Number(e.target.value));
              containerRef.current?.scrollTo({ top: 0 });
            }}
            className="flex-1 accent-amber-500 h-1.5 cursor-pointer"
          />
          <span className="text-xs text-amber-200/80 tabular-nums shrink-0">
            {pageNum} / {numPages}
          </span>
        </div>

        <button
          type="button"
          disabled={pageNum >= numPages}
          onClick={() => {
            setPageNum((p) => Math.min(numPages, p + 1));
            containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-35 text-xs font-medium transition"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </footer>

      <BookmarksDrawer
        isOpen={bookmarksOpen}
        bookmarks={book.bookmarks}
        currentLocationLabel={`Page ${pageNum} of ${numPages}`}
        onAdd={handleAddBookmark}
        onJump={(bm) => {
          if (bm.page) {
            setPageNum(Math.min(numPages, Math.max(1, bm.page)));
            containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
        onDelete={handleDeleteBookmark}
        onClose={() => setBookmarksOpen(false)}
      />
    </div>
  );
};
