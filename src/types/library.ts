export type BookFormat = 'pdf' | 'epub' | 'docx' | 'md' | 'txt' | 'other';

export interface SpineStyle {
  bg: string;
  accent: string;
  text: string;
  pattern: 'classic' | 'bands' | 'frame' | 'minimal';
  heightFactor: number; // 0.88 - 1.0 for realistic shelf height variation
  thickness: number; // px width in spine view (38 - 64)
}

export interface BookProgress {
  percent: number; // 0 - 100
  page?: number;
  totalPages?: number;
  chapterIndex?: number;
  totalChapters?: number;
  scrollRatio?: number; // 0 - 1
  updatedAt: number;
}

export interface Bookmark {
  id: string;
  label: string;
  note?: string;
  page?: number;
  chapterIndex?: number;
  chapterTitle?: string;
  scrollRatio?: number;
  percent: number;
  createdAt: number;
}

export interface BookRecord {
  id: string;
  title: string;
  author: string;
  fileName: string;
  format: BookFormat;
  mimeType: string;
  size: number;
  addedAt: number;
  lastOpenedAt: number | null;
  shelfId: string; // 'general' or custom shelf id
  isFavorite: boolean;
  coverDataUrl?: string;
  spineStyle: SpineStyle;
  pageCount?: number;
  devicePath?: string; // Native Android file path (read directly from phone storage)
  sourceFolder?: string; // Parent folder name on phone (e.g., Downloads, Documents, Books)
  progress: BookProgress;
  bookmarks: Bookmark[];
}

export interface Shelf {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export type SortOption =
  | 'recent'
  | 'added_desc'
  | 'title_asc'
  | 'title_desc'
  | 'progress_desc'
  | 'format';

export type ViewMode = 'bookshelf' | 'spines' | 'list';

export type WoodTheme = 'walnut' | 'oak' | 'mahogany' | 'ebony';

export type ReaderTheme = 'paper' | 'sepia' | 'night';

export type SmartFilter = 'all' | 'reading' | 'favorites' | 'pdfs' | 'documents';
