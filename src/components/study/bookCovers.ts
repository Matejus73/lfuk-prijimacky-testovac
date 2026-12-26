const coverModules = import.meta.glob<string>('../../assets/book-covers/*.webp', {
  eager: true,
  import: 'default',
});

const BOOK_COVER_URLS: Record<string, string> = {};

for (const [path, url] of Object.entries(coverModules)) {
  const filename = path.split('/').pop() ?? '';
  const id = filename.replace(/\.webp$/i, '');
  if (id) {
    BOOK_COVER_URLS[id] = url;
  }
}

export const getBookCoverUrl = (materialId: string): string | undefined =>
  BOOK_COVER_URLS[materialId];
