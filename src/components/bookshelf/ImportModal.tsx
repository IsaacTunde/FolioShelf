import React, { useRef } from 'react';
import { X, FilePlus2, FolderOpen, Sparkles, BookMarked } from 'lucide-react';
import { ACCEPT_FILE_TYPES } from '../../lib/formatUtils';
import type { Shelf } from '../../types/library';

interface ImportModalProps {
  shelves: Shelf[];
  targetShelfId: string;
  onChangeTargetShelf: (shelfId: string) => void;
  onPickFiles: (files: File[]) => void;
  onPickFolderNative: () => void;
  onLoadSamples: () => void;
  onClose: () => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  shelves,
  targetShelfId,
  onChangeTargetShelf,
  onPickFiles,
  onPickFolderNative,
  onLoadSamples,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const supportsDirectoryPicker =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker ===
      'function';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#23160f] border border-amber-200/15 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden text-amber-50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-amber-200/10">
          <div>
            <h2
              className="text-xl font-bold text-amber-100"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Add Books to Shelf
            </h2>
            <p className="text-xs text-amber-200/60 mt-0.5">
              PDF, EPUB, Word (.docx), Markdown (.md), &amp; Text (.txt)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-amber-200/70 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          {/* Shelf destination */}
          <div>
            <label className="block text-xs font-medium text-amber-200/75 mb-1.5">
              Place imported books onto shelf
            </label>
            <select
              value={targetShelfId}
              onChange={(e) => onChangeTargetShelf(e.target.value)}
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

          {/* Hidden inputs */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPT_FILE_TYPES}
            className="hidden"
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              if (list.length > 0) {
                onPickFiles(list);
                onClose();
              }
              e.target.value = '';
            }}
          />

          <input
            ref={folderInputRef}
            type="file"
            multiple
            webkitdirectory=""
            className="hidden"
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              if (list.length > 0) {
                onPickFiles(list);
                onClose();
              }
              e.target.value = '';
            }}
          />

          {/* Primary Action: Select Books / Documents */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex items-center gap-3.5 p-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-left transition shadow-lg"
          >
            <div className="p-2.5 rounded-lg bg-black/20">
              <FilePlus2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold">Select PDFs &amp; Documents</div>
              <div className="text-xs text-amber-100/85">
                Pick one or multiple files from your phone storage
              </div>
            </div>
          </button>

          {/* Secondary Action: Import Whole Folder */}
          <button
            type="button"
            onClick={() => {
              if (supportsDirectoryPicker) {
                onClose();
                onPickFolderNative();
              } else {
                folderInputRef.current?.click();
              }
            }}
            className="w-full flex items-center gap-3.5 p-3.5 rounded-xl bg-[#2f1e14] hover:bg-[#3a2519] border border-amber-200/15 text-amber-50 text-left transition"
          >
            <div className="p-2.5 rounded-lg bg-amber-500/15 text-amber-300">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold">Import an Entire Folder</div>
              <div className="text-xs text-amber-200/65">
                Auto-scan a Books or Downloads folder for all PDFs &amp; docs
              </div>
            </div>
          </button>

          {/* Sample Books option */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onLoadSamples();
            }}
            className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-black/25 hover:bg-black/40 border border-amber-200/10 text-amber-100 text-left transition"
          >
            <div className="p-2 rounded-lg bg-amber-400/10 text-amber-300">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold">Add 4 Sample Books (PDF, EPUB, MD, TXT)</div>
              <div className="text-[11px] text-amber-200/55">
                Try the wooden shelf and all built-in readers right away
              </div>
            </div>
          </button>

          <p className="text-[11px] text-amber-200/50 flex items-center gap-1.5 pt-1">
            <BookMarked className="w-3.5 h-3.5 shrink-0 text-amber-400/70" />
            Books are saved privately offline inside your device browser storage.
          </p>
        </div>
      </div>
    </div>
  );
};
