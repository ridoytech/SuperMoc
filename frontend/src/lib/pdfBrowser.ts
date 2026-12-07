export async function loadPdfDocument(file: File) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
  const data = new Uint8Array(await file.arrayBuffer());
  return pdfjs.getDocument({ data }).promise;
}

export async function renderPdfPageDataUrl(doc: any, pageNum: number, width = 1000, quality = 0.78): Promise<string> {
  const page = await doc.getPage(pageNum);
  const v1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: width / v1.width });
  const canvas = document.createElement('canvas');
  canvas.width = vp.width;
  canvas.height = vp.height;
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return canvas.toDataURL('image/jpeg', quality);
}

export async function extractPdfPageLines(doc: any, pageNum: number): Promise<{ all: string[]; cols: string[] }> {
  const p = await doc.getPage(pageNum);
  const w = p.getViewport({ scale: 1 }).width;
  const t = await p.getTextContent();
  const cols: [any[], any[]] = [[], []];
  for (const item of t.items) {
    if (item.str && item.str.trim()) {
      cols[item.transform[4] < w / 2 ? 0 : 1].push(item);
    }
  }
  const join = (arr: any[]) => {
    arr.sort((x, y) => y.transform[5] - x.transform[5] || x.transform[4] - y.transform[4]);
    const out: string[] = [];
    let y: number | null = null;
    let line: any[] = [];
    const flush = () => {
      if (line.length) {
        out.push(
          line
            .sort((a, b) => a.transform[4] - b.transform[4])
            .map((i) => i.str)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim(),
        );
      }
    };
    for (const item of arr) {
      if (y !== null && Math.abs(item.transform[5] - y) > 4) {
        flush();
        line = [];
      }
      if (!line.length) y = item.transform[5];
      line.push(item);
    }
    flush();
    return out;
  };
  return {
    all: join([...cols[0], ...cols[1]]),
    cols: [...join(cols[0]), ...join(cols[1])],
  };
}

export function rangeStr(arr: number[]): string {
  const a = [...new Set(arr)].filter((n) => n > 0).sort((x, y) => x - y);
  const out: string[] = [];
  for (let i = 0; i < a.length; i++) {
    let j = i;
    while (a[j + 1] === a[j] + 1) j++;
    out.push(i === j ? String(a[i]) : `${a[i]}-${a[j]}`);
    i = j;
  }
  return out.join(',');
}

export function parsePageNums(s: string, maxPages: number): number[] {
  return String(s || '')
    .split(',')
    .flatMap((chunk) => {
      const m = chunk.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (!m) return [];
      const a = +m[1];
      const b = +(m[2] || a);
      const out: number[] = [];
      for (let i = a; i <= Math.min(b, a + 30, maxPages); i++) {
        if (i > 0) out.push(i);
      }
      return out;
    });
}

export async function localScanPdf(doc: any) {
  const out: Array<{ p: number; t: number; k: string; s: number }> = [];
  let t = 0;
  let area = 'O';
  let s = 0;
  let sectionMode = 'exam';
  let withText = 0;

  for (let p = 1; p <= doc.numPages; p++) {
    const x = (await extractPdfPageLines(doc, p)).all.join('\n');
    if (x.length > 100) withText++;
    const testMentions = [...x.matchAll(/\btest\s*([1-4])\b/gi)].map((m) => +m[1]);
    const uniqTests = new Set(testMentions);
    if (uniqTests.size > 2 && !/answer\s*keys?/i.test(x)) {
      area = 'O';
      continue;
    }

    const head = x.slice(0, 550);
    const tail = x.slice(-350);

    if (/listening\s+and\s+reading\s+answer\s*keys?/i.test(x) || /\banswer\s*keys?\b/i.test(head)) {
      sectionMode = 'keys';
    } else if (/\baudio\s*scripts?\b/i.test(head)) {
      sectionMode = 'scripts';
    } else if (/^\s*(?:sample\s+writing|model\s+answers?|speaking\s+sample)/im.test(head)) {
      sectionMode = 'other';
      area = 'O';
    }

    const tm = head.match(/\btest\s*([1-4])\b/i) || (uniqTests.size === 1 ? tail.match(/\btest\s*([1-4])\b/i) : null);
    if (tm) {
      const nt = +tm[1];
      if (nt !== t && sectionMode === 'exam') {
        s = 0;
        if (area === 'L' || area === 'R' || area === 'W') area = 'O';
      }
      t = nt;
    }

    if (sectionMode === 'keys') {
      const testsOnPage = uniqTests.size ? [...uniqTests] : t ? [t] : [];
      const hasL = /\blistening\b/i.test(x);
      const hasR = /\breading\b/i.test(x);
      for (const tn of testsOnPage) {
        if (hasL) out.push({ p, t: tn, k: 'KL', s: 0 });
        if (hasR) out.push({ p, t: tn, k: 'KR', s: 0 });
      }
      continue;
    }

    if (sectionMode === 'scripts') {
      const testsOnPage = uniqTests.size ? [...uniqTests] : t ? [t] : [];
      for (const tn of testsOnPage) out.push({ p, t: tn, k: 'S', s: 0 });
      continue;
    }

    if (sectionMode === 'exam') {
      if (/WRITING\s+TASK\s*([12])/i.test(x)) {
        const ws = +x.match(/WRITING\s+TASK\s*([12])/i)![1];
        if (t === 0) t = 1;
        area = 'W';
        s = ws;
      } else if (/READING\s+PASSAGE\s*([1-3])/i.test(x)) {
        const ps = +x.match(/READING\s+PASSAGE\s*([1-3])/i)![1];
        if (t === 0) t = 1;
        else if (ps === 1 && (area === 'O' || s >= 3) && !tm) t = Math.min(4, t + 1);
        area = 'R';
        s = ps;
      } else if (/^\s*SPEAKING\b/m.test(x)) {
        area = 'O';
        s = 0;
      } else {
        const pm = x.match(/\b(?:PART|SECTION)\s*([1-4])\b/i);
        const hasQ = /(?:questions?|q\.?)\s*\d|\b1\s*[-–—]\s*10\b/i.test(x);
        if (pm && hasQ && (area === 'L' || /\bLISTENING\b/i.test(x) || (+pm[1] === 1 && !/\bREADING\b/i.test(x)))) {
          const lp = +pm[1];
          if (t === 0) t = 1;
          else if (lp === 1 && (area !== 'L' || s >= 3) && !tm) t = Math.min(4, t + 1);
          area = 'L';
          s = lp;
        }
      }
      out.push({ p, t, k: area, s: area === 'L' || area === 'R' || area === 'W' ? s : 0 });
    }
  }
  return { pages: out, text: withText > doc.numPages * 0.4 };
}
