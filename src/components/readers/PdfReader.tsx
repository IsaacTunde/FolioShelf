import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Moon,
  RotateCcw,
  Rows3,
  Share2,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { Bookmark, BookRecord } from '../../types/library';
import { getPdfJs } from '../../lib/pdfWorker';
import { shareBook } from '../../lib/nativeAndroid';
import { BookmarksDrawer } from './BookmarksDrawer';

export type PdfReadingMode = 'flip' | 'scroll';

interface PdfReaderProps {
  book: BookRecord;
  blob: Blob;
  onUpdateBook: (book: BookRecord) => void;
  onClose: () => void;
}

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 3.2;

function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));
}

function getTouchDistance(t1: Touch, t2: Touch): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  baseContainerWidth: number;
  zoom: number;
  nightMode: boolean;
  active: boolean;
  defaultAspectRatio: number;
  onRegisterEl?: (page: number, el: HTMLDivElement | null) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  baseContainerWidth,
  zoom,
  nightMode,
  active,
  defaultAspectRatio,
  onRegisterEl,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);

  const cssWidth = naturalSize
    ? Math.max(1, Math.round(naturalSize.w * Math.min(baseContainerWidth / naturalSize.w, 1.85) * zoom))
    : Math.max(240, Math.round(baseContainerWidth * zoom));
  const cssHeight = naturalSize
    ? Math.max(1, Math.round(naturalSize.h * Math.min(baseContainerWidth / naturalSize.w, 1.85) * zoom))
    : Math.round(cssWidth * defaultAspectRatio);

  useEffect(() => {
    onRegisterEl?.(pageNumber, wrapperRef.current);
    return () => onRegisterEl?.(pageNumber, null);
  }, [pageNumber, onRegisterEl]);

  useEffect(() => {
    let mounted = true;

    async function computeAndRender() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (!mounted) return;

        const baseViewport = page.getViewport({ scale: 1 });
        setNaturalSize((prev) =>
          prev && prev.w === baseViewport.width && prev.h === baseViewport.height
            ? prev
            : { w: baseViewport.width, h: baseViewport.height },
        );

        const fitWidthScale = Math.min(baseContainerWidth / baseViewport.width, 1.85);
        const finalScale = fitWidthScale * zoom;
        const cssViewport = page.getViewport({ scale: finalScale });
        const cssW = Math.max(1, Math.round(cssViewport.width));
        const cssH = Math.max(1, Math.round(cssViewport.height));

        if (!active || !canvasRef.current) {
          return;
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const renderViewport = page.getViewport({ scale: finalScale * dpr });
        const canvas = canvasRef.current;
        canvas.width = Math.max(1, Math.round(renderViewport.width));
        canvas.height = Math.max(1, Math.round(renderViewport.height));
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTaskRef.current?.cancel();
        const task = page.render({ canvasContext: ctx, viewport: renderViewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err: unknown) {
        if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
          console.error(`PDF render error (page ${pageNumber}):`, err);
        }
      }
    }

    computeAndRender();

    return () => {
      mounted = false;
      renderTaskRef.current?.cancel();
    };
  }, [pdfDoc, pageNumber, baseContainerWidth, zoom, active]);

  return (
    <div
      ref={wrapperRef}
      data-page-number={pageNumber}
      className="relative shadow-2xl rounded-sm overflow-hidden bg-white mx-auto shrink-0"
      style={{
        width: `${cssWidth}px`,
        height: `${cssHeight}px`,
        filter: nightMode ? 'invert(0.88) hue-rotate(180deg) sepia(0.18)' : 'none',
      }}
    >
      {active ? (
        <canvas ref={canvasRef} className="block bg-white" />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-[#f4efe6] text-stone-500 text-xs">
          Page {pageNumber}
        </div>
      )}
      <span className="absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-black/45 text-white text-[10px] tabular-nums pointer-events-none">
        {pageNumber}
      </span>
    </div>
  );
};

export const PdfReader: React.FC<PdfReaderProps> = ({
  book,
  blob,
  onUpdateBook,
  onClose,
}) => {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(book.pageCount ?? 1);
  const [pageNum, setPageNum] = useState<number>(Math.max(1, book.progress?.page ?? 1));
  const [zoom, setZoom] = useState<number>(1.0);
  const [livePinchScale, setLivePinchScale] = useState<number>(1.0);
  const [readingMode, setReadingMode] = useState<PdfReadingMode>(() => {
    const saved = localStorage.getItem('folioshelf_pdf_mode') as PdfReadingMode | null;
    return saved === 'scroll' || saved === 'flip' ? saved : 'flip';
  });
  const [nightMode, setNightMode] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [baseContainerWidth, setBaseContainerWidth] = useState<number>(360);
  const [defaultAspectRatio, setDefaultAspectRatio] = useState<number>(1.414);
  const [flipDirection, setFlipDirection] = useState<'next' | 'prev' | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const pageElementsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const bookRef = useRef(book);
  bookRef.current = book;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const pageNumRef = useRef(pageNum);
  pageNumRef.current = pageNum;
  const numPagesRef = useRef(numPages);
  numPagesRef.current = numPages;
  const readingModeRef = useRef(readingMode);
  readingModeRef.current = readingMode;
  const isProgrammaticScrollRef = useRef(false);

  // Persist user's Scroll vs Flip preference
  useEffect(() => {
    localStorage.setItem('folioshelf_pdf_mode', readingMode);
  }, [readingMode]);

  // Track container width for crisp responsive sizing
  useEffect(() => {
    const updateWidth = () => {
      if (!containerRef.current) return;
      const w = Math.max(260, containerRef.current.clientWidth - 24);
      setBaseContainerWidth(w);
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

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

        try {
          const firstPage = await doc.getPage(1);
          const vp = firstPage.getViewport({ scale: 1 });
          if (vp.width > 0 && vp.height > 0) {
            setDefaultAspectRatio(vp.height / vp.width);
          }
        } catch {
          // fallback aspect ratio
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
      if (
        current.progress?.page === currentPage &&
        current.progress?.totalPages === total &&
        current.progress?.percent === percent
      ) {
        return;
      }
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

  // Flip mode: render single active page
  useEffect(() => {
    if (readingMode !== 'flip' || !pdfDoc || !canvasRef.current || !containerRef.current) return;
    let active = true;

    async function renderPage() {
      try {
        renderTaskRef.current?.cancel();
        const page = await pdfDoc!.getPage(pageNum);
        if (!active || !canvasRef.current || !containerRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const containerWidth = Math.max(260, containerRef.current.clientWidth - 24);
        const fitWidthScale = Math.min(containerWidth / baseViewport.width, 1.85);
        const finalScale = fitWidthScale * zoom;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

        const viewport = page.getViewport({ scale: finalScale * dpr });
        const canvas = canvasRef.current;
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        canvas.style.width = `${Math.max(1, Math.round(viewport.width / dpr))}px`;
        canvas.style.height = `${Math.max(1, Math.round(viewport.height / dpr))}px`;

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
  }, [readingMode, pdfDoc, pageNum, zoom, persistProgress]);

  // Register page elements in Scroll mode
  const registerPageEl = useCallback((p: number, el: HTMLDivElement | null) => {
    if (el) {
      pageElementsRef.current.set(p, el);
    } else {
      pageElementsRef.current.delete(p);
    }
  }, []);

  const scrollToPage = useCallback((targetPage: number, smooth = true) => {
    const container = containerRef.current;
    const el = pageElementsRef.current.get(targetPage);
    if (!container || !el) return;
    isProgrammaticScrollRef.current = true;
    const targetTop = Math.max(0, el.offsetTop - 12);
    container.scrollTo({
      top: targetTop,
      behavior: smooth ? 'smooth' : 'auto',
    });
    window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, smooth ? 420 : 80);
  }, []);

  // When switching into Scroll mode (or initially loading in Scroll mode), jump to saved page
  useEffect(() => {
    if (readingMode !== 'scroll' || loading || !pdfDoc) return;
    const timer = window.setTimeout(() => {
      scrollToPage(pageNumRef.current, false);
      persistProgress(pageNumRef.current, pdfDoc.numPages);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [readingMode, loading, pdfDoc, scrollToPage, persistProgress]);

  // Track visible page in Scroll mode while user scrolls
  useEffect(() => {
    if (readingMode !== 'scroll' || !containerRef.current || !pdfDoc) return;
    const container = containerRef.current;
    let rafId = 0;

    const detectCurrentPage = () => {
      if (isProgrammaticScrollRef.current) return;
      const viewportCenter = container.scrollTop + container.clientHeight * 0.42;
      let closestPage = pageNumRef.current;
      let smallestDist = Infinity;

      for (const [p, el] of pageElementsRef.current.entries()) {
        const elCenter = el.offsetTop + el.offsetHeight / 2;
        const dist = Math.abs(elCenter - viewportCenter);
        if (dist < smallestDist) {
          smallestDist = dist;
          closestPage = p;
        }
      }

      if (closestPage !== pageNumRef.current) {
        setPageNum(closestPage);
        persistProgress(closestPage, pdfDoc.numPages);
      }
    };

    const onScroll = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(detectCurrentPage);
    };

    container.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      container.removeEventListener('scroll', onScroll);
    };
  }, [readingMode, pdfDoc, persistProgress]);

  // Helper to change page cleanly in both Flip and Scroll modes
  const goToPage = useCallback(
    (nextPage: number, directionHint?: 'next' | 'prev') => {
      const clamped = Math.min(numPagesRef.current, Math.max(1, nextPage));
      if (readingModeRef.current === 'flip') {
        if (clamped !== pageNumRef.current) {
          setFlipDirection(
            directionHint ?? (clamped > pageNumRef.current ? 'next' : 'prev'),
          );
          window.setTimeout(() => setFlipDirection(null), 220);
        }
        setPageNum(clamped);
        containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setPageNum(clamped);
        scrollToPage(clamped, true);
        if (pdfDoc) persistProgress(clamped, pdfDoc.numPages);
      }
    },
    [scrollToPage, pdfDoc, persistProgress],
  );

  // Two-finger / Thumb Pinch-to-Zoom + Double-Tap Zoom + Flip Swipe Gesture
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let pinching = false;
    let startDist = 0;
    let startZoom = 1;
    let currentTargetZoom = 1;
    let pinchAnchorXRatio = 0.5;
    let pinchAnchorYRatio = 0.5;

    let swipeStartX = 0;
    let swipeStartY = 0;
    let swipeCandidate = false;
    let lastTapTime = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinching = true;
        swipeCandidate = false;
        startDist = Math.max(10, getTouchDistance(e.touches[0], e.touches[1]));
        startZoom = zoomRef.current;
        currentTargetZoom = startZoom;

        const rect = container.getBoundingClientRect();
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
        pinchAnchorXRatio =
          (container.scrollLeft + midX) / Math.max(1, container.scrollWidth);
        pinchAnchorYRatio =
          (container.scrollTop + midY) / Math.max(1, container.scrollHeight);
      } else if (e.touches.length === 1 && !pinching) {
        swipeStartX = e.touches[0].clientX;
        swipeStartY = e.touches[0].clientY;
        swipeCandidate = readingModeRef.current === 'flip';
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (pinching && e.touches.length === 2) {
        e.preventDefault(); // Smooth 2-finger pinch without browser viewport hijack
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        const nextZoom = clampZoom(startZoom * (dist / startDist));
        currentTargetZoom = nextZoom;
        setLivePinchScale(nextZoom / startZoom);
      } else if (swipeCandidate && e.touches.length === 1) {
        const dy = Math.abs(e.touches[0].clientY - swipeStartY);
        const dx = Math.abs(e.touches[0].clientX - swipeStartX);
        if (dy > 45 && dy > dx) {
          swipeCandidate = false;
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (pinching && e.touches.length < 2) {
        pinching = false;
        const committedZoom = currentTargetZoom;
        setLivePinchScale(1);
        if (Math.abs(committedZoom - zoomRef.current) >= 0.02) {
          setZoom(committedZoom);
          requestAnimationFrame(() => {
            if (!containerRef.current) return;
            const c = containerRef.current;
            c.scrollLeft = Math.max(
              0,
              pinchAnchorXRatio * c.scrollWidth - c.clientWidth / 2,
            );
            c.scrollTop = Math.max(
              0,
              pinchAnchorYRatio * c.scrollHeight - c.clientHeight / 2,
            );
          });
        }
        return;
      }

      if (e.touches.length === 0 && e.changedTouches.length === 1) {
        const endX = e.changedTouches[0].clientX;
        const endY = e.changedTouches[0].clientY;
        const dx = endX - swipeStartX;
        const dy = endY - swipeStartY;

        // Horizontal swipe in Flip mode (only when not panned inside a zoomed page)
        if (swipeCandidate && Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          const atLeftEdge = container.scrollLeft <= 4;
          const atRightEdge =
            container.scrollLeft + container.clientWidth >= container.scrollWidth - 4;
          if (dx < 0 && atRightEdge && pageNumRef.current < numPagesRef.current) {
            goToPage(pageNumRef.current + 1, 'next');
            swipeCandidate = false;
            return;
          }
          if (dx > 0 && atLeftEdge && pageNumRef.current > 1) {
            goToPage(pageNumRef.current - 1, 'prev');
            swipeCandidate = false;
            return;
          }
        }
        swipeCandidate = false;

        // Double-tap quick zoom toggle (1.0x <-> 1.75x)
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
          const now = Date.now();
          if (now - lastTapTime < 280) {
            lastTapTime = 0;
            setZoom((z) => (z > 1.15 ? 1.0 : 1.75));
          } else {
            lastTapTime = now;
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        const delta = -e.deltaY * 0.004;
        setZoom((z) => clampZoom(z + delta));
      }
    };

    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: false });
    container.addEventListener('touchend', onTouchEnd, { passive: true });
    container.addEventListener('touchcancel', onTouchEnd, { passive: true });
    container.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('touchcancel', onTouchEnd);
      container.removeEventListener('wheel', onWheel);
    };
  }, [goToPage]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (bookmarksOpen) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        goToPage(pageNumRef.current + 1, 'next');
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        goToPage(pageNumRef.current - 1, 'prev');
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bookmarksOpen, goToPage, onClose]);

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
      <header className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 bg-[#221610] border-b border-amber-200/15 shadow-md">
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
              PDF · Page {pageNum} of {numPages} · {Math.round(zoom * livePinchScale * 100)}%
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Flip vs Scroll Mode Toggle */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-black/35 border border-amber-200/15 mr-0.5">
            <button
              type="button"
              onClick={() => setReadingMode('flip')}
              title="Page Flip Mode (swipe or tap Prev/Next)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition ${
                readingMode === 'flip'
                  ? 'bg-amber-600 text-white shadow'
                  : 'text-amber-200/70 hover:text-amber-100'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">Flip</span>
            </button>
            <button
              type="button"
              onClick={() => setReadingMode('scroll')}
              title="Continuous Vertical Scroll Mode"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition ${
                readingMode === 'scroll'
                  ? 'bg-amber-600 text-white shadow'
                  : 'text-amber-200/70 hover:text-amber-100'
              }`}
            >
              <Rows3 className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">Scroll</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z - 0.15))}
            aria-label="Zoom out"
            className="hidden sm:inline-flex p-2 rounded-lg hover:bg-white/10 text-amber-100/85"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1.0)}
            title="Reset Zoom (100%)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/10 text-[11px] font-medium tabular-nums text-amber-200"
          >
            {Math.round(zoom * livePinchScale * 100)}%
            {zoom !== 1 && <RotateCcw className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z + 0.15))}
            aria-label="Zoom in"
            className="hidden sm:inline-flex p-2 rounded-lg hover:bg-white/10 text-amber-100/85"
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
            onClick={() => shareBook(book, blob).catch(console.error)}
            title="Share PDF to WhatsApp, Gmail, or other apps"
            aria-label="Share PDF"
            className="p-2 rounded-lg hover:bg-white/10 text-amber-100/85 transition"
          >
            <Share2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setBookmarksOpen(true)}
            title="Bookmarks"
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition ${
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

      {/* Main PDF Viewport (Supports 2-finger / thumb pinch-to-zoom + Scroll or Flip) */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto p-3 sm:p-5 bg-[#120d0a]"
        style={{ touchAction: 'pan-x pan-y' }}
      >
        {loading && (
          <div className="h-full flex items-center justify-center text-sm text-amber-200/70 animate-pulse">
            Opening PDF pages...
          </div>
        )}
        {error && (
          <div className="max-w-sm mx-auto my-12 text-center p-6 rounded-xl bg-rose-950/40 border border-rose-500/30 text-sm text-rose-200">
            {error}
          </div>
        )}

        {!loading && !error && pdfDoc && (
          <div
            ref={stageRef}
            className="min-w-full flex flex-col items-center origin-top"
            style={{
              transform: livePinchScale !== 1 ? `scale(${livePinchScale})` : undefined,
            }}
          >
            {readingMode === 'flip' ? (
              <div
                className={`shadow-2xl rounded-sm overflow-hidden transition-all duration-200 ${
                  flipDirection === 'next'
                    ? 'translate-x-1 opacity-95'
                    : flipDirection === 'prev'
                      ? '-translate-x-1 opacity-95'
                      : ''
                }`}
                style={{
                  filter: nightMode ? 'invert(0.88) hue-rotate(180deg) sepia(0.18)' : 'none',
                }}
              >
                <canvas ref={canvasRef} className="block bg-white" />
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 sm:gap-4 pb-6">
                {Array.from({ length: numPages }, (_, idx) => {
                  const p = idx + 1;
                  const isNearby = Math.abs(p - pageNum) <= 3;
                  return (
                    <PdfPageCanvas
                      key={p}
                      pdfDoc={pdfDoc}
                      pageNumber={p}
                      baseContainerWidth={baseContainerWidth}
                      zoom={zoom}
                      nightMode={nightMode}
                      active={isNearby}
                      defaultAspectRatio={defaultAspectRatio}
                      onRegisterEl={registerPageEl}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Page Navigation Bar */}
      <footer className="shrink-0 flex items-center justify-between gap-3 px-3 sm:px-5 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-[#221610] border-t border-amber-200/15">
        <button
          type="button"
          disabled={pageNum <= 1}
          onClick={() => goToPage(pageNum - 1, 'prev')}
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
            onChange={(e) => goToPage(Number(e.target.value))}
            className="flex-1 accent-amber-500 h-1.5 cursor-pointer"
          />
          <span className="text-xs text-amber-200/80 tabular-nums shrink-0">
            {pageNum} / {numPages}
          </span>
        </div>

        <button
          type="button"
          disabled={pageNum >= numPages}
          onClick={() => goToPage(pageNum + 1, 'next')}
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
            goToPage(bm.page);
          }
        }}
        onDelete={handleDeleteBookmark}
        onClose={() => setBookmarksOpen(false)}
      />
    </div>
  );
};
