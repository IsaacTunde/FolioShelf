import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  FolderPlus,
  LayoutGrid,
  Library,
  List,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
  ArrowUpDown,
  Palette,
} from 'lucide-react';
import type {
  BookRecord,
  Shelf,
  SmartFilter,
  SortOption,
  ViewMode,
  WoodTheme,
} from './types/library';
import {
  deleteBook,
  deleteShelf,
  getAllBooks,
  getAllShelves,
  saveShelf,
  updateBook,
} from './lib/storage';
import {
  importFilesBatch,
  pickDirectoryFiles,
  type ImportProgress,
} from './lib/importer';
import { loadSampleLibrary } from './lib/samples';
import { isDocumentFormat } from './lib/formatUtils';
import {
  checkStoragePermission,
  isNativeAndroid,
  requestStoragePermission,
} from './lib/nativeAndroid';
import { hydrateNativeCovers, syncAndroidDeviceBooks } from './lib/deviceSync';
import { BookshelfGrid } from './components/bookshelf/BookshelfGrid';
import { BookEditModal } from './components/bookshelf/BookEditModal';
import { ImportModal } from './components/bookshelf/ImportModal';
import { ProfileModal } from './components/bookshelf/ProfileModal';
import { WelcomeBanner } from './components/bookshelf/WelcomeBanner';
import { FolioShelfLogo } from './components/FolioShelfLogo';
import { ReaderView } from './components/readers/ReaderView';
import {
  loadUserProfile,
  saveUserProfile,
  type UserProfile,
} from './lib/profile';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const WOOD_THEMES: Array<{ id: WoodTheme; label: string; swatch: string }> = [
  { id: 'walnut', label: 'Walnut', swatch: '#6d472e' },
  { id: 'oak', label: 'Warm Oak', swatch: '#a77b4d' },
  { id: 'mahogany', label: 'Mahogany', swatch: '#742c24' },
  { id: 'ebony', label: 'Ebony', swatch: '#35312e' },
];

export default function App() {
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [loading, setLoading] = useState(true);

  // Navigation & filter state
  const [activeTab, setActiveTab] = useState<SmartFilter | string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem('folioshelf_view_mode') as ViewMode | null;
    return saved || 'bookshelf';
  });
  const [woodTheme, setWoodTheme] = useState<WoodTheme>(() => {
    const saved = localStorage.getItem('folioshelf_wood_theme') as WoodTheme | null;
    return saved || 'walnut';
  });

  // Modals & active reader
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [editingBook, setEditingBook] = useState<BookRecord | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [targetShelfForImport, setTargetShelfForImport] = useState<string>('general');
  const [newShelfModalOpen, setNewShelfModalOpen] = useState(false);
  const [newShelfName, setNewShelfName] = useState('');
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile());
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Drag & drop + Import toast
  const [isDragging, setIsDragging] = useState(false);
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // PWA install prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  // Native Android automatic device scanning state
  const nativeAndroid = useMemo(() => isNativeAndroid(), []);
  const [storageGranted, setStorageGranted] = useState<boolean>(false);
  const [scanningDevice, setScanningDevice] = useState<boolean>(false);
  const coverHydrateSignal = useRef<{ cancelled: boolean }>({ cancelled: false });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3600);
  }, []);

  const runDeviceScan = useCallback(
    async (baseBooks?: BookRecord[], silent = false) => {
      if (!nativeAndroid) return;
      setScanningDevice(true);
      coverHydrateSignal.current.cancelled = true;
      const signal = { cancelled: false };
      coverHydrateSignal.current = signal;

      try {
        const currentBooks = baseBooks ?? (await getAllBooks());
        const result = await syncAndroidDeviceBooks(currentBooks);
        setBooks(result.books);

        if (!silent) {
          if (result.addedCount > 0) {
            showToast(
              `Found ${result.addedCount} new ${
                result.addedCount === 1 ? 'book' : 'books'
              } (${result.totalScanned} total on device)`,
            );
          } else {
            showToast(`Shelf synced · ${result.totalScanned} books on device`);
          }
        }

        // Hydrate real PDF/EPUB covers in the background
        hydrateNativeCovers(
          result.books,
          (hydrated) => {
            setBooks((prev) => prev.map((b) => (b.id === hydrated.id ? hydrated : b)));
          },
          signal,
        );
      } catch (err) {
        console.error('Device book scan failed:', err);
        if (!silent) showToast('Could not scan phone storage. Check file access permission.');
      } finally {
        setScanningDevice(false);
      }
    },
    [nativeAndroid, showToast],
  );

  // Load library from IndexedDB + auto-scan Android phone if permission granted
  useEffect(() => {
    async function init() {
      try {
        const [loadedBooks, loadedShelves] = await Promise.all([
          getAllBooks(),
          getAllShelves(),
        ]);
        setBooks(loadedBooks);
        setShelves(loadedShelves);

        if (nativeAndroid) {
          const granted = await checkStoragePermission();
          setStorageGranted(granted);
          if (granted) {
            runDeviceScan(loadedBooks, true);
          }
        }
      } finally {
        setLoading(false);
      }
    }
    init();

    return () => {
      coverHydrateSignal.current.cancelled = true;
    };
  }, [nativeAndroid, runDeviceScan]);

  // Re-check permission & auto-scan whenever user returns from Android Settings
  useEffect(() => {
    if (!nativeAndroid) return;

    const handleResume = async () => {
      if (document.visibilityState === 'hidden') return;
      const granted = await checkStoragePermission();
      setStorageGranted(granted);
      if (granted) {
        runDeviceScan(undefined, true);
      }
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
    };
  }, [nativeAndroid, runDeviceScan]);

  const handleGrantAndroidPermission = async () => {
    const res = await requestStoragePermission();
    if (res.granted) {
      setStorageGranted(true);
      await runDeviceScan(undefined, false);
    } else if (res.openedSettings) {
      showToast('Enable "Allow access to manage all files", then press Back');
    }
  };

  // Persist display preferences
  useEffect(() => {
    localStorage.setItem('folioshelf_view_mode', viewMode);
  }, [viewMode]);

  useEffect(() => {
    localStorage.setItem('folioshelf_wood_theme', woodTheme);
  }, [woodTheme]);

  // Listen for PWA installability
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
      showToast('FolioShelf installed to your device!');
    }
  };

  // Import handlers
  const handleImportFiles = useCallback(
    async (files: File[], shelfIdOverride?: string) => {
      if (files.length === 0) return;
      const shelfTarget = shelfIdOverride ?? targetShelfForImport;
      setImportProgress({ current: 0, total: files.length, fileName: files[0].name });
      try {
        const { imported, skipped } = await importFilesBatch(files, shelfTarget, (p) =>
          setImportProgress(p),
        );
        if (imported.length > 0) {
          setBooks((prev) => [...imported, ...prev]);
          showToast(
            `Shelved ${imported.length} ${imported.length === 1 ? 'book' : 'books'}${
              skipped > 0 ? ` (${skipped} unsupported skipped)` : ''
            }`,
          );
        } else {
          showToast('No supported PDF or document files were found.');
        }
      } finally {
        setImportProgress(null);
      }
    },
    [targetShelfForImport, showToast],
  );

  const handlePickFolderNative = async () => {
    try {
      const files = await pickDirectoryFiles();
      if (files && files.length > 0) {
        await handleImportFiles(files);
      } else if (files && files.length === 0) {
        showToast('No PDFs or supported documents found in that folder.');
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        console.error(err);
        showToast('Could not read the selected folder.');
      }
    }
  };

  const handleLoadSamples = async () => {
    setImportProgress({ current: 1, total: 4, fileName: 'Creating sample library...' });
    try {
      const sampleBooks = await loadSampleLibrary(targetShelfForImport);
      setBooks((prev) => [...sampleBooks, ...prev]);
      showToast('Added 4 sample books (PDF, EPUB, Markdown, TXT) to your shelf!');
    } finally {
      setImportProgress(null);
    }
  };

  // Book CRUD
  const handleUpdateBook = useCallback(async (updated: BookRecord) => {
    setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    await updateBook(updated);
  }, []);

  const handleOpenBook = useCallback(
    (book: BookRecord) => {
      const updated: BookRecord = {
        ...book,
        lastOpenedAt: Date.now(),
      };
      handleUpdateBook(updated);
      setActiveBookId(book.id);
    },
    [handleUpdateBook],
  );

  const handleDeleteBook = useCallback(
    async (id: string) => {
      await deleteBook(id);
      setBooks((prev) => prev.filter((b) => b.id !== id));
      showToast('Removed book from shelf');
    },
    [showToast],
  );

  // Shelf CRUD
  const handleCreateShelf = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newShelfName.trim();
    if (!trimmed) return;
    const shelf: Shelf = {
      id: `shelf-${Date.now()}`,
      name: trimmed,
      color: '#d8b46a',
      createdAt: Date.now(),
    };
    await saveShelf(shelf);
    setShelves((prev) => [...prev, shelf]);
    setActiveTab(shelf.id);
    setTargetShelfForImport(shelf.id);
    setNewShelfName('');
    setNewShelfModalOpen(false);
    showToast(`Created shelf "${shelf.name}"`);
  };

  const handleDeleteShelf = async (shelf: Shelf) => {
    await deleteShelf(shelf.id);
    setShelves((prev) => prev.filter((s) => s.id !== shelf.id));
    setBooks((prev) =>
      prev.map((b) => (b.shelfId === shelf.id ? { ...b, shelfId: 'general' } : b)),
    );
    if (activeTab === shelf.id) setActiveTab('all');
    showToast(`Deleted shelf "${shelf.name}" (books moved to Main Shelf)`);
  };

  // Filtered + Sorted Books
  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = books.filter((b) => {
      if (activeTab === 'reading') {
        if (!b.lastOpenedAt && (b.progress?.percent ?? 0) === 0) return false;
      } else if (activeTab === 'favorites') {
        if (!b.isFavorite) return false;
      } else if (activeTab === 'pdfs') {
        if (b.format !== 'pdf') return false;
      } else if (activeTab === 'documents') {
        if (!isDocumentFormat(b.format)) return false;
      } else if (activeTab !== 'all') {
        if (b.shelfId !== activeTab) return false;
      }

      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.fileName.toLowerCase().includes(q) ||
        b.format.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'title_asc':
          return a.title.localeCompare(b.title);
        case 'title_desc':
          return b.title.localeCompare(a.title);
        case 'added_desc':
          return b.addedAt - a.addedAt;
        case 'progress_desc':
          return (b.progress?.percent ?? 0) - (a.progress?.percent ?? 0);
        case 'format':
          return a.format.localeCompare(b.format) || a.title.localeCompare(b.title);
        case 'recent':
        default: {
          const aTime = a.lastOpenedAt ?? a.addedAt;
          const bTime = b.lastOpenedAt ?? b.addedAt;
          return bTime - aTime;
        }
      }
    });
  }, [books, activeTab, searchQuery, sortBy]);

  const activeBook = useMemo(
    () => books.find((b) => b.id === activeBookId) ?? null,
    [books, activeBookId],
  );

  const lastReadBook = useMemo(() => {
    const opened = books.filter((b) => b.lastOpenedAt !== null);
    if (opened.length === 0) return null;
    return opened.sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))[0];
  }, [books]);

  const handleSaveProfile = useCallback(
    (updated: UserProfile) => {
      setProfile(updated);
      saveUserProfile(updated);
      showToast(
        updated.name
          ? `Welcome, ${updated.name}! Profile saved offline.`
          : 'Profile updated offline.',
      );
    },
    [showToast],
  );

  const counts = useMemo(() => {
    const pdfCount = books.filter((b) => b.format === 'pdf').length;
    const docCount = books.filter((b) => isDocumentFormat(b.format)).length;
    const readingCount = books.filter(
      (b) => b.lastOpenedAt !== null || (b.progress?.percent ?? 0) > 0,
    ).length;
    const favCount = books.filter((b) => b.isFavorite).length;
    return { total: books.length, pdfCount, docCount, readingCount, favCount };
  }, [books]);

  const activeCustomShelf = shelves.find((s) => s.id === activeTab) ?? null;

  return (
    <div
      className={`min-h-dvh flex flex-col bookcase-backdrop text-amber-50 wood-${woodTheme}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const dropped = Array.from(e.dataTransfer.files ?? []);
        if (dropped.length > 0) handleImportFiles(dropped);
      }}
    >
      {/* Top Library Header */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#0e0b0a]/95 border-b border-amber-200/12 shadow-lg">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-2">
          {/* Brand */}
          <div className="flex items-center gap-2.5 min-w-0">
            <FolioShelfLogo className="w-10 h-10 shrink-0 drop-shadow-md" />
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-amber-50 leading-none">
                Folio<span className="text-amber-400">Shelf</span>
              </h1>
              <p className="text-[11px] text-amber-200/60 mt-1 truncate">
                {counts.total} {counts.total === 1 ? 'volume' : 'volumes'} · {counts.pdfCount} PDF
                {' · '}
                {counts.docCount} Docs
              </p>
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {nativeAndroid && storageGranted && (
              <button
                type="button"
                onClick={() => runDeviceScan(undefined, false)}
                disabled={scanningDevice}
                title="Scan phone for new PDFs and documents"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-semibold border border-amber-400/30 transition disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanningDevice ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">
                  {scanningDevice ? 'Scanning...' : 'Scan Phone'}
                </span>
              </button>
            )}

            {!nativeAndroid && installPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-emerald-700/80 hover:bg-emerald-600 text-emerald-50 text-xs font-semibold border border-emerald-400/25 shadow transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}

            {/* Wood finish selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setThemeMenuOpen((o) => !o)}
                title="Change bookshelf wood finish"
                className="p-2 rounded-xl bg-white/8 hover:bg-white/15 border border-amber-200/12 text-amber-200 transition"
              >
                <Palette className="w-4 h-4" />
              </button>
              {themeMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setThemeMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-40 z-50 rounded-xl bg-[#241710] border border-amber-200/15 shadow-2xl p-1.5 space-y-0.5">
                    <div className="px-2.5 py-1 text-[10px] uppercase tracking-wider text-amber-200/50">
                      Wood Finish
                    </div>
                    {WOOD_THEMES.map((wt) => (
                      <button
                        key={wt.id}
                        type="button"
                        onClick={() => {
                          setWoodTheme(wt.id);
                          setThemeMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition ${
                          woodTheme === wt.id
                            ? 'bg-amber-600/30 text-amber-100 font-semibold'
                            : 'text-amber-100/80 hover:bg-white/10'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/25"
                          style={{ backgroundColor: wt.swatch }}
                        />
                        {wt.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (activeCustomShelf) setTargetShelfForImport(activeCustomShelf.id);
                setImportModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs sm:text-sm font-semibold shadow-md transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add Books</span>
            </button>
          </div>
        </div>

        {/* Search + Sort + View Mode Controls */}
        <div className="max-w-6xl mx-auto px-3 sm:px-6 pb-2.5 flex flex-wrap items-center gap-2">
          {/* Search input */}
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-amber-200/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, authors, PDF or docs..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-black/35 border border-amber-200/12 text-xs sm:text-sm text-amber-50 placeholder:text-amber-200/40 focus:outline-none focus:border-amber-400/70"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-amber-200/50 hover:text-amber-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Sort dropdown */}
          <div className="relative flex items-center">
            <ArrowUpDown className="w-3.5 h-3.5 text-amber-300/70 absolute left-2.5 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort books"
              className="pl-7 pr-2.5 py-2 rounded-xl bg-black/35 border border-amber-200/12 text-xs text-amber-100 focus:outline-none focus:border-amber-400/70"
            >
              <option value="recent" className="bg-[#1e130d]">
                Recent
              </option>
              <option value="title_asc" className="bg-[#1e130d]">
                Title A–Z
              </option>
              <option value="title_desc" className="bg-[#1e130d]">
                Title Z–A
              </option>
              <option value="added_desc" className="bg-[#1e130d]">
                Newest Added
              </option>
              <option value="progress_desc" className="bg-[#1e130d]">
                Progress
              </option>
              <option value="format" className="bg-[#1e130d]">
                Format
              </option>
            </select>
          </div>

          {/* View Mode segmented toggle */}
          <div className="inline-flex items-center p-0.5 rounded-xl bg-black/40 border border-amber-200/12">
            <button
              type="button"
              onClick={() => setViewMode('bookshelf')}
              title="Bookshelf Covers View"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                viewMode === 'bookshelf'
                  ? 'bg-amber-600 text-white shadow'
                  : 'text-amber-200/65 hover:text-amber-100'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Shelf</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('spines')}
              title="Standing Library Spines View"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                viewMode === 'spines'
                  ? 'bg-amber-600 text-white shadow'
                  : 'text-amber-200/65 hover:text-amber-100'
              }`}
            >
              <Library className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Spines</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="Catalog List View"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                viewMode === 'list'
                  ? 'bg-amber-600 text-white shadow'
                  : 'text-amber-200/65 hover:text-amber-100'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden md:inline">List</span>
            </button>
          </div>
        </div>

        {/* Scrollable Shelf Tabs */}
        <div className="max-w-6xl mx-auto px-3 sm:px-6 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: `All Books (${counts.total})` },
            { id: 'reading', label: `Reading (${counts.readingCount})` },
            { id: 'favorites', label: `Favorites (${counts.favCount})` },
            { id: 'pdfs', label: `PDFs (${counts.pdfCount})` },
            { id: 'documents', label: `Documents (${counts.docCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition border ${
                activeTab === tab.id
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/45 shadow-sm'
                  : 'bg-white/5 text-amber-200/65 border-transparent hover:bg-white/10 hover:text-amber-100'
              }`}
            >
              {tab.label}
            </button>
          ))}

          {shelves.map((shelf) => (
            <button
              key={shelf.id}
              type="button"
              onClick={() => setActiveTab(shelf.id)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition border ${
                activeTab === shelf.id
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/45 shadow-sm'
                  : 'bg-white/5 text-amber-200/65 border-transparent hover:bg-white/10 hover:text-amber-100'
              }`}
            >
              {shelf.name}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setNewShelfModalOpen(true)}
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-amber-300/85 hover:text-amber-200 bg-amber-500/10 hover:bg-amber-500/20 border border-dashed border-amber-400/35 transition"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            New Shelf
          </button>
        </div>
      </header>

      {/* Main Bookshelf Area */}
      <main className="flex-1 pb-12">
        {/* Personalized Time-of-Day Welcome Banner (100% Offline) */}
        <WelcomeBanner
          profile={profile}
          lastReadBook={lastReadBook}
          onEditProfile={() => setProfileModalOpen(true)}
          onContinueReading={handleOpenBook}
        />

        {/* Android Storage Permission Banner (shown when permission not yet granted) */}
        {nativeAndroid && !storageGranted && (
          <div className="max-w-3xl mx-auto px-3 sm:px-6 pt-4">
            <div className="rounded-2xl bg-gradient-to-br from-[#352014] to-[#23150d] border border-amber-400/35 p-4 sm:p-5 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-300 shrink-0">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-amber-100">
                    Allow File Access to Auto-Load Your Phone&apos;s Books
                  </h2>
                  <p className="text-xs text-amber-200/75 mt-1 leading-relaxed">
                    Grant storage access once so FolioShelf can automatically scan your Downloads,
                    Documents, and Books folders for all PDFs and documents and place them on your
                    wooden shelf.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleGrantAndroidPermission}
                className="w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs sm:text-sm font-semibold shadow-lg transition"
              >
                <ShieldCheck className="w-4 h-4" />
                Allow &amp; Scan Phone
              </button>
            </div>
          </div>
        )}

        {/* Custom shelf header bar */}
        {activeCustomShelf && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-3 flex items-center justify-between">
            <div className="text-xs text-amber-200/75">
              Custom Shelf:{' '}
              <span className="font-semibold text-amber-100">{activeCustomShelf.name}</span>
            </div>
            <button
              type="button"
              onClick={() => handleDeleteShelf(activeCustomShelf)}
              className="inline-flex items-center gap-1 text-xs text-rose-300/80 hover:text-rose-200 px-2 py-1 rounded-lg hover:bg-rose-500/10 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Shelf
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-28 text-sm text-amber-200/60 animate-pulse">
            Opening your library...
          </div>
        ) : books.length === 0 ? (
          /* First-time Empty Library Shelf */
          <div className="max-w-xl mx-auto px-4 py-10 sm:py-16">
            <div
              className="rounded-2xl overflow-hidden border-[8px] shadow-2xl"
              style={{ borderColor: 'var(--case-side)' }}
            >
              <div className="shelf-bay px-6 py-12 text-center space-y-5">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shadow-inner">
                  <BookOpen className="w-8 h-8 text-amber-300" />
                </div>
                <div className="space-y-2">
                  <h2
                    className="text-3xl font-bold text-amber-100"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Your Personal Bookshelf Awaits
                  </h2>
                  <p className="text-sm text-amber-200/70 max-w-md mx-auto leading-relaxed">
                    Arrange every <strong>PDF</strong>, <strong>EPUB</strong>,{' '}
                    <strong>Word (.docx)</strong>, <strong>Markdown</strong>, and{' '}
                    <strong>Text</strong> book from your phone onto wooden shelves with crisp,
                    readable titles and built-in reading.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(true)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold shadow-lg transition"
                  >
                    <Upload className="w-4 h-4" />
                    Import PDFs &amp; Documents
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSamples}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-amber-100 text-sm font-medium border border-amber-200/15 transition"
                  >
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    Load 4 Sample Books
                  </button>
                </div>
              </div>
              <div className="wood-plank" />
              <div className="bg-black/45 px-5 py-2.5 text-center text-[11px] text-amber-200/50">
                Tip: Drag &amp; drop files anywhere or install FolioShelf to your phone Home Screen
              </div>
            </div>
          </div>
        ) : filteredBooks.length === 0 ? (
          /* Empty filter / search result */
          <div className="max-w-md mx-auto px-4 py-20 text-center space-y-3">
            <p className="text-sm text-amber-200/75">
              No books match this shelf or search filter.
            </p>
            <div className="flex items-center justify-center gap-2">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium"
                >
                  Clear Search
                </button>
              )}
              {activeTab !== 'all' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('all')}
                  className="px-3.5 py-2 rounded-lg bg-amber-600/80 hover:bg-amber-600 text-white text-xs font-semibold"
                >
                  Show All Books
                </button>
              )}
            </div>
          </div>
        ) : (
          <BookshelfGrid
            books={filteredBooks}
            shelves={shelves}
            viewMode={viewMode}
            onOpenBook={handleOpenBook}
            onManageBook={(b) => setEditingBook(b)}
          />
        )}
      </main>

      {/* Drag-and-Drop Overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="max-w-md w-full rounded-2xl border-2 border-dashed border-amber-400 bg-[#261810]/95 p-10 text-center space-y-3 shadow-2xl">
            <Upload className="w-10 h-10 text-amber-300 mx-auto animate-bounce" />
            <h2
              className="text-2xl font-bold text-amber-100"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Drop Books Onto Your Shelf
            </h2>
            <p className="text-xs text-amber-200/70">
              Supports PDF, EPUB, DOCX, Markdown, and TXT documents
            </p>
          </div>
        </div>
      )}

      {/* Scanning / Import Progress Pill (hidden when reader is open so it never covers Prev/Next buttons) */}
      {!activeBook && (importProgress || scanningDevice) && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 pointer-events-none bg-[#2a1b12] border border-amber-400/35 text-amber-50 px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-3 text-xs">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
          <span className="max-w-[260px] truncate">
            {importProgress
              ? `Shelving ${importProgress.current}/${importProgress.total}: ${importProgress.fileName}`
              : 'Scanning phone for PDFs & documents...'}
          </span>
        </div>
      )}

      {/* Toast Message (hidden when reader is open so it never covers Prev/Next buttons) */}
      {!activeBook && toast && !importProgress && !scanningDevice && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 pointer-events-none bg-[#2a1b12] border border-amber-300/30 text-amber-100 px-4 py-2.5 rounded-full shadow-2xl text-xs font-medium">
          {toast}
        </div>
      )}

      {/* Import Books Modal */}
      {importModalOpen && (
        <ImportModal
          shelves={shelves}
          targetShelfId={targetShelfForImport}
          onChangeTargetShelf={setTargetShelfForImport}
          onPickFiles={(files) => handleImportFiles(files)}
          onPickFolderNative={handlePickFolderNative}
          onLoadSamples={handleLoadSamples}
          onClose={() => setImportModalOpen(false)}
        />
      )}

      {/* Book Edit / Details Modal */}
      {editingBook && (
        <BookEditModal
          book={editingBook}
          shelves={shelves}
          onSave={handleUpdateBook}
          onDelete={handleDeleteBook}
          onClose={() => setEditingBook(null)}
        />
      )}

      {/* New Shelf Modal */}
      {newShelfModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setNewShelfModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-sm bg-[#23160f] border border-amber-200/15 rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 space-y-4 text-amber-50"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2
                className="text-xl font-bold text-amber-100"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Create Custom Shelf
              </h2>
              <button
                type="button"
                onClick={() => setNewShelfModalOpen(false)}
                className="p-1.5 rounded-lg text-amber-200/70 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateShelf} className="space-y-3">
              <input
                type="text"
                autoFocus
                placeholder="e.g. Study Notes, Fiction, Work PDFs..."
                value={newShelfName}
                onChange={(e) => setNewShelfName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-black/35 border border-amber-200/15 text-sm text-amber-50 placeholder:text-amber-200/40 focus:outline-none focus:border-amber-400"
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewShelfModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold shadow"
                >
                  Create Shelf
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Personalize Profile & Photo Modal */}
      {profileModalOpen && (
        <ProfileModal
          profile={profile}
          onSave={handleSaveProfile}
          onClose={() => setProfileModalOpen(false)}
        />
      )}

      {/* Fullscreen Built-In Reader */}
      {activeBook && (
        <ReaderView
          book={activeBook}
          onUpdateBook={handleUpdateBook}
          onClose={() => setActiveBookId(null)}
        />
      )}
    </div>
  );
}
