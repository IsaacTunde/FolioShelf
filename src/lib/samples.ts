import JSZip from 'jszip';
import { importSingleFile } from './importer';
import type { BookRecord } from '../types/library';

function buildMinimalSamplePdf(): Blob {
  // Generates a genuine, spec-compliant 3-page PDF document completely offline
  const pagesContent = [
    [
      'BT /F1 22 Tf 60 720 Td (The Architecture of Quiet Libraries) Tj ET',
      'BT /F1 12 Tf 60 688 Td (A FolioShelf Sample PDF Edition  |  Page 1 of 3) Tj ET',
      'BT /F1 13 Tf 60 630 Td (A great personal library is more than a folder of downloads.) Tj ET',
      'BT /F1 13 Tf 60 608 Td (When books stand together on a shelf with their titles visible,) Tj ET',
      'BT /F1 13 Tf 60 586 Td (memory and curiosity come alive at a single glance.) Tj ET',
      'BT /F1 13 Tf 60 546 Td (Use the toolbar above to zoom, switch between single-page and) Tj ET',
      'BT /F1 13 Tf 60 524 Td (continuous scrolling, invert colors for night reading, or drop) Tj ET',
      'BT /F1 13 Tf 60 502 Td (a bookmark on any page you want to revisit later.) Tj ET',
    ].join('\n'),
    [
      'BT /F1 18 Tf 60 720 Td (Chapter II: Organizing PDFs & Documents) Tj ET',
      'BT /F1 12 Tf 60 688 Td (Page 2 of 3) Tj ET',
      'BT /F1 13 Tf 60 635 Td (1. Import single files or an entire folder from your device.) Tj ET',
      'BT /F1 13 Tf 60 608 Td (2. Switch between Front-Cover Shelves, Standing Book Spines,) Tj ET',
      'BT /F1 13 Tf 60 586 Td (   and the compact Catalog List view anytime.) Tj ET',
      'BT /F1 13 Tf 60 558 Td (3. Create custom shelves like Study, Fiction, or Work Docs.) Tj ET',
      'BT /F1 13 Tf 60 530 Td (4. Every file is stored offline right inside your browser.) Tj ET',
    ].join('\n'),
    [
      'BT /F1 18 Tf 60 720 Td (Chapter III: Reading Progress & Bookmarks) Tj ET',
      'BT /F1 12 Tf 60 688 Td (Page 3 of 3) Tj ET',
      'BT /F1 13 Tf 60 635 Td (Your exact page number and completion percentage are saved) Tj ET',
      'BT /F1 13 Tf 60 613 Td (automatically whenever you turn a page or scroll.) Tj ET',
      'BT /F1 13 Tf 60 573 Td (Install FolioShelf to your phone Home Screen to launch it) Tj ET',
      'BT /F1 13 Tf 60 551 Td (full-screen like a native bookshelf app—even without Wi-Fi.) Tj ET',
    ].join('\n'),
  ];

  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Font
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj');
  objects.push('2 0 obj\n<< /Type /Pages /Kids [4 0 R 6 0 R 8 0 R] /Count 3 >>\nendobj');
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj');

  pagesContent.forEach((stream, idx) => {
    const pageObjNum = 4 + idx * 2;
    const contentObjNum = pageObjNum + 1;
    objects.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj`,
    );
    objects.push(
      `${contentObjNum} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj`,
    );
  });

  // Info dict (obj 10)
  objects.push(
    `10 0 obj\n<< /Title (The Architecture of Quiet Libraries) /Author (Elena Vance) >>\nendobj`,
  );

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj + '\n';
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 10 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

async function buildSampleEpub(): Promise<Blob> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  );

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:folioshelf-sample-epub</dc:identifier>
    <dc:title>Letters from the Coastal Observatory</dc:title>
    <dc:creator>Marcus Halstead</dc:creator>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch3" href="ch3.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
    <itemref idref="ch3"/>
  </spine>
</package>`,
  );

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
  <body>
    <nav epub:type="toc">
      <ol>
        <li><a href="ch1.xhtml">I. The Lantern on the Headland</a></li>
        <li><a href="ch2.xhtml">II. Star Charts &amp; Salt Air</a></li>
        <li><a href="ch3.xhtml">III. A Catalog of Tides</a></li>
      </ol>
    </nav>
  </body>
</html>`,
  );

  zip.file(
    'OEBPS/ch1.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <body>
    <h1>I. The Lantern on the Headland</h1>
    <p>Every autumn, when the Atlantic fog rolled past the basalt cliffs, we climbed the narrow iron staircase with notebooks tucked beneath our coats. Up in the dome, the brass telescopes smelled faintly of cedar oil and rain.</p>
    <p>My grandfather insisted that an observatory was really a library turned upward. Every constellation was an old volume waiting to be indexed, and every tide table was a footnote written by the moon.</p>
    <p>We spent those long evenings recording barometer pressures, sketching passing schooners, and trading dog-eared paperbacks that had traveled from harbor to harbor.</p>
  </body>
</html>`,
  );

  zip.file(
    'OEBPS/ch2.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <body>
    <h1>II. Star Charts &amp; Salt Air</h1>
    <p>By midnight the clouds parted like velvet curtains. Orion leaned over the breakwater, and the harbor bell rang softly in the swell below.</p>
    <p>Across the wooden reading desk lay three atlases, a brass divider, and a cup of chicory coffee gone cold. Good books, like good charts, never hurry the traveler; they wait patiently on the shelf until the weather clears.</p>
  </body>
</html>`,
  );

  zip.file(
    'OEBPS/ch3.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <body>
    <h1>III. A Catalog of Tides</h1>
    <p>Before dawn we closed the shutter and descended to the warm kitchen. Our pages were full of ink and sea-spray, ready to be bound and shelved beside the logs of forty prior winters.</p>
    <p>Try adjusting the font size, switching to Sepia or Night theme, or saving a bookmark in this EPUB reader—your place will be waiting right where you left off.</p>
  </body>
</html>`,
  );

  return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
}

export async function loadSampleLibrary(shelfId = 'general'): Promise<BookRecord[]> {
  const pdfBlob = buildMinimalSamplePdf();
  const epubBlob = await buildSampleEpub();

  const mdContent = `# Field Notes on Deep Reading

*A practical guide to keeping a thoughtful digital bookshelf on your phone.*

## Why a Visual Bookshelf Matters

File managers hide your reading life behind sterile lists of filenames like \`scan_042.pdf\` or \`notes_final_v2.docx\`. Placing both **PDFs** and **documents** onto a wooden shelf with clearly visible titles turns your phone into a calm personal study.

## Tips for Organizing Your Collection

1. **Create focused shelves** — Group books into *Reading Now*, *Study Notes*, *Reference*, or *Fiction*.
2. **Use Bookmarks generously** — Mark key pages in PDFs or passages in Markdown, TXT, and EPUB books so you can jump straight back.
3. **Try Spine View** — Toggle to **Library Spines** in the top bar to browse your books standing upright side-by-side just like a real wooden bookcase.

> "A room without books is like a body without a soul." — Marcus Tullius Cicero

## Supported Formats

- **PDF** — Multi-page rendering, zoom, night mode, automatic cover thumbnails
- **EPUB** — Full chapter navigation, Table of Contents, custom typography
- **DOCX** — Word documents rendered directly in the built-in reader
- **Markdown & TXT** — Clean editorial typography with Day, Sepia, and Night themes
`;

  const txtContent = `THE BOOKBINDER'S ALMANAC
By Clara Thornton

CHAPTER ONE

On the narrow lane behind the university square stood a workshop whose windows were always warm with amber light. Inside, shelves of seasoned walnut reached from floor to ceiling, holding folios, travel journals, legal treatises, and pocket essays side by side.

"Every document deserves a proper spine," the old binder liked to say as he lettered a title in pale gold leaf. "Whether it is a three-hundred-page volume or a slim notebook of morning thoughts, if you cannot read its title across the room, you will forget the wisdom inside."

CHAPTER TWO

Visitors often arrived carrying stacks of loose papers and tattered pamphlets. Within an afternoon, each stack was trimmed, stitched, titled clearly, and placed on its rightful shelf.

When they returned weeks later, they no longer hunted through drawers. They simply ran a finger along the shelf, read the titles at a glance, and opened the very page they needed.
`;

  const files = [
    new File([pdfBlob], 'The_Architecture_of_Quiet_Libraries.pdf', { type: 'application/pdf' }),
    new File([epubBlob], 'Letters_from_the_Coastal_Observatory.epub', {
      type: 'application/epub+zip',
    }),
    new File([mdContent], 'Field_Notes_on_Deep_Reading.md', { type: 'text/markdown' }),
    new File([txtContent], 'The_Bookbinders_Almanac.txt', { type: 'text/plain' }),
  ];

  const created: BookRecord[] = [];
  for (const file of files) {
    const rec = await importSingleFile(file, shelfId);
    created.push(rec);
  }
  return created;
}
