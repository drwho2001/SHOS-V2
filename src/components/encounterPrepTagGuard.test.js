import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const read = (rel) => readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('encounter PrEP summary tag', () => {
  const src = read('src/modules/SHOS_Encounters_Prototype.jsx');

  it('distinguishes adequate from non-adequate coverage', () => {
    expect(src).toMatch(/\/\^adequate\/i\.test\(coverage\)/);
    expect(src).toMatch(/adequate\s*\n\s*\?\s*"PrEP"/);
    expect(src).toMatch(/"PrEP: missed dose"/);
    expect(src).toMatch(/"PrEP: not on PrEP"/);
    expect(src).toMatch(/"PrEP: inadequate"/);
  });

  it('uses the destructive colour tokens for non-adequate coverage', () => {
    expect(src).toMatch(/\$\{ACTION\.red\}12/);
    expect(src).toMatch(/adequate \? T\.medication : ACTION\.red/);
    expect(src).toMatch(/adequate \? T\.textPrimary : T\.actionRedText/);
  });

  it('keeps one copy owner for the coverage meaning', () => {
    for (const locale of ['en', 'en-US']) {
      const json = JSON.parse(read(`src/i18n/${locale}.json`));
      expect(json.encounters.prepCoverageMeaning, locale).toMatch(/at least 4 logged PrEP doses/);
      expect(json.encounters.prepCoverageMeaning, locale).toMatch(/prior 24 hours is not required/);
    }
  });
});
