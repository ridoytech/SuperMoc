'use client';

import TestCreatorPanel from '@/components/TestCreatorPanel';

export default function CustomMockPage() {
  return (
    <main className="page" style={{ maxWidth: 820 }}>
      <div style={{ marginBottom: 18 }}>
        <h1 className="app-title" style={{ fontSize: 28 }}>
          Custom Mock
        </h1>
        <p style={{ margin: '4px 0 0', color: 'var(--mut)', fontSize: 14 }}>
          Build a mock paper from Markdown, PDF pages, or direct prompts.
        </p>
      </div>
      <TestCreatorPanel defaultOrigin="CUSTOM" />
    </main>
  );
}
