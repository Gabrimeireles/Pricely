import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOTS = ['public', 'components/shopper'].map((dir) =>
  join(__dirname, dir),
);
const ARBITRARY_SIZE = /text-\[\d+(?:\.\d+)?px\]/g;

function collect(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return collect(path);
    return path.endsWith('.tsx') && !path.endsWith('.spec.tsx') ? [path] : [];
  });
}

describe('escala tipográfica das telas do shopper', () => {
  it('não usa tamanhos de fonte arbitrários text-[Npx]', () => {
    const violations = ROOTS.flatMap(collect).flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) =>
          line.match(ARBITRARY_SIZE)
            ? [
                `${file.replace(__dirname + '/', 'src/')}:${i + 1}: ${line.trim()}`,
              ]
            : [],
        ),
    );
    expect(violations).toEqual([]);
  });
});
