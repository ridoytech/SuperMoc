'use client';

import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={key++}
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: '0.88em',
            padding: '1px 6px',
            borderRadius: 6,
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
            color: 'var(--fg)',
          }}
        >
          {raw.slice(1, -1)}
        </code>,
      );
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={key++} style={{ fontWeight: 700, color: 'var(--fg)' }}>
          {renderInline(raw.slice(2, -2))}
        </strong>,
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={key++} style={{ fontStyle: 'italic', color: 'var(--fg-2)' }}>
          {renderInline(raw.slice(1, -1))}
        </em>,
      );
    } else if (raw.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(raw);
      if (m) {
        tokens.push(
          <a
            key={key++}
            href={m[2]}
            target={m[2].startsWith('http') ? '_blank' : undefined}
            rel={m[2].startsWith('http') ? 'noopener noreferrer' : undefined}
            style={{ color: 'var(--a)', textDecoration: 'underline', fontWeight: 500 }}
          >
            {m[1]}
          </a>,
        );
      } else {
        tokens.push(raw);
      }
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

function isTableDivider(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(trimmed);
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

export default function MarkdownMessage({ content }: { content: string }) {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push(
        <pre
          key={blockKey++}
          style={{
            margin: '8px 0',
            padding: '12px 14px',
            borderRadius: 12,
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
            overflowX: 'auto',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 13,
            lineHeight: 1.55,
            color: 'var(--fg)',
          }}
        >
          {codeLines.join('\n')}
        </pre>,
      );
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(
        <hr
          key={blockKey++}
          style={{
            border: 'none',
            borderTop: '1px solid var(--line)',
            margin: '12px 0',
          }}
        />,
      );
      i++;
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const fontSize = level === 1 ? 18 : level === 2 ? 16.5 : 15;
      blocks.push(
        <div
          key={blockKey++}
          style={{
            fontSize,
            fontWeight: 700,
            color: 'var(--fg)',
            marginTop: blocks.length > 0 ? 12 : 2,
            marginBottom: 4,
            lineHeight: 1.4,
            letterSpacing: '-0.01em',
          }}
        >
          {renderInline(headingMatch[2])}
        </div>,
      );
      i++;
      continue;
    }

    // Markdown Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableDivider(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && !lines[i].trim().startsWith('#')) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <div
          key={blockKey++}
          style={{
            overflowX: 'auto',
            margin: '10px 0',
            borderRadius: 12,
            border: '1px solid var(--line)',
            background: 'var(--surface)',
          }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: 13.5,
              lineHeight: 1.5,
            }}
          >
            <thead>
              <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--line)' }}>
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    style={{
                      textAlign: 'left',
                      padding: '9px 12px',
                      fontWeight: 700,
                      color: 'var(--fg)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr
                  key={ri}
                  style={{
                    borderBottom: ri < rows.length - 1 ? '1px solid var(--line)' : 'none',
                  }}
                >
                  {headers.map((_, ci) => (
                    <td
                      key={ci}
                      style={{
                        padding: '8px 12px',
                        color: 'var(--fg-2)',
                        verticalAlign: 'top',
                      }}
                    >
                      {renderInline(row[ci] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul
          key={blockKey++}
          style={{
            margin: '6px 0',
            paddingLeft: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
          }}
        >
          {items.map((item, idx) => (
            <li key={idx} style={{ color: 'var(--fg-2)', lineHeight: 1.65 }}>
              {renderInline(item)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol
          key={blockKey++}
          style={{
            margin: '6px 0',
            paddingLeft: 22,
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
          }}
        >
          {items.map((item, idx) => (
            <li key={idx} style={{ color: 'var(--fg-2)', lineHeight: 1.65 }}>
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={blockKey++}
          style={{
            margin: '8px 0',
            padding: '8px 12px',
            borderLeft: '3px solid var(--a)',
            background: 'var(--surface-2)',
            borderRadius: '0 10px 10px 0',
            color: 'var(--fg-2)',
            lineHeight: 1.6,
          }}
        >
          {renderInline(quoteLines.join(' '))}
        </blockquote>,
      );
      continue;
    }

    // Regular paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p
        key={blockKey++}
        style={{
          margin: '5px 0',
          color: 'var(--fg)',
          lineHeight: 1.7,
        }}
      >
        {renderInline(paraLines.join(' '))}
      </p>,
    );
  }

  return (
    <div
      style={{
        fontFamily: "'Hind Siliguri', 'Inter', system-ui, -apple-system, sans-serif",
        fontSize: 15,
        lineHeight: 1.7,
        wordBreak: 'break-word',
      }}
    >
      {blocks}
    </div>
  );
}
