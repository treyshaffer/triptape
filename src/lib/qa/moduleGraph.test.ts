import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * QA-CORE: src/lib must stay loadable by plain Node, not just by Vite.
 *
 * Vite resolves extensionless relative imports; Node's TypeScript
 * type-stripping does not. scripts/build-city-tapes.ts runs under Node and
 * pulls in src/lib, so a single extensionless import there crashes tape
 * regeneration — including the pre-demo `--fresh` step — with
 * ERR_MODULE_NOT_FOUND, while dev, build and vitest all stay green.
 */

/** Relative imports that survive to runtime (type-only imports are erased). */
function runtimeRelativeImports(file: string): string[] {
  const src = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
  const specs: string[] = [];
  for (const m of src.matchAll(/^\s*import\s+([^;]*?)\s*from\s*['"](\.[^'"]*)['"]/gm)) {
    if (/^type\s/.test(m[1].trim())) continue;      // import type { … }
    if (/^\{\s*type\s[^}]*\}$/.test(m[1].trim())) continue; // import { type X }
    specs.push(m[2]);
  }
  for (const m of src.matchAll(/\bimport\(\s*['"](\.[^'"]*)['"]\s*\)/g)) specs.push(m[1]);
  return specs;
}

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) return tsFiles(p);
    return /\.ts$/.test(entry) && !/\.test\.ts$/.test(entry) ? [p] : [];
  });
}

describe('src/lib module graph', () => {
  it('uses explicit .ts specifiers on every runtime relative import', () => {
    const offenders: string[] = [];
    for (const file of tsFiles('src/lib')) {
      for (const spec of runtimeRelativeImports(file)) {
        if (!spec.endsWith('.ts') && !spec.endsWith('.js') && !spec.endsWith('.json')) {
          offenders.push(`${file}: import … from '${spec}'`);
        }
      }
    }
    expect(
      offenders,
      `Node cannot resolve these — tape regeneration would fail with ERR_MODULE_NOT_FOUND ` +
      `even though Vite and vitest resolve them fine:\n${offenders.join('\n')}`,
    ).toEqual([]);
  });

  it('points every relative import at a file that exists', () => {
    const missing: string[] = [];
    for (const file of tsFiles('src/lib')) {
      const dir = join(file, '..');
      for (const spec of runtimeRelativeImports(file)) {
        const target = join(dir, spec);
        const ok = [target, `${target}.ts`, `${target}.tsx`].some(p => {
          try { return statSync(p).isFile(); } catch { return false; }
        });
        if (!ok) missing.push(`${file} -> ${spec}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
