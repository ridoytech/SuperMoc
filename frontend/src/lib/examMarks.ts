export type MarkKind = 'red' | 'blue' | 'yellow' | 'green' | 'orange' | 'underline';
export type MarkPane = 'passage' | 'questions';

export interface ExamMark {
  id: string;
  partIdx: number;
  pane: MarkPane;
  kind: MarkKind;
  start: number;
  end: number;
}

interface TextSegmentNode {
  node: Text;
  start: number;
  end: number;
}

const SKIP_SELECTOR =
  '[data-mark-skip="true"], .blank-wrap, .pane-hd, button, input, textarea, select, option, script, style';

function isNodeEligible(node: Node, root: HTMLElement): boolean {
  let cur: Node | null = node.parentNode;
  while (cur && cur !== root) {
    if (cur instanceof Element && cur.matches(SKIP_SELECTOR)) {
      return false;
    }
    cur = cur.parentNode;
  }
  return true;
}

export function collectEligibleTextNodes(root: HTMLElement): {
  segments: TextSegmentNode[];
  totalLength: number;
} {
  const segments: TextSegmentNode[] = [];
  let offset = 0;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
      return isNodeEligible(node, root) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });

  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    const len = textNode.nodeValue?.length || 0;
    if (len > 0) {
      segments.push({ node: textNode, start: offset, end: offset + len });
      offset += len;
    }
    current = walker.nextNode();
  }

  return { segments, totalLength: offset };
}

function resolveBoundaryOffset(
  container: Node,
  nodeOffset: number,
  segments: TextSegmentNode[],
  isEnd: boolean,
): number | null {
  if (container.nodeType === Node.TEXT_NODE) {
    const hit = segments.find((s) => s.node === container);
    if (hit) {
      return hit.start + Math.max(0, Math.min(nodeOffset, hit.end - hit.start));
    }
  }

  // Handle element-level boundaries (e.g. triple-click on a paragraph or heading)
  const testRange = document.createRange();
  testRange.setStart(container, nodeOffset);
  testRange.collapse(true);

  if (!isEnd) {
    for (const seg of segments) {
      const segRange = document.createRange();
      segRange.selectNodeContents(seg.node);
      if (segRange.compareBoundaryPoints(Range.END_TO_START, testRange) >= 0) {
        return seg.start;
      }
      if (segRange.compareBoundaryPoints(Range.START_TO_START, testRange) <= 0 &&
          segRange.compareBoundaryPoints(Range.END_TO_END, testRange) >= 0) {
        return seg.start;
      }
    }
    return segments[segments.length - 1]?.end ?? null;
  }

  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const seg = segments[i];
    const segRange = document.createRange();
    segRange.selectNodeContents(seg.node);
    if (segRange.compareBoundaryPoints(Range.START_TO_END, testRange) <= 0) {
      return seg.end;
    }
  }
  return segments[0]?.start ?? null;
}

export function extractMarkOffsetsFromRange(
  root: HTMLElement,
  range: Range,
): { start: number; end: number } | null {
  if (range.collapsed) return null;
  if (!root.contains(range.commonAncestorContainer)) return null;

  const { segments } = collectEligibleTextNodes(root);
  if (!segments.length) return null;

  const start = resolveBoundaryOffset(range.startContainer, range.startOffset, segments, false);
  const end = resolveBoundaryOffset(range.endContainer, range.endOffset, segments, true);
  if (start == null || end == null || end <= start) return null;

  return { start, end };
}

export function unwrapExamMarks(root: HTMLElement): void {
  const existing = root.querySelectorAll('mark[data-exam-mark="true"]');
  if (!existing.length) return;

  const parents = new Set<Node>();
  existing.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    parents.add(parent);
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
  });

  parents.forEach((p) => {
    if (p instanceof Element) p.normalize();
  });
}

interface PartitionSlice {
  start: number;
  end: number;
  ids: string[];
  kinds: MarkKind[];
}

export function applyExamMarks(root: HTMLElement, marks: ExamMark[]): void {
  unwrapExamMarks(root);
  if (!marks.length) return;

  const { segments, totalLength } = collectEligibleTextNodes(root);
  if (!segments.length || totalLength === 0) return;

  const clampedMarks = marks
    .map((m) => ({
      ...m,
      start: Math.max(0, Math.min(totalLength, m.start)),
      end: Math.max(0, Math.min(totalLength, m.end)),
    }))
    .filter((m) => m.end > m.start);

  if (!clampedMarks.length) return;

  const boundaries = new Set<number>();
  clampedMarks.forEach((m) => {
    boundaries.add(m.start);
    boundaries.add(m.end);
  });
  const sortedPoints = [...boundaries].sort((a, b) => a - b);

  const slices: PartitionSlice[] = [];
  for (let i = 0; i < sortedPoints.length - 1; i += 1) {
    const a = sortedPoints[i];
    const b = sortedPoints[i + 1];
    if (b <= a) continue;
    const covering = clampedMarks.filter((m) => m.start <= a && m.end >= b);
    if (!covering.length) continue;
    slices.push({
      start: a,
      end: b,
      ids: covering.map((m) => m.id),
      kinds: [...new Set(covering.map((m) => m.kind))],
    });
  }

  if (!slices.length) return;

  // Apply right-to-left inside each text node so earlier offsets stay invariant
  for (const seg of segments) {
    const localSlices = slices
      .filter((sl) => sl.end > seg.start && sl.start < seg.end)
      .map((sl) => ({
        localStart: Math.max(0, sl.start - seg.start),
        localEnd: Math.min(seg.end - seg.start, sl.end - seg.start),
        ids: sl.ids,
        kinds: sl.kinds,
      }))
      .sort((a, b) => b.localStart - a.localStart);

    if (!localSlices.length) continue;

    let workingNode = seg.node;
    for (const sl of localSlices) {
      if (sl.localEnd <= sl.localStart) continue;
      if (sl.localEnd < (workingNode.nodeValue?.length || 0)) {
        workingNode.splitText(sl.localEnd);
      }
      const targetNode = sl.localStart > 0 ? workingNode.splitText(sl.localStart) : workingNode;
      if (!targetNode.nodeValue) continue;

      const markEl = document.createElement('mark');
      markEl.dataset.examMark = 'true';
      markEl.dataset.markIds = sl.ids.join(',');
      markEl.className = ['exam-mark', ...sl.kinds.map((k) => `exam-mark-${k}`)].join(' ');
      targetNode.parentNode?.insertBefore(markEl, targetNode);
      markEl.appendChild(targetNode);
    }
  }
}
