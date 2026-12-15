import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('customer header and authentication bundle the logo instead of a public URL', () => {
  for (const file of ['components/ui.tsx', 'pages/Auth.tsx']) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    assert.match(source, /import brandLogo from "\.\.\/assets\/nazarabad-shop-logo\.png\?inline"/);
    assert.match(source, /src=\{brandLogo\}/);
    assert.doesNotMatch(source, /src="\/branding\/nazarabad-shop-logo\.png"/);
  }
  const png = readFileSync(new URL('../src/assets/nazarabad-shop-logo.png', import.meta.url));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
});
