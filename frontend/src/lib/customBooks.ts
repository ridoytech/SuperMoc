export interface CustomBookRecord {
  slug: string;
  title: string;
  author: string;
  category: string;
  description: string;
  coverColor: string;
  accentBg: string;
  coverImageUrl?: string;
  sizeLabel: string;
  pdfData: ArrayBuffer;
  lastPage: number;
  totalPages: number;
  bookmarks: any[];
  marks: any[];
  penStrokes: any[];
  createdAt: string;
  updatedAt: string;
}

const DB_NAME = 'supermoc_custom_books_v1';
const DB_VERSION = 1;
const STORE_NAME = 'books';

const PALETTES = [
  { color: '#e25303', bg: 'linear-gradient(145deg, #b83d00 0%, #ff6b00 100%)' },
  { color: '#2563eb', bg: 'linear-gradient(145deg, #1e3a8a 0%, #3b82f6 100%)' },
  { color: '#059669', bg: 'linear-gradient(145deg, #065f46 0%, #10b981 100%)' },
  { color: '#7c3aed', bg: 'linear-gradient(145deg, #4c1d95 0%, #8b5cf6 100%)' },
  { color: '#d97706', bg: 'linear-gradient(145deg, #92400e 0%, #f59e0b 100%)' },
];

export function isCustomBookSlug(slug: string): boolean {
  return slug.startsWith('custom-');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'slug' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open local book storage.'));
  });
}

export async function listCustomBooks(): Promise<CustomBookRecord[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result || []) as CustomBookRecord[];
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getCustomBook(slug: string): Promise<CustomBookRecord | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(slug);
      req.onsuccess = () => resolve((req.result as CustomBookRecord) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function addCustomBook(params: {
  title: string;
  author?: string;
  category?: string;
  coverImageUrl?: string;
  file: File;
}): Promise<CustomBookRecord> {
  const pdfData = await params.file.arrayBuffer();
  const palette = PALETTES[Math.floor(Math.random() * PALETTES.length)];
  const safeBase = params.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28) || 'book';
  const now = new Date().toISOString();
  const record: CustomBookRecord = {
    slug: `custom-${safeBase}-${Date.now().toString(36)}`,
    title: params.title.trim(),
    author: (params.author || '').trim() || 'Custom Upload',
    category: (params.category || '').trim() || 'Custom PDF',
    description: 'Custom PDF book added directly to your local SuperMoc Books Library.',
    coverColor: palette.color,
    accentBg: palette.bg,
    coverImageUrl: params.coverImageUrl || undefined,
    sizeLabel: formatBytes(params.file.size),
    pdfData,
    lastPage: 1,
    totalPages: 0,
    bookmarks: [],
    marks: [],
    penStrokes: [],
    createdAt: now,
    updatedAt: now,
  };

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Could not save book locally.'));
  });
  return record;
}

export async function updateCustomBookState(
  slug: string,
  patch: {
    lastPage?: number;
    totalPages?: number;
    bookmarks?: any[];
    marks?: any[];
    penStrokes?: any[];
  },
): Promise<void> {
  const existing = await getCustomBook(slug);
  if (!existing) return;
  const updated: CustomBookRecord = {
    ...existing,
    lastPage: patch.lastPage ?? existing.lastPage,
    totalPages: patch.totalPages ?? existing.totalPages,
    bookmarks: patch.bookmarks ?? existing.bookmarks,
    marks: patch.marks ?? existing.marks,
    penStrokes: patch.penStrokes ?? existing.penStrokes,
    updatedAt: new Date().toISOString(),
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put(updated);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteCustomBook(slug: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).delete(slug);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
