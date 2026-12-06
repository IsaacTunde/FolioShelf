import type { BookFormat, SpineStyle } from '../types/library';

export const SUPPORTED_EXTENSIONS = [
  'pdf',
  'epub',
  'docx',
  'md',
  'markdown',
  'txt',
  'rtf',
  'doc',
  'odt',
  'html',
  'htm',
];

export const ACCEPT_FILE_TYPES =
  '.pdf,.epub,.docx,.doc,.md,.markdown,.txt,.rtf,.odt,.html,.htm,application/pdf,application/epub+zip,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown';

const BOOK_PALETTES: Array<{ bg: string; accent: string; text: string }> = [
  { bg: '#6b1d28', accent: '#d8b46a', text: '#fbf3e4' }, // Classic Burgundy
  { bg: '#1e3a34', accent: '#d6b66f', text: '#f4efe4' }, // Library Forest
  { bg: '#1d2d4a', accent: '#c9a961', text: '#f3f1e9' }, // Royal Navy
  { bg: '#5a3822', accent: '#e0bc79', text: '#fbf2e3' }, // Saddle Leather
  { bg: '#3c2547', accent: '#d6b26f', text: '#f8f0f4' }, // Vintage Plum
  { bg: '#224554', accent: '#d7be82', text: '#f2f5f4' }, // Deep Teal
  { bg: '#7b4b1e', accent: '#f0d494', text: '#fdf6e7' }, // Ochre Cloth
  { bg: '#2c3539', accent: '#d1b06c', text: '#f3f1eb' }, // Charcoal Linen
  { bg: '#732929', accent: '#e3c483', text: '#fcf4e8' }, // Oxblood
  { bg: '#2f452d', accent: '#d7be7d', text: '#f5f2e8' }, // Moss Buckram
  { bg: '#47362b', accent: '#d9b56c', text: '#faf3e6' }, // Espresso Cloth
  { bg: '#273b59', accent: '#dec07c', text: '#f5f6f8' }, // Slate Indigo
];

const PATTERNS: SpineStyle['pattern'][] = ['classic', 'bands', 'frame', 'minimal'];

export function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function generateSpineStyle(seed: string, sizeBytes: number): SpineStyle {
  const hash = hashString(seed);
  const palette = BOOK_PALETTES[hash % BOOK_PALETTES.length];
  const pattern = PATTERNS[(hash >> 3) % PATTERNS.length];
  const heightFactor = 0.89 + ((hash % 12) / 100); // 0.89 to 1.00
  // Subtle thickness proportional to file size, clamped 42-64px
  const sizeBoost = Math.min(20, Math.floor(Math.log10(Math.max(sizeBytes, 1024)) * 3.2));
  const thickness = Math.min(64, Math.max(42, 42 + sizeBoost));

  return {
    ...palette,
    pattern,
    heightFactor,
    thickness,
  };
}

export function detectBookFormat(fileName: string, mimeType = ''): BookFormat {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf' || mimeType === 'application/pdf') return 'pdf';
  if (ext === 'epub' || mimeType === 'application/epub+zip') return 'epub';
  if (
    ext === 'docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (ext === 'md' || ext === 'markdown' || mimeType === 'text/markdown') return 'md';
  if (ext === 'txt' || ext === 'rtf' || ext === 'html' || ext === 'htm' || mimeType.startsWith('text/')) {
    return 'txt';
  }
  return 'other';
}

export function isSupportedBookFile(file: File): boolean {
  const name = file.name;
  if (!name || name.startsWith('.') || name.startsWith('~$')) return false;
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (SUPPORTED_EXTENSIONS.includes(ext)) return true;
  if (
    file.type === 'application/pdf' ||
    file.type === 'application/epub+zip' ||
    file.type.startsWith('text/')
  ) {
    return true;
  }
  return false;
}

export function cleanFileNameToTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  const spaced = withoutExt
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!spaced) return 'Untitled Book';
  // If all lowercase or all uppercase, title-case nicely
  if (spaced === spaced.toLowerCase() || spaced === spaced.toUpperCase()) {
    return spaced.replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return spaced;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatLabel(format: BookFormat): string {
  switch (format) {
    case 'pdf':
      return 'PDF';
    case 'epub':
      return 'EPUB';
    case 'docx':
      return 'DOCX';
    case 'md':
      return 'MD';
    case 'txt':
      return 'TXT';
    default:
      return 'DOC';
  }
}

export function formatBadgeColors(format: BookFormat): string {
  switch (format) {
    case 'pdf':
      return 'bg-rose-900/90 text-rose-100 border-rose-400/30';
    case 'epub':
      return 'bg-emerald-900/90 text-emerald-100 border-emerald-400/30';
    case 'docx':
      return 'bg-sky-900/90 text-sky-100 border-sky-400/30';
    case 'md':
      return 'bg-amber-900/90 text-amber-100 border-amber-400/30';
    case 'txt':
      return 'bg-stone-800/90 text-stone-200 border-stone-400/30';
    default:
      return 'bg-purple-900/90 text-purple-100 border-purple-400/30';
  }
}

export function isDocumentFormat(format: BookFormat): boolean {
  return format !== 'pdf';
}
