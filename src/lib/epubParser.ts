import JSZip from 'jszip';
import DOMPurify from 'dompurify';

export interface EpubMetadata {
  title?: string;
  author?: string;
  coverDataUrl?: string;
  chapterCount?: number;
}

export interface EpubChapter {
  index: number;
  href: string;
  title: string;
  html: string;
}

export interface EpubTocItem {
  label: string;
  chapterIndex: number;
  href: string;
}

export interface ParsedEpub {
  title: string;
  author: string;
  chapters: EpubChapter[];
  toc: EpubTocItem[];
  cleanup: () => void;
}

function resolvePath(baseDir: string, relativePath: string): string {
  const cleanRel = relativePath.split('#')[0];
  if (!baseDir) return decodeURIComponent(cleanRel.replace(/^\/+/, ''));
  const parts = [...baseDir.split('/').filter(Boolean), ...cleanRel.split('/')];
  const resolved: string[] = [];
  for (const part of parts) {
    if (part === '.' || part === '') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return decodeURIComponent(resolved.join('/'));
}

function getDirName(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(0, idx) : '';
}

function getZipFileCaseInsensitive(zip: JSZip, path: string): JSZip.JSZipObject | null {
  const exact = zip.file(path);
  if (exact) return exact;
  const lower = path.toLowerCase();
  const matchKey = Object.keys(zip.files).find((k) => k.toLowerCase() === lower);
  return matchKey ? zip.files[matchKey] : null;
}

async function blobToResizedDataUrl(blob: Blob, maxWidth = 340): Promise<string | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxWidth / (img.width || maxWidth));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } catch {
        URL.revokeObjectURL(url);
        resolve(undefined);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
}

async function loadOpfContext(blob: Blob) {
  const zip = await JSZip.loadAsync(blob);
  const parser = new DOMParser();

  let opfPath = '';
  const containerFile = getZipFileCaseInsensitive(zip, 'META-INF/container.xml');
  if (containerFile) {
    const containerXml = await containerFile.async('text');
    const containerDoc = parser.parseFromString(containerXml, 'application/xml');
    const rootfile = containerDoc.querySelector('rootfile');
    opfPath = rootfile?.getAttribute('full-path') ?? '';
  }

  if (!opfPath) {
    const foundOpf = Object.keys(zip.files).find((k) => k.toLowerCase().endsWith('.opf'));
    if (!foundOpf) throw new Error('Invalid EPUB: missing OPF manifest.');
    opfPath = foundOpf;
  }

  const opfFile = getZipFileCaseInsensitive(zip, opfPath);
  if (!opfFile) throw new Error('Invalid EPUB: OPF file not found.');
  const opfXml = await opfFile.async('text');
  const opfDoc = parser.parseFromString(opfXml, 'application/xml');
  const opfDir = getDirName(opfPath);

  const manifestMap = new Map<string, { id: string; href: string; mediaType: string; properties: string }>();
  opfDoc.querySelectorAll('manifest > item').forEach((item) => {
    const id = item.getAttribute('id') ?? '';
    const href = item.getAttribute('href') ?? '';
    const mediaType = item.getAttribute('media-type') ?? '';
    const properties = item.getAttribute('properties') ?? '';
    if (id && href) {
      manifestMap.set(id, { id, href, mediaType, properties });
    }
  });

  const spineIds: string[] = [];
  opfDoc.querySelectorAll('spine > itemref').forEach((ref) => {
    const idref = ref.getAttribute('idref');
    if (idref && manifestMap.has(idref)) {
      spineIds.push(idref);
    }
  });

  const titleEl = opfDoc.getElementsByTagNameNS('*', 'title')[0] || opfDoc.querySelector('title');
  const creatorEl = opfDoc.getElementsByTagNameNS('*', 'creator')[0] || opfDoc.querySelector('creator');

  return {
    zip,
    parser,
    opfDoc,
    opfDir,
    manifestMap,
    spineIds,
    title: titleEl?.textContent?.trim() || undefined,
    author: creatorEl?.textContent?.trim() || undefined,
  };
}

export async function extractEpubMetadata(blob: Blob): Promise<EpubMetadata> {
  try {
    const { zip, opfDoc, opfDir, manifestMap, spineIds, title, author } = await loadOpfContext(blob);

    // Find cover image via EPUB 3 properties="cover-image" or EPUB 2 <meta name="cover" content="id" />
    let coverHref: string | undefined;
    for (const item of manifestMap.values()) {
      if (item.properties.split(/\s+/).includes('cover-image')) {
        coverHref = item.href;
        break;
      }
    }

    if (!coverHref) {
      const coverMeta = opfDoc.querySelector('meta[name="cover"]');
      const coverId = coverMeta?.getAttribute('content');
      if (coverId && manifestMap.has(coverId)) {
        coverHref = manifestMap.get(coverId)?.href;
      }
    }

    if (!coverHref) {
      for (const item of manifestMap.values()) {
        if (
          item.mediaType.startsWith('image/') &&
          (item.id.toLowerCase().includes('cover') || item.href.toLowerCase().includes('cover'))
        ) {
          coverHref = item.href;
          break;
        }
      }
    }

    let coverDataUrl: string | undefined;
    if (coverHref) {
      const fullCoverPath = resolvePath(opfDir, coverHref);
      const coverFile = getZipFileCaseInsensitive(zip, fullCoverPath);
      if (coverFile) {
        const imgBlob = await coverFile.async('blob');
        coverDataUrl = await blobToResizedDataUrl(imgBlob);
      }
    }

    return {
      title,
      author,
      coverDataUrl,
      chapterCount: spineIds.length || undefined,
    };
  } catch {
    return {};
  }
}

export async function parseEpubForReader(blob: Blob, fallbackTitle: string): Promise<ParsedEpub> {
  const { zip, parser, opfDoc, opfDir, manifestMap, spineIds, title, author } = await loadOpfContext(blob);
  const createdUrls: string[] = [];

  const getAssetUrl = async (fullPath: string, fallbackMime = 'application/octet-stream'): Promise<string | null> => {
    const file = getZipFileCaseInsensitive(zip, fullPath);
    if (!file) return null;
    const raw = await file.async('arraybuffer');
    const ext = fullPath.split('.').pop()?.toLowerCase() ?? '';
    const mime =
      ext === 'png'
        ? 'image/png'
        : ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : ext === 'gif'
            ? 'image/gif'
            : ext === 'webp'
              ? 'image/webp'
              : ext === 'svg'
                ? 'image/svg+xml'
                : fallbackMime;
    const url = URL.createObjectURL(new Blob([raw], { type: mime }));
    createdUrls.push(url);
    return url;
  };

  // Build href -> spine index map
  const pathToSpineIndex = new Map<string, number>();
  const spineItems = spineIds
    .map((id) => manifestMap.get(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  spineItems.forEach((item, idx) => {
    const fullPath = resolvePath(opfDir, item.href).toLowerCase();
    pathToSpineIndex.set(fullPath, idx);
  });

  // Parse TOC (EPUB 3 nav or EPUB 2 NCX)
  const toc: EpubTocItem[] = [];
  const navItem = Array.from(manifestMap.values()).find((i) =>
    i.properties.split(/\s+/).includes('nav'),
  );
  if (navItem) {
    const navPath = resolvePath(opfDir, navItem.href);
    const navDir = getDirName(navPath);
    const navFile = getZipFileCaseInsensitive(zip, navPath);
    if (navFile) {
      const navHtml = await navFile.async('text');
      const navDoc = parser.parseFromString(navHtml, 'text/html');
      const tocNav =
        navDoc.querySelector('nav[epub\\:type="toc"], nav[role="doc-toc"], nav') ?? navDoc.body;
      tocNav?.querySelectorAll('a[href]').forEach((a) => {
        const href = a.getAttribute('href') ?? '';
        const label = a.textContent?.replace(/\s+/g, ' ').trim() ?? '';
        const target = resolvePath(navDir, href).toLowerCase();
        const chIdx = pathToSpineIndex.get(target);
        if (label && chIdx !== undefined) {
          toc.push({ label, chapterIndex: chIdx, href });
        }
      });
    }
  }

  if (toc.length === 0) {
    const spineEl = opfDoc.querySelector('spine');
    const ncxId = spineEl?.getAttribute('toc');
    const ncxItem =
      (ncxId && manifestMap.get(ncxId)) ||
      Array.from(manifestMap.values()).find((i) => i.mediaType === 'application/x-dtbncx+xml');
    if (ncxItem) {
      const ncxPath = resolvePath(opfDir, ncxItem.href);
      const ncxDir = getDirName(ncxPath);
      const ncxFile = getZipFileCaseInsensitive(zip, ncxPath);
      if (ncxFile) {
        const ncxXml = await ncxFile.async('text');
        const ncxDoc = parser.parseFromString(ncxXml, 'application/xml');
        ncxDoc.querySelectorAll('navPoint').forEach((np) => {
          const label = np.querySelector('navLabel > text')?.textContent?.trim() ?? '';
          const src = np.querySelector('content')?.getAttribute('src') ?? '';
          const target = resolvePath(ncxDir, src).toLowerCase();
          const chIdx = pathToSpineIndex.get(target);
          if (label && chIdx !== undefined) {
            toc.push({ label, chapterIndex: chIdx, href: src });
          }
        });
      }
    }
  }

  const tocTitleByChapter = new Map<number, string>();
  toc.forEach((item) => {
    if (!tocTitleByChapter.has(item.chapterIndex)) {
      tocTitleByChapter.set(item.chapterIndex, item.label);
    }
  });

  // Extract chapters
  const chapters: EpubChapter[] = [];
  for (let i = 0; i < spineItems.length; i++) {
    const item = spineItems[i];
    const chapterPath = resolvePath(opfDir, item.href);
    const chapterDir = getDirName(chapterPath);
    const chFile = getZipFileCaseInsensitive(zip, chapterPath);
    if (!chFile) continue;

    const rawText = await chFile.async('text');
    const doc = parser.parseFromString(rawText, 'text/html');

    // Rewrite images to blob URLs
    const imgs = Array.from(doc.querySelectorAll('img'));
    for (const img of imgs) {
      const src = img.getAttribute('src');
      if (src && !src.startsWith('http') && !src.startsWith('data:')) {
        const assetPath = resolvePath(chapterDir, src);
        const blobUrl = await getAssetUrl(assetPath);
        if (blobUrl) {
          img.setAttribute('src', blobUrl);
        }
      }
    }

    // Also handle SVG <image xlink:href="...">
    const svgImages = Array.from(doc.querySelectorAll('image'));
    for (const svgImg of svgImages) {
      const href = svgImg.getAttribute('xlink:href') || svgImg.getAttribute('href');
      if (href && !href.startsWith('http') && !href.startsWith('data:')) {
        const assetPath = resolvePath(chapterDir, href);
        const blobUrl = await getAssetUrl(assetPath);
        if (blobUrl) {
          svgImg.setAttribute('href', blobUrl);
          svgImg.setAttribute('xlink:href', blobUrl);
        }
      }
    }

    const heading =
      doc.querySelector('h1, h2, h3, title')?.textContent?.replace(/\s+/g, ' ').trim() || '';
    const chapterTitle = tocTitleByChapter.get(i) || heading || `Chapter ${i + 1}`;
    const bodyHtml = doc.body?.innerHTML || rawText;
    const cleanHtml = DOMPurify.sanitize(bodyHtml, {
      ADD_TAGS: ['svg', 'image'],
      ADD_ATTR: ['href', 'xlink:href', 'viewBox', 'preserveAspectRatio'],
    });

    chapters.push({
      index: chapters.length,
      href: item.href,
      title: chapterTitle,
      html: cleanHtml,
    });
  }

  // Fallback TOC if none found
  const finalToc: EpubTocItem[] =
    toc.length > 0
      ? toc
      : chapters.map((ch) => ({
          label: ch.title,
          chapterIndex: ch.index,
          href: ch.href,
        }));

  return {
    title: title || fallbackTitle,
    author: author || 'Unknown Author',
    chapters,
    toc: finalToc,
    cleanup: () => {
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    },
  };
}
