import React from 'react';
import { Bookmark, Heart } from 'lucide-react';
import type { BookRecord } from '../../types/library';
import { formatLabel } from '../../lib/formatUtils';

interface BookSpineProps {
  book: BookRecord;
  onOpen: (book: BookRecord) => void;
  onManage: (book: BookRecord) => void;
}

export const BookSpine: React.FC<BookSpineProps> = ({ book, onOpen, onManage }) => {
  const { spineStyle, progress } = book;
  const pct = Math.round(progress?.percent ?? 0);
  const heightPx = Math.round(228 * spineStyle.heightFactor);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(book)}
      onContextMenu={(e) => {
        e.preventDefault();
        onManage(book);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(book);
        }
      }}
      title={`${book.title} (${formatLabel(book.format)}) — Click to read, right-click for options`}
      className="book-spine-3d cloth-texture shrink-0 rounded-t-[4px] rounded-b-[1px] flex flex-col items-center justify-between py-2.5 px-1 cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-amber-400"
      style={{
        backgroundColor: spineStyle.bg,
        color: spineStyle.text,
        width: `${spineStyle.thickness}px`,
        height: `${heightPx}px`,
      }}
    >
      {/* Top decorative gold rib */}
      <div className="w-full flex flex-col items-center gap-1">
        <div
          className="w-[74%] h-[2px] opacity-65 rounded-full"
          style={{ backgroundColor: spineStyle.accent }}
        />
        {book.isFavorite && <Heart className="w-2.5 h-2.5 text-rose-300 fill-rose-300" />}
        {!book.isFavorite && book.bookmarks.length > 0 && (
          <Bookmark className="w-2.5 h-2.5 text-amber-300 fill-amber-300" />
        )}
      </div>

      {/* Prominent vertical title along the book spine */}
      <div className="flex-1 flex items-center justify-center overflow-hidden my-1.5 px-0.5">
        <span
          className="spine-vertical-text font-semibold tracking-wide text-[12px] leading-none max-h-full overflow-hidden text-ellipsis whitespace-nowrap drop-shadow-sm"
          style={{
            fontFamily: 'var(--font-display)',
            color: spineStyle.text,
          }}
        >
          {book.title}
        </span>
      </div>

      {/* Bottom gold rib + format code + progress indicator */}
      <div className="w-full flex flex-col items-center gap-1">
        <div
          className="w-[74%] h-[2px] opacity-65 rounded-full"
          style={{ backgroundColor: spineStyle.accent }}
        />
        <span
          className="text-[8.5px] font-bold tracking-wider uppercase px-1 py-0.5 rounded bg-black/25"
          style={{ color: spineStyle.accent }}
        >
          {formatLabel(book.format)}
        </span>
        {pct > 0 && (
          <div className="w-[70%] h-[3px] rounded-full bg-black/45 overflow-hidden">
            <div
              className="h-full bg-amber-300"
              style={{ width: `${Math.min(100, pct)}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
