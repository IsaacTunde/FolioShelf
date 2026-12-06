import React from 'react';
import { Bookmark, Heart, MoreVertical } from 'lucide-react';
import type { BookRecord } from '../../types/library';
import { formatBadgeColors, formatLabel } from '../../lib/formatUtils';

interface BookCardProps {
  book: BookRecord;
  onOpen: (book: BookRecord) => void;
  onManage: (book: BookRecord) => void;
}

export const BookCard: React.FC<BookCardProps> = ({ book, onOpen, onManage }) => {
  const { spineStyle, progress, coverDataUrl } = book;
  const pct = Math.round(progress?.percent ?? 0);

  return (
    <div className="flex flex-col items-center group w-full max-w-[146px] mx-auto">
      {/* Standing 3D Book sitting directly on the wooden plank */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(book)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(book);
          }
        }}
        className="book-3d relative w-full aspect-[2/3] rounded-r-[5px] rounded-l-[2px] overflow-hidden cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-amber-400"
        style={{
          backgroundColor: spineStyle.bg,
        }}
        aria-label={`Open ${book.title}`}
      >
        {/* Right-edge simulated paper thickness */}
        <div className="book-pages-edge absolute top-[3px] bottom-[3px] right-0 w-[4px] z-10 opacity-85" />

        {/* Left-edge hardcover spine hinge */}
        <div className="book-hinge absolute inset-y-0 left-0 w-[14px] z-20 pointer-events-none" />

        {/* Cover content: Real extracted thumbnail OR Classic Hardcover */}
        {coverDataUrl ? (
          <div className="relative w-full h-full">
            <img
              src={coverDataUrl}
              alt={book.title}
              loading="lazy"
              className="w-full h-full object-cover object-top"
            />
            {/* Subtle bottom title scrim on graphic covers for legibility */}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent pt-8 pb-2 px-2.5 pl-4">
              <p className="text-[11px] font-semibold leading-tight text-amber-50 line-clamp-2 drop-shadow">
                {book.title}
              </p>
            </div>
          </div>
        ) : (
          <div
            className="cloth-texture relative w-full h-full flex flex-col justify-between p-2.5 pl-4 pr-3"
            style={{ color: spineStyle.text }}
          >
            {/* Decorative gold embossing frame */}
            <div
              className="absolute inset-[7px] left-[15px] right-[7px] rounded-[2px] pointer-events-none opacity-45"
              style={{
                border:
                  spineStyle.pattern === 'minimal'
                    ? 'none'
                    : `1px solid ${spineStyle.accent}`,
              }}
            />

            {spineStyle.pattern === 'bands' && (
              <>
                <div
                  className="absolute top-3 left-[14px] right-[4px] h-[2px] opacity-55"
                  style={{ backgroundColor: spineStyle.accent }}
                />
                <div
                  className="absolute bottom-6 left-[14px] right-[4px] h-[2px] opacity-55"
                  style={{ backgroundColor: spineStyle.accent }}
                />
              </>
            )}

            {/* Top space for badges */}
            <div className="h-4" />

            {/* Book title embossed in center */}
            <div className="relative z-10 my-auto text-center px-1">
              <h3
                className="font-bold leading-snug line-clamp-4 tracking-tight drop-shadow-sm"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 'clamp(0.88rem, 2.3vw, 1.05rem)',
                  color: spineStyle.text,
                }}
              >
                {book.title}
              </h3>
              <div
                className="w-7 h-[1.5px] mx-auto my-1.5 opacity-70"
                style={{ backgroundColor: spineStyle.accent }}
              />
              <p className="text-[9.5px] uppercase tracking-wider opacity-75 line-clamp-1">
                {book.author}
              </p>
            </div>

            <div className="h-3" />
          </div>
        )}

        {/* Format pill badge (top-left, clear of hinge) */}
        <span
          className={`absolute top-1.5 left-3 z-30 text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded border backdrop-blur-sm shadow ${formatBadgeColors(
            book.format,
          )}`}
        >
          {formatLabel(book.format)}
        </span>

        {/* Manage menu button (top-right) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onManage(book);
          }}
          aria-label={`Options for ${book.title}`}
          className="absolute top-1 right-1.5 z-30 p-1 rounded-full bg-black/55 text-amber-100/90 hover:bg-black/80 hover:text-amber-200 transition opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>

        {/* Favorite & Bookmark ribbons */}
        {(book.isFavorite || book.bookmarks.length > 0) && (
          <div className="absolute top-7 right-2 z-20 flex flex-col gap-1">
            {book.isFavorite && (
              <span className="p-0.5 rounded-full bg-black/60 text-rose-400 shadow">
                <Heart className="w-2.5 h-2.5 fill-rose-400" />
              </span>
            )}
            {book.bookmarks.length > 0 && (
              <span className="px-1 py-0.5 rounded bg-amber-600/90 text-[8px] font-bold text-amber-50 flex items-center gap-0.5 shadow">
                <Bookmark className="w-2 h-2 fill-amber-50" />
                {book.bookmarks.length}
              </span>
            )}
          </div>
        )}

        {/* Reading progress strip along very bottom of book */}
        {pct > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-[4px] bg-black/60 z-30">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all"
              style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

interface TitlePlaqueProps {
  book: BookRecord;
  onOpen: (book: BookRecord) => void;
}

/**
 * Crisp brass/library catalog title plate mounted below each book on the shelf edge
 * so every title (both PDFs and documents) is always readable at a glance.
 */
export const BookTitlePlaque: React.FC<TitlePlaqueProps> = ({ book, onOpen }) => {
  const pct = Math.round(book.progress?.percent ?? 0);
  return (
    <button
      type="button"
      onClick={() => onOpen(book)}
      className="w-full max-w-[146px] mx-auto text-center px-1.5 pt-1.5 pb-1 group focus:outline-none"
      title={book.title}
    >
      <p className="text-[11.5px] sm:text-xs font-medium text-amber-100/95 leading-snug line-clamp-2 group-hover:text-amber-300 transition-colors">
        {book.title}
      </p>
      <p className="text-[10px] text-amber-200/55 mt-0.5 truncate">
        {pct > 0 ? `${pct}% read` : formatLabel(book.format)}
        {book.pageCount
          ? ` · ${book.pageCount} ${book.format === 'epub' ? 'ch' : 'pg'}`
          : ''}
      </p>
    </button>
  );
};
