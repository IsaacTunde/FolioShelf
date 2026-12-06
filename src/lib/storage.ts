import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { BookRecord, Shelf } from '../types/library';

interface FolioShelfDB extends DBSchema {
  books: {
    key: string;
    value: BookRecord;
    indexes: {
      'by-title': string;
      'by-addedAt': number;
      'by-shelfId': string;
    };
  };
  files: {
    key: string;
    value: {
      id: string;
      blob: Blob;
    };
  };
  shelves: {
    key: string;
    value: Shelf;
  };
}

const DB_NAME = 'folioshelf-library-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<FolioShelfDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<FolioShelfDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('books')) {
          const bookStore = db.createObjectStore('books', { keyPath: 'id' });
          bookStore.createIndex('by-title', 'title');
          bookStore.createIndex('by-addedAt', 'addedAt');
          bookStore.createIndex('by-shelfId', 'shelfId');
        }
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('shelves')) {
          db.createObjectStore('shelves', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function getAllBooks(): Promise<BookRecord[]> {
  const db = await getDb();
  return db.getAll('books');
}

export async function getBook(id: string): Promise<BookRecord | undefined> {
  const db = await getDb();
  return db.get('books', id);
}

export async function saveBookWithFile(book: BookRecord, blob: Blob): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['books', 'files'], 'readwrite');
  await Promise.all([
    tx.objectStore('books').put(book),
    tx.objectStore('files').put({ id: book.id, blob }),
    tx.done,
  ]);
}

export async function updateBook(book: BookRecord): Promise<void> {
  const db = await getDb();
  await db.put('books', book);
}

export async function deleteBook(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['books', 'files'], 'readwrite');
  await Promise.all([
    tx.objectStore('books').delete(id),
    tx.objectStore('files').delete(id),
    tx.done,
  ]);
}

export async function getBookFile(id: string): Promise<Blob | undefined> {
  const db = await getDb();
  const entry = await db.get('files', id);
  return entry?.blob;
}

export async function getAllShelves(): Promise<Shelf[]> {
  const db = await getDb();
  const shelves = await db.getAll('shelves');
  return shelves.sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveShelf(shelf: Shelf): Promise<void> {
  const db = await getDb();
  await db.put('shelves', shelf);
}

export async function deleteShelf(id: string): Promise<void> {
  const db = await getDb();
  const books = await db.getAllFromIndex('books', 'by-shelfId', id);
  const tx = db.transaction(['books', 'shelves'], 'readwrite');
  for (const book of books) {
    await tx.objectStore('books').put({ ...book, shelfId: 'general' });
  }
  await tx.objectStore('shelves').delete(id);
  await tx.done;
}

export async function getStorageSummary(): Promise<{ usedBytes: number; quotaBytes: number | null }> {
  if (navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? null,
      };
    } catch {
      // Fallback below
    }
  }
  const books = await getAllBooks();
  return {
    usedBytes: books.reduce((sum, b) => sum + b.size, 0),
    quotaBytes: null,
  };
}
