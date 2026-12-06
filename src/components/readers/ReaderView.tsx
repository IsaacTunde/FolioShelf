import React, { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { BookRecord } from '../../types/library';
import { getBookFile } from '../../lib/storage';
import {
  isNativeAndroid,
  loadDeviceFileAsBlob,
  openDeviceBookExternally,
} from '../../lib/nativeAndroid';
import { PdfReader } from './PdfReader';
import { EpubReader } from './EpubReader';
import { DocumentReader } from './DocumentReader';

interface ReaderViewProps {
  book: BookRecord;
  onUpdateBook: (book: BookRecord) => void;
  onClose: () => void;
}

export const ReaderView: React.FC<ReaderViewProps> = ({ book, onUpdateBook, onClose }) => {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        // On Android APK, read scanned phone books directly from storage (no duplication!)
        if (book.devicePath && isNativeAndroid()) {
          const deviceBlob = await loadDeviceFileAsBlob(book.devicePath, book.mimeType);
          if (active) setBlob(deviceBlob);
          return;
        }

        const fileBlob = await getBookFile(book.id);
        if (!active) return;
        if (fileBlob) {
          setBlob(fileBlob);
        } else {
          setMissing(true);
        }
      } catch (err) {
        console.error('Failed to load book file:', err);
        if (active) setMissing(true);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [book.id, book.devicePath, book.mimeType]);

  if (missing) {
    return (
      <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#18100b] text-amber-50 p-6 text-center space-y-4">
        <p className="text-sm text-amber-200/80 max-w-sm">
          Could not read <strong>{book.title}</strong>. The file may have been moved, renamed, or
          removed from your device.
        </p>
        <div className="flex items-center gap-2">
          {book.devicePath && isNativeAndroid() && (
            <button
              type="button"
              onClick={() => openDeviceBookExternally(book.devicePath!, book.mimeType)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/10 text-amber-100 text-sm font-medium"
            >
              <ExternalLink className="w-4 h-4" />
              Open Externally
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Bookshelf
          </button>
        </div>
      </div>
    );
  }

  if (!blob) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#18100b] text-amber-200/75 text-sm animate-pulse">
        Opening {book.title}...
      </div>
    );
  }

  if (book.format === 'pdf') {
    return <PdfReader book={book} blob={blob} onUpdateBook={onUpdateBook} onClose={onClose} />;
  }

  if (book.format === 'epub') {
    return <EpubReader book={book} blob={blob} onUpdateBook={onUpdateBook} onClose={onClose} />;
  }

  return <DocumentReader book={book} blob={blob} onUpdateBook={onUpdateBook} onClose={onClose} />;
};
