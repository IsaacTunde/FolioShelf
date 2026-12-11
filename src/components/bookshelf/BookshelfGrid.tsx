import React, { useEffect, useState } from 'react';
import { Bookmark, Heart, MoreVertical, BookOpen, Share2 } from 'lucide-react';
import type { BookRecord, Shelf, ViewMode } from '../../types/library';
import { BookCard, BookTitlePlaque } from './BookCard';
import { BookSpine } from './BookSpine';
import { formatBadgeColors, formatBytes, formatLabel } from '../../lib/formatUtils';
import { shareBook } from '../../lib/nativeAndroid';

interface BookshelfGridProps {
  books: BookRecord[];
  shelves: Shelf[];
  viewMode: ViewMode;
  onOpenBook: (book: BookRecord) => void;
  onManageBook: (book: BookRecord) => void;
}

function useShelfColumns(viewMode: ViewMode): number {
  const getCols = () => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 390;
    if (viewMode === 'spines') {
      if (w < 440) return 6;
      if (w < 640) return 8;
      if (w < 900) return 12;
      if (w < 1200) return 16;
      return 20;
    }
    // Bookshelf covers view: 3 across on phones so titles stay crisp & readable
    if (w < 540) return 3;
    if (w < 820) return 4;
    if (w < 1120) return 5;
    return 6;
  };

  const [cols, setCols] = useState<number>(getCols);

  useEffect(() => {
    const onResize = () => setCols(getCols());
    setCols(getCols());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  return cols;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export const BookshelfGrid: React.FC<BookshelfGridProps> = ({
  books,
  shelves,
  viewMode,
  onOpenBook,
  onManageBook,
}) => {
  const cols = useShelfColumns(viewMode);

  if (viewMode === 'list') {
    const shelfMap = new Map(shelves.map((s) => [s.id, s.name]));
    return (
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 space-y-2.5">
        {books.map((book) => {
          const pct = Math.round(book.progress?.percent ?? 0);
          return (
            <div
              key={book.id}
              onClick={() => onOpenBook(book)}
              className="flex items-center gap-3.5 p-3 rounded-xl bg-[#271a12]/90 hover:bg-[#322117] border border-amber-200/10 cursor-pointer transition shadow-md group"
            >
              {/* Mini cover */}
              <div
                className="w-12 h-16 rounded-r-[4px] rounded-l-[2px] overflow-hidden shrink-0 shadow-md relative flex items-center justify-center"
                style={{ backgroundColor: book.spineStyle.bg }}
              >
                {book.coverDataUrl ? (
                  <img
                    src={book.coverDataUrl}
                    alt={book.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span
                    className="text-[9px] font-bold text-center px-1 leading-tight line-clamp-3"
                    style={{
                      fontFamily: 'var(--font-display)',
                      color: book.spineStyle.text,
                    }}
                  >
                    {book.title}
                  </span>
                )}
              </div>

              {/* Metadata */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm sm:text-base font-semibold text-amber-50 truncate group-hover:text-amber-300 transition">
                    {book.title}
                  </h3>
                  {book.isFavorite && (
                    <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs text-amber-200/65 truncate mt-0.5">
                  {book.author} · {shelfMap.get(book.shelfId) ?? 'Main Shelf'} ·{' '}
                  {formatBytes(book.size)}
                </p>

                <div className="flex items-center gap-2.5 mt-2">
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${formatBadgeColors(
                      book.format,
                    )}`}
                  >
                    {formatLabel(book.format)}
                  </span>
                  {book.bookmarks.length > 0 && (
                    <span className="text-[11px] text-amber-300/85 flex items-center gap-1">
                      <Bookmark className="w-3 h-3 fill-amber-300/85" />
                      {book.bookmarks.length}
                    </span>
                  )}
                  <div className="flex-1 max-w-[160px] flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-black/45 overflow-hidden">
                      <div
                        className="h-full bg-amber-400 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-amber-200/65 tabular-nums">{pct}%</span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenBook(book);
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600/35 text-amber-200 text-xs font-medium border border-amber-400/20 transition"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Read
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    shareBook(book).catch(console.error);
                  }}
                  aria-label={`Share ${book.title}`}
                  title="Share to WhatsApp, Gmail, or other apps"
                  className="p-2 rounded-lg text-amber-200/75 hover:text-amber-100 hover:bg-white/10 transition"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onManageBook(book);
                  }}
                  aria-label="Manage book"
                  className="p-2 rounded-lg text-amber-200/70 hover:text-amber-100 hover:bg-white/10 transition"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Chunk into wooden shelves
  const rows = chunkArray(books, cols);

  if (viewMode === 'spines') {
    return (
      <div className="max-w-6xl mx-auto px-2 sm:px-6 py-4">
        <div
          className="rounded-xl overflow-hidden bg-[#090808] border-[6px] sm:border-[10px] shadow-2xl"
          style={{ borderColor: 'var(--case-side)' }}
        >
          {rows.map((row, rowIdx) => (
            <div key={rowIdx} className="relative">
              {/* Books standing side by side on this wooden shelf */}
              <div className="shelf-bay px-3 sm:px-5 pt-6 pb-0 flex items-end gap-[5px] sm:gap-[7px] overflow-x-auto no-scrollbar min-h-[256px]">
                {row.map((book) => (
                  <BookSpine
                    key={book.id}
                    book={book}
                    onOpen={onOpenBook}
                    onManage={onManageBook}
                  />
                ))}
              </div>
              {/* Realistic Wooden Plank */}
              <div className="wood-plank" />
              {/* Deep dark shelf row label strip */}
              <div className="bg-[#090808] px-4 py-1.5 flex items-center justify-between text-[10px] text-amber-200/50 border-b border-white/5">
                <span>Shelf {rowIdx + 1}</span>
                <span>{row.length} {row.length === 1 ? 'volume' : 'volumes'}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Default: Classic Wooden Library Bookshelf (Front Covers + Crisp Title Plaques on Dark Shelf Bay)
  return (
    <div className="max-w-6xl mx-auto px-2 sm:px-6 py-4">
      <div
        className="rounded-xl overflow-hidden bg-[#090808] border-[6px] sm:border-[10px] shadow-2xl"
        style={{ borderColor: 'var(--case-side)' }}
      >
        {rows.map((row, rowIdx) => (
          <div key={rowIdx} className="relative">
            {/* Shelf bay holding books standing right on top of the plank */}
            <div
              className="shelf-bay px-3 sm:px-6 pt-5 pb-0 grid gap-3 sm:gap-5 items-end"
              style={{
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              }}
            >
              {row.map((book) => (
                <BookCard
                  key={book.id}
                  book={book}
                  onOpen={onOpenBook}
                  onManage={onManageBook}
                />
              ))}
            </div>

            {/* 3D Wooden Plank directly beneath the books */}
            <div className="wood-plank" />

            {/* Library Nameplates strip right below the wooden edge */}
            <div
              className="bg-[#090808] px-3 sm:px-6 py-2 grid gap-3 sm:gap-5 border-b border-white/5"
              style={{
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              }}
            >
              {row.map((book) => (
                <BookTitlePlaque key={book.id} book={book} onOpen={onOpenBook} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
