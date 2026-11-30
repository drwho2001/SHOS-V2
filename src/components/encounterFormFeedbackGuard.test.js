import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const read = (rel) => readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('encounter form owner feedback', () => {
  const src = read('src/modules/SHOS_Encounters_Prototype.jsx');

  it('hides the session dropdown behind an explicit link action', () => {
    expect(src).toMatch(/showLinkSession && \(/);
    expect(src).toMatch(/!showLinkSession && !showNewSession && !form\.sessionId/);
    expect(src).toMatch(/\+ Link existing session/);
  });

  it('lets an injected session be changed or removed', () => {
    expect(src).toMatch(/form\.sessionId && !showLinkSession && \(/);
    expect(src).toMatch(/encounters\.changeSessionShort/);
    expect(src).toMatch(/setShowLinkSession\(true\)/);
  });

  it('stores and displays an other-session note', () => {
    expect(read('src/repositories/encounterRepository.js')).toMatch(/sessionNote: ""/);
    expect(src).toMatch(/onChange=\{set\("sessionNote"\)\}/);
    expect(src).toMatch(/"Session \(other\)" value=\{encounter\.sessionNote\}/);
  });

  it('collapses kink detail unless the user entered a detail value', () => {
    expect(src).toMatch(/const DETAIL_VALUE_KEYS = \[/);
    expect(src).toMatch(/useState\(\(\) => hasUserDetail\(detail\)\)/);
    expect(src).toMatch(/"Hide details"/);
    expect(src).toMatch(/"Add details"/);
  });

  it('uses attributed kink counts instead of a standalone fisting field', () => {
    expect(src).not.toMatch(/Fisting acts during this encounter/);
    expect(src).toMatch(/Fisting acts \(legacy\)/);
    expect(src).toMatch(/filter\(\(\[, name\]\) => \/fist\/i\.test\(name \|\| ""\)\)/);
    expect(read('src/calculations/liveSessionWidgetSync.js')).toMatch(/\/fist\/i\.test\(kink\.name \|\| ""\)/);
    expect(read('src/modules/SHOS_Home_Prototype.jsx')).toMatch(/\/fist\/i\.test\(kink\.name \|\| ""\)/);
  });

  it('states that roles are from the user perspective', () => {
    expect(read('src/calculations/jargonNotes.js')).toMatch(/all roles are yours/);
  });
});
