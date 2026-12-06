import React, { useState } from 'react';
import { X, Bookmark as BookmarkIcon, Plus, Trash2 } from 'lucide-react';
import type { Bookmark } from '../../types/library';

interface BookmarksDrawerProps {
  isOpen: boolean;
  bookmarks: Bookmark[];
  currentLocationLabel: string;
  onAdd: (note: string) => void;
  onJump: (bm: Bookmark) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export const BookmarksDrawer: React.FC<BookmarksDrawerProps> = ({
  isOpen,
  bookmarks,
  currentLocationLabel,
  onAdd,
  onJump,
  onDelete,
  onClose,
}) => {
  const [note, setNote] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAdd(note.trim());
    setNote('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm h-full bg-[#1f1510] text-amber-50 border-l border-amber-200/15 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-amber-200/10">
          <div className="flex items-center gap-2">
            <BookmarkIcon className="w-4 h-4 text-amber-400" />
            <h3 className="font-semibold text-sm text-amber-100">
              Bookmarks ({bookmarks.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-amber-200/70 hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Add Bookmark form */}
        <form onSubmit={handleSubmit} className="p-4 border-b border-amber-200/10 space-y-2.5 bg-black/20">
          <div className="text-[11px] text-amber-200/70">
            Save current place: <span className="font-semibold text-amber-200">{currentLocationLabel}</span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Optional note (e.g. Key quote)..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg bg-black/40 border border-amber-200/15 text-xs text-amber-50 placeholder:text-amber-200/40 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold shrink-0 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Save
            </button>
          </div>
        </form>

        {/* Saved Bookmarks list */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {bookmarks.length === 0 ? (
            <div className="text-center py-12 px-4 text-xs text-amber-200/50">
              <BookmarkIcon className="w-7 h-7 mx-auto mb-2 opacity-40" />
              No bookmarks yet. Tap <strong>Save</strong> above to mark this page or passage.
            </div>
          ) : (
            bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="group flex items-start gap-2.5 p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-amber-200/10 transition"
              >
                <button
                  type="button"
                  onClick={() => {
                    onJump(bm);
                    onClose();
                  }}
                  className="flex-1 text-left min-w-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-amber-200 truncate">
                      {bm.label}
                    </span>
                    <span className="text-[10px] text-amber-200/50 tabular-nums shrink-0">
                      {Math.round(bm.percent)}%
                    </span>
                  </div>
                  {bm.note && (
                    <p className="text-xs text-amber-50/85 mt-1 leading-snug break-words">
                      {bm.note}
                    </p>
                  )}
                  <p className="text-[10px] text-amber-200/45 mt-1">
                    {new Date(bm.createdAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(bm.id)}
                  aria-label="Delete bookmark"
                  className="p-1.5 rounded-lg text-amber-200/45 hover:text-rose-300 hover:bg-rose-500/15 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
