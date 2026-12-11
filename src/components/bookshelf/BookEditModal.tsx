import React, { useRef, useState } from 'react';
import {
  X,
  Heart,
  Trash2,
  Download,
  FolderInput,
  Save,
  ImagePlus,
  RotateCcw,
  Share2,
} from 'lucide-react';
import type { BookRecord, Shelf } from '../../types/library';
import { formatBytes, formatLabel } from '../../lib/formatUtils';
import { getBookFile } from '../../lib/storage';
import { resizeImageFileToDataUrl } from '../../lib/profile';
import { isNativeAndroid, openDeviceBookExternally, shareBook } from '../../lib/nativeAndroid';

interface BookEditModalProps {
  book: BookRecord;
  shelves: Shelf[];
  onSave: (updated: BookRecord) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}

export const BookEditModal: React.FC<BookEditModalProps> = ({
  book,
  shelves,
  onSave,
  onDelete,
  onClose,
}) => {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [shelfId, setShelfId] = useState(book.shelfId);
  const [isFavorite, setIsFavorite] = useState(book.isFavorite);
  const [coverDataUrl, setCoverDataUrl] = useState<string | undefined>(book.coverDataUrl);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);

  const coverInputRef = useRef<HTMLInputElement>(null);

  const handleShare = async () => {
    setSharing(true);
    try {
      await shareBook(book);
    } catch (err) {
      console.error('Failed to share book:', err);
    } finally {
      setSharing(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const resized = await resizeImageFileToDataUrl(file, 360, 540, 0.84);
      setCoverDataUrl(resized);
    } catch (err) {
      console.error('Failed to process cover image:', err);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        ...book,
        title: title.trim() || book.title,
        author: author.trim() || 'Unknown Author',
        shelfId,
        isFavorite,
        coverDataUrl,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async () => {
    if (book.devicePath && isNativeAndroid()) {
      await openDeviceBookExternally(book.devicePath, book.mimeType);
      return;
    }
    const blob = await getBookFile(book.id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = book.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#23160f] border border-amber-200/15 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden text-amber-50 max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-amber-200/10 shrink-0">
          <h2
            className="text-xl font-bold text-amber-100"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Book Details &amp; Cover
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-amber-200/70 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 overflow-y-auto">
          {/* Custom Cover Photo Upload */}
          <div className="flex items-center gap-4 p-3 rounded-xl bg-black/25 border border-amber-200/10">
            <div
              className="w-14 h-20 rounded-r-[4px] rounded-l-[2px] overflow-hidden shrink-0 shadow-md flex items-center justify-center border border-amber-200/15"
              style={{ backgroundColor: book.spineStyle.bg }}
            >
              {coverDataUrl ? (
                <img
                  src={coverDataUrl}
                  alt={title}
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
                  {title}
                </span>
              )}
            </div>

            <div className="flex-1 space-y-2">
              <div className="text-xs font-medium text-amber-100">Book Cover Image</div>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleCoverUpload}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600/25 hover:bg-amber-600/40 border border-amber-400/35 text-xs font-medium text-amber-100 transition"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-amber-300" />
                  Upload Cover
                </button>
                {coverDataUrl && (
                  <button
                    type="button"
                    onClick={() => setCoverDataUrl(undefined)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-amber-200/80 transition"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-amber-200/75 mb-1">
              Displayed Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-black/35 border border-amber-200/15 text-sm text-amber-50 focus:outline-none focus:border-amber-400"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-amber-200/75 mb-1">
              Author / Subtitle
            </label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-black/35 border border-amber-200/15 text-sm text-amber-50 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-amber-200/75 mb-1">
              <FolderInput className="w-3.5 h-3.5" />
              Shelf / Category
            </label>
            <select
              value={shelfId}
              onChange={(e) => setShelfId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#19100b] border border-amber-200/15 text-sm text-amber-50 focus:outline-none focus:border-amber-400"
            >
              <option value="general">Main Library Shelf</option>
              {shelves.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-black/25 border border-amber-200/10">
            <span className="text-xs text-amber-100/85">Mark as Favorite</span>
            <button
              type="button"
              onClick={() => setIsFavorite((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition ${
                isFavorite
                  ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                  : 'bg-white/5 text-amber-200/70 border border-white/10'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-rose-400 text-rose-400' : ''}`} />
              {isFavorite ? 'Favorited' : 'Add to Favorites'}
            </button>
          </div>

          {/* File Info summary */}
          <div className="grid grid-cols-2 gap-2 text-[11px] text-amber-200/65 bg-black/20 rounded-lg p-3 border border-amber-200/10">
            <div>
              <span className="block text-amber-200/45">Format</span>
              <span className="font-semibold text-amber-100">{formatLabel(book.format)}</span>
            </div>
            <div>
              <span className="block text-amber-200/45">File Size</span>
              <span className="font-semibold text-amber-100">{formatBytes(book.size)}</span>
            </div>
            <div>
              <span className="block text-amber-200/45">Progress</span>
              <span className="font-semibold text-amber-100">
                {Math.round(book.progress?.percent ?? 0)}%
              </span>
            </div>
            <div>
              <span className="block text-amber-200/45">Bookmarks</span>
              <span className="font-semibold text-amber-100">{book.bookmarks.length} saved</span>
            </div>
            <div className="col-span-2 truncate">
              <span className="block text-amber-200/45">Original File</span>
              <span className="text-amber-100/85">{book.fileName}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={sharing}
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700/80 hover:bg-emerald-600 text-xs font-semibold text-emerald-50 border border-emerald-400/25 transition disabled:opacity-50"
                title="Share to WhatsApp, Gmail, or other apps"
              >
                <Share2 className="w-3.5 h-3.5" />
                {sharing ? 'Sharing...' : 'Share'}
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-amber-100 transition"
                title="Open or save original file"
              >
                <Download className="w-3.5 h-3.5" />
                {book.devicePath && isNativeAndroid() ? 'Open App' : 'Save Copy'}
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-xs font-medium text-rose-200 border border-rose-500/20 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await onDelete(book.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition"
                >
                  Confirm Delete
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white shadow transition disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
