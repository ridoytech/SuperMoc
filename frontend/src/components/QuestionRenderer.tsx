'use client';

import React from 'react';
import { Flag, Image as ImageIcon, X, ZoomIn } from 'lucide-react';
import InlineText from './InlineText';
import { normalizeBlankPlaceholders, shouldMergeSub } from '@/lib/blankUtils';
import { assetUrl } from '@/lib/api';

interface QuestionRendererProps {
  module: 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING';
  partIdx: number;
  partData: any;
  assets: Array<{ partNumber: number; kind: string; fileUrl: string; caption?: string }>;
  answers: Record<string, string>;
  flagged: Set<number>;
  onAnswer: (n: number, value: string) => void;
  onToggleFlag: (n: number) => void;
  hideInlineAssets?: boolean;
}

export function getPartQuestionRange(module: string, partIdx: number, partData?: any): [number, number] {
  const groups: any[] = Array.isArray(partData?.groups) ? partData.groups : [];
  let minStart = 999;
  let maxEnd = 0;
  for (const grp of groups) {
    const rm = String(grp?.range || '').match(/(\d{1,2})\s*[-–]\s*(\d{1,2})/);
    if (rm) {
      minStart = Math.min(minStart, +rm[1]);
      maxEnd = Math.max(maxEnd, +rm[2]);
    }
    if (Array.isArray(grp?.nums)) {
      grp.nums.forEach((n: any) => {
        if (+n > 0) {
          minStart = Math.min(minStart, +n);
          maxEnd = Math.max(maxEnd, +n);
        }
      });
    }
    if (Array.isArray(grp?.questions)) {
      grp.questions.forEach((q: any) => {
        if (+q?.n > 0) {
          minStart = Math.min(minStart, +q.n);
          maxEnd = Math.max(maxEnd, +q.n);
        }
      });
    }
  }
  if (minStart <= maxEnd) return [minStart, maxEnd];
  if (module === 'LISTENING') return [partIdx * 10 + 1, partIdx * 10 + 10];
  const r: Array<[number, number]> = [[1, 13], [14, 26], [27, 40]];
  return r[partIdx] || [1, 13];
}

export function collectPartQuestions(partData: any, rangeHint: [number, number]): { nums: number[]; maxRangeEnd: number } {
  const found = new Set<number>();
  let maxEnd = 0;
  const scanText = (txt: string) => {
    const norm = normalizeBlankPlaceholders(String(txt || ''), rangeHint, null);
    for (const m of norm.matchAll(/\{\{(\d{1,2})\}\}/g)) {
      found.add(+m[1]);
    }
  };

  const groups: any[] = Array.isArray(partData?.groups) ? partData.groups : [];
  for (const grp of groups) {
    const rm = String(grp?.range || '').match(/(\d{1,2})\s*[-–]\s*(\d{1,2})/);
    if (rm) maxEnd = Math.max(maxEnd, +rm[2]);
    if (Array.isArray(grp.nums)) grp.nums.forEach((x: any) => +x && found.add(+x));
    if (Array.isArray(grp.questions)) grp.questions.forEach((q: any) => +q?.n && found.add(+q.n));
    if (Array.isArray(grp.items)) {
      grp.items.forEach((it: any) => {
        if (typeof it === 'string') scanText(it);
        else {
          if (it?.sub && it?.text && shouldMergeSub(it.sub, it.text)) scanText(`${it.sub} ${it.text}`);
          else if (it?.text) scanText(it.text);
        }
      });
    }
    if (Array.isArray(grp.rows)) {
      grp.rows.forEach((row: any) => {
        (Array.isArray(row) ? row : [row]).forEach((cell: any) => scanText(String(cell || '')));
      });
    }
    if (Array.isArray(grp.heading_list)) {
      grp.heading_list.forEach((h: any) => scanText(String(h || '')));
    }
    if (grp?.text) scanText(grp.text);
    if (grp?.q) scanText(grp.q);
  }
  const nums = [...found].sort((a, b) => a - b);
  return { nums, maxRangeEnd: maxEnd || (nums.length ? Math.max(...nums) : rangeHint[1]) };
}

export default function QuestionRenderer({
  module,
  partIdx,
  partData,
  assets,
  answers,
  flagged,
  onAnswer,
  onToggleFlag,
  hideInlineAssets = false,
}: QuestionRendererProps) {
  const [startQ, endQ] = getPartQuestionRange(module, partIdx, partData);
  const { nums: preRenderedNums, maxRangeEnd } = collectPartQuestions(partData, [startQ, endQ]);
  const renderedSet = new Set<number>(preRenderedNums);

  const registerRendered = (n: number) => {
    renderedSet.add(n);
  };

  const partAssets = assets.filter((a) => +a.partNumber === partIdx + 1);
  const [showAssets, setShowAssets] = React.useState(
    partAssets.length > 0 || !!partData?.has_visual,
  );
  const [zoomedAsset, setZoomedAsset] = React.useState<{
    fileUrl: string;
    caption?: string;
  } | null>(null);

  React.useEffect(() => {
    setShowAssets(partAssets.length > 0 || !!partData?.has_visual);
  }, [partIdx, partData?.has_visual, partAssets.length]);

  const groups: any[] = Array.isArray(partData?.groups) ? partData.groups : [];

  const renderFlagBtn = (n: number) => {
    const isFlagged = flagged.has(n);
    return (
      <button
        type="button"
        onClick={() => onToggleFlag(n)}
        className={`btn btn-sm ${isFlagged ? 'badge warn' : 'btn-ghost'}`}
        style={{ padding: '4px 9px', fontSize: 12 }}
      >
        <Flag size={12} strokeWidth={1.7} />
        <span>{isFlagged ? 'Flagged' : 'Flag'}</span>
      </button>
    );
  };

  const renderNoteItems = (items: any[]) => (
    <div className="note-list">
      {items.map((it, idx) => {
        if (typeof it === 'string') {
          return (
            <div key={idx} className="note-item">
              <InlineText
                text={it}
                rangeHint={[startQ, endQ]}
                answers={answers}
                onAnswer={onAnswer}
                onRegisterRendered={registerRendered}
              />
            </div>
          );
        }
        if (it?.sub && it?.text && shouldMergeSub(it.sub, it.text)) {
          const merged = `${String(it.sub).trim()} ${String(it.text).trim()}`;
          return (
            <div key={idx} className="note-item">
              <InlineText
                text={merged}
                rangeHint={[startQ, endQ]}
                answers={answers}
                onAnswer={onAnswer}
                onRegisterRendered={registerRendered}
              />
            </div>
          );
        }
        return (
          <React.Fragment key={idx}>
            {it?.sub && (
              /^Example\b/i.test(String(it.sub).trim()) ? (
                <div
                  style={{
                    fontStyle: 'italic',
                    fontWeight: 600,
                    fontSize: 13.5,
                    color: 'var(--accent)',
                    background: 'rgba(234, 88, 12, 0.08)',
                    borderLeft: '3px solid var(--accent)',
                    padding: '6px 12px',
                    borderRadius: 8,
                    marginTop: 8,
                    marginBottom: 4,
                  }}
                >
                  {it.sub}
                </div>
              ) : (
                <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)', marginTop: 14, marginBottom: 4 }}>
                  {it.sub}
                </div>
              )
            )}
            {it?.text && (
              <div className="note-item">
                <InlineText
                  text={it.text}
                  rangeHint={[startQ, endQ]}
                  answers={answers}
                  onAnswer={onAnswer}
                  onRegisterRendered={registerRendered}
                />
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );

  return (
    <div>
      <div
        className="card"
        style={{
          marginBottom: 14,
          background: 'var(--surface)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          padding: '15px 18px',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, letterSpacing: '-0.015em' }}>
            {partData?.title || `${module === 'LISTENING' ? 'Part' : 'Passage'} ${partIdx + 1}: Questions ${startQ}–${Math.min(endQ, maxRangeEnd)}`}
          </h2>
          <div style={{ fontSize: 13, color: 'var(--mut)' }}>
            {partData?.passage_title || `Questions ${startQ} to ${Math.min(endQ, maxRangeEnd)}`}
          </div>
        </div>
        {!hideInlineAssets && partAssets.length > 0 && (
          <button type="button" className="btn btn-soft btn-sm" onClick={() => setShowAssets((v) => !v)}>
            <ImageIcon size={14} strokeWidth={1.6} />
            <span>{showAssets ? 'Hide visual / PDF' : 'Show visual / PDF'}</span>
          </button>
        )}
      </div>

      {!hideInlineAssets && showAssets && partAssets.length > 0 && (
        <div className="card" data-mark-skip="true" style={{ marginBottom: 16, padding: 14 }}>
          {partAssets.map((a, idx) => (
            <div key={idx} style={{ marginBottom: idx < partAssets.length - 1 ? 14 : 0 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <span className="badge neutral" style={{ fontSize: 11.5 }}>
                  {a.caption || `Part ${partIdx + 1} Visual ${idx + 1}`}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '3px 8px', fontSize: 11.5 }}
                  onClick={() => setZoomedAsset({ fileUrl: a.fileUrl, caption: a.caption })}
                >
                  <ZoomIn size={13} />
                  <span>Zoom</span>
                </button>
              </div>
              <img
                src={assetUrl(a.fileUrl)}
                alt={a.caption || `Visual ${idx + 1}`}
                onClick={() => setZoomedAsset({ fileUrl: a.fileUrl, caption: a.caption })}
                style={{
                  width: '100%',
                  maxHeight: 540,
                  objectFit: 'contain',
                  background: '#ffffff',
                  borderRadius: 10,
                  border: '1px solid var(--line)',
                  cursor: 'zoom-in',
                }}
              />
            </div>
          ))}
        </div>
      )}

      {zoomedAsset && (
        <div
          data-mark-skip="true"
          onClick={() => setZoomedAsset(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 95,
            background: 'rgba(18, 16, 14, 0.78)',
            display: 'grid',
            placeItems: 'center',
            padding: 20,
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '94vw',
              maxHeight: '92vh',
              padding: 14,
              display: 'grid',
              gap: 10,
              background: '#ffffff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <strong style={{ fontSize: 14 }}>{zoomedAsset.caption || 'Exam Diagram / Map'}</strong>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setZoomedAsset(null)}
              >
                <X size={15} />
                <span>Close</span>
              </button>
            </div>
            <img
              src={assetUrl(zoomedAsset.fileUrl)}
              alt={zoomedAsset.caption || 'Zoomed visual'}
              style={{
                maxWidth: '88vw',
                maxHeight: '80vh',
                objectFit: 'contain',
                borderRadius: 8,
              }}
            />
          </div>
        </div>
      )}

      {groups.map((grp, gi) => {
        const gType = String(grp.type || 'notes').toLowerCase();
        const headingList: any[] = Array.isArray(grp.heading_list) ? grp.heading_list : [];
        const hasItems = Array.isArray(grp.items) && grp.items.length > 0;
        const headingListHasBlanks = headingList.some((h) => /\{\{\d{1,2}\}\}/.test(String(h || '')));
        const headingListAsNotes =
          (gType === 'notes' || gType === 'summary') && !hasItems && headingListHasBlanks;

        const matchingRows =
          gType === 'matching'
            ? Array.isArray(grp.questions) && grp.questions.length > 0
              ? grp.questions
              : (Array.isArray(grp.items) ? grp.items : []).map((it: any, idx: number) => {
                  const raw = typeof it === 'string' ? it : String(it?.text || it?.q || '');
                  const m = raw.match(/\{\{(\d{1,2})\}\}/);
                  const rm = String(grp.range || '').match(/(\d{1,2})\s*[-–]\s*(\d{1,2})/);
                  const n = m ? +m[1] : rm ? +rm[1] + idx : startQ + idx;
                  const cleanLabel = raw.replace(/\{\{\d{1,2}\}\}/g, '').replace(/\s+/g, ' ').trim();
                  return { n, q: cleanLabel || `Question ${n}` };
                })
            : [];

        return (
          <div key={gi} className="q-group">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                marginBottom: 10,
                paddingBottom: 10,
                borderBottom: '1px solid var(--line)',
                flexWrap: 'wrap',
              }}
            >
              <span className="badge mono tnum">Questions {grp.range || ''}</span>
              {grp.heading && <strong style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>{grp.heading}</strong>}
            </div>

            {grp.instruction && <div className="q-instr">{grp.instruction}</div>}

            {headingList.length > 0 && !headingListAsNotes && (
              <div className="mcq-card" style={{ background: 'var(--surface)' }}>
                <div style={{ fontWeight: 600, marginBottom: 6 }}>
                  {gType === 'matching' ? 'Options' : gType === 'notes' || gType === 'summary' ? 'Sections / Key Points' : 'List of Headings / Options'}
                </div>
                {headingList.map((h: string, hi: number) => {
                  const romans = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
                  const wantsRoman = /\bi\s*[-–]\s*[vx]+\b/i.test(String(grp.instruction || '')) || /list of headings/i.test(String(grp.heading || ''));
                  const rawH = String(h || '').trim();
                  const hasRomanPrefix = /^(?:i{1,3}|iv|vi{0,3}|ix|x|xi{0,2})[\s.):-]+/i.test(rawH);
                  const hasLetterPrefix = /^[A-Z][\s.):-]+/.test(rawH);
                  const displayH =
                    wantsRoman && !hasRomanPrefix && romans[hi]
                      ? `${romans[hi]}  ${rawH}`
                      : !wantsRoman && !hasLetterPrefix && !hasRomanPrefix
                        ? rawH
                        : rawH;
                  return (
                    <div key={hi} style={{ fontSize: 13.5, marginBottom: 4 }}>
                      <InlineText
                        text={displayH}
                        rangeHint={[startQ, endQ]}
                        answers={answers}
                        onAnswer={onAnswer}
                        onRegisterRendered={registerRendered}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {gType === 'table' && Array.isArray(grp.rows) && grp.rows.length > 0 ? (
              <div className="table-scroll">
                <table className="q-table">
                  {Array.isArray(grp.headers) && grp.headers.length > 0 && (
                    <thead>
                      <tr>
                        {grp.headers.map((h: string, hi: number) => (
                          <th key={hi}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {grp.rows.map((row: any, ri: number) => (
                      <tr key={ri}>
                        {(Array.isArray(row) ? row : [row]).map((cell: any, ci: number) => (
                          <td key={ci} style={{ whiteSpace: 'pre-line' }}>
                            <InlineText
                              text={String(cell || '')}
                              rangeHint={[startQ, endQ]}
                              answers={answers}
                              onAnswer={onAnswer}
                              onRegisterRendered={registerRendered}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (gType === 'notes' || gType === 'summary') && (hasItems || headingListAsNotes || grp.text || grp.q) ? (
              renderNoteItems(
                hasItems
                  ? grp.items
                  : headingListAsNotes
                    ? headingList
                    : [{ text: grp.text || grp.q }],
              )
            ) : gType === 'multi' && Array.isArray(grp.nums) && grp.nums.length > 0 ? (
              (() => {
                const numsArr: number[] = grp.nums.map(Number).filter(Boolean);
                numsArr.forEach(registerRendered);
                const picked = numsArr.map((n) => String(answers[String(n)] || '').trim().toUpperCase()).filter(Boolean);
                return (
                  <div className="mcq-card" data-q-anchor={numsArr[0]}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
                      <div style={{ display: 'flex', gap: 10, fontWeight: 500 }}>
                        <span className="q-badge">{numsArr.join('&')}</span>
                        <span>{grp.q || `Choose ${numsArr.length} letters`}</span>
                      </div>
                      {renderFlagBtn(numsArr[0])}
                    </div>
                    {(grp.options || []).map((opt: string, oi: number) => {
                      const lm = String(opt).trim().match(/^([A-Z])[\s.):-]+(.*)$/i);
                      const letter = lm ? lm[1].toUpperCase() : String(opt).trim().slice(0, 1).toUpperCase();
                      const body = lm ? lm[2] : opt;
                      const isOn = picked.includes(letter);
                      return (
                        <button
                          key={oi}
                          type="button"
                          className={`opt-btn ${isOn ? 'on' : ''}`}
                          onClick={() => {
                            let next = isOn ? picked.filter((x) => x !== letter) : [...picked, letter];
                            if (next.length > numsArr.length) next = next.slice(next.length - numsArr.length);
                            next.sort();
                            numsArr.forEach((n, idx) => onAnswer(n, next[idx] || ''));
                          }}
                        >
                          <span className="opt-key">{letter}</span>
                          <span>{body}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()
            ) : (gType === 'tfng' || gType === 'ynng') && Array.isArray(grp.questions) ? (
              grp.questions.map((q: any, qi: number) => {
                const n = +q.n;
                registerRendered(n);
                const choices = gType === 'ynng' ? ['YES', 'NO', 'NOT GIVEN'] : ['TRUE', 'FALSE', 'NOT GIVEN'];
                const cur = String(answers[String(n)] || '').toUpperCase();
                return (
                  <div key={qi} className="mcq-card" data-q-anchor={n}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
                      <div style={{ display: 'flex', gap: 10, fontWeight: 500 }}>
                        <span className={`q-badge ${cur ? 'answered' : ''}`}>{n}</span>
                        <span>{q.q}</span>
                      </div>
                      {renderFlagBtn(n)}
                    </div>
                    <div className="btn-row">
                      {choices.map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          className={`tf-pill ${cur === ch ? 'on' : ''}`}
                          onClick={() => onAnswer(n, cur === ch ? '' : ch)}
                        >
                          {ch}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })
            ) : gType === 'matching' && matchingRows.length > 0 ? (
              (() => {
                const romans = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
                const wantsRoman = /\bi\s*[-–]\s*[vx]+\b/i.test(String(grp.instruction || '')) || /list of headings/i.test(String(grp.heading || ''));
                const parsedHeadingLetters = headingList
                  .map((h: string) => {
                    const m = String(h || '').trim().match(/^([A-Z]|[ivx]+)[\s.):-]/i);
                    return m ? m[1] : '';
                  })
                  .filter(Boolean);
                const choices: string[] =
                  Array.isArray(grp.choices) && grp.choices.length
                    ? grp.choices
                    : wantsRoman
                      ? romans.slice(0, headingList.length || 8)
                      : parsedHeadingLetters.length
                        ? parsedHeadingLetters
                        : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
                return matchingRows.map((q: any, qi: number) => {
                  const n = +q.n;
                  registerRendered(n);
                  const cur = String(answers[String(n)] || '');
                  return (
                    <div
                      key={qi}
                      data-q-anchor={n}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 12px',
                        border: '1px solid var(--line)',
                        borderRadius: 10,
                        marginBottom: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', gap: 10, fontWeight: 500 }}>
                        <span className={`q-badge ${cur ? 'answered' : ''}`}>{n}</span>
                        <span>{q.q || `Question ${n}`}</span>
                      </div>
                      <div className="btn-row">
                        {choices.length <= 10 ? (
                          choices.map((ch) => (
                            <button
                              key={ch}
                              type="button"
                              className={`tf-pill ${cur.toUpperCase() === String(ch).toUpperCase() ? 'on' : ''}`}
                              style={{ padding: '5px 10px' }}
                              onClick={() => onAnswer(n, cur.toUpperCase() === String(ch).toUpperCase() ? '' : String(ch))}
                            >
                              {ch}
                            </button>
                          ))
                        ) : (
                          <select
                            className="inp"
                            style={{ width: 'auto', minWidth: 110 }}
                            value={cur}
                            onChange={(e) => onAnswer(n, e.target.value)}
                          >
                            <option value="">Select...</option>
                            {choices.map((ch) => (
                              <option key={ch} value={ch}>
                                {ch}
                              </option>
                            ))}
                          </select>
                        )}
                        {renderFlagBtn(n)}
                      </div>
                    </div>
                  );
                });
              })()
            ) : Array.isArray(grp.questions) && grp.questions.length > 0 ? (
              grp.questions.map((q: any, qi: number) => {
                const n = +q.n;
                registerRendered(n);
                const cur = String(answers[String(n)] || '');
                const hasOpts = Array.isArray(q.options) && q.options.length > 0;
                return (
                  <div key={qi} className="mcq-card" data-q-anchor={n}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
                      <div style={{ display: 'flex', gap: 10, fontWeight: 500 }}>
                        <span className={`q-badge ${cur.trim() ? 'answered' : ''}`}>{n}</span>
                        <span>{q.q || `Question ${n}`}</span>
                      </div>
                      {renderFlagBtn(n)}
                    </div>
                    {hasOpts ? (
                      q.options.map((opt: string, oi: number) => {
                        const lm = String(opt).trim().match(/^([A-Z])[\s.):-]+(.*)$/i);
                        const letter = lm ? lm[1].toUpperCase() : String(opt).trim();
                        const body = lm ? lm[2] : opt;
                        const isOn = cur.toUpperCase() === letter.toUpperCase();
                        return (
                          <button
                            key={oi}
                            type="button"
                            className={`opt-btn ${isOn ? 'on' : ''}`}
                            onClick={() => onAnswer(n, isOn ? '' : letter)}
                          >
                            <span className="opt-key">{letter}</span>
                            <span>{body}</span>
                          </button>
                        );
                      })
                    ) : (
                      <input
                        className="inp"
                        data-q={n}
                        value={cur}
                        placeholder={`Answer for Q${n}`}
                        onChange={(e) => onAnswer(n, e.target.value)}
                      />
                    )}
                  </div>
                );
              })
            ) : Array.isArray(grp.items) ? (
              renderNoteItems(grp.items)
            ) : null}
          </div>
        );
      })}

      {/* Fallback Answer Inputs for any missing numbers */}
      {(() => {
        const targetEnd = groups.length > 0 && preRenderedNums.length > 0 ? Math.min(endQ, maxRangeEnd) : endQ;
        const missing: number[] = [];
        for (let n = startQ; n <= targetEnd; n++) {
          if (!renderedSet.has(n)) missing.push(n);
        }
        if (!missing.length) return null;
        return (
          <div className="q-group">
            <h3 style={{ marginTop: 0, fontWeight: 500 }}>
              Questions {startQ}–{targetEnd}
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(210px,1fr))', gap: 10 }}>
              {missing.map((n) => (
                <div key={n} data-q-anchor={n} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`q-badge ${String(answers[String(n)] || '').trim() ? 'answered' : ''}`}>{n}</span>
                  <input
                    className="inp"
                    data-q={n}
                    value={answers[String(n)] || ''}
                    placeholder={`Answer ${n}`}
                    onChange={(e) => onAnswer(n, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
