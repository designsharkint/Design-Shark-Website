import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveStaticPath } from './static-path.mjs';

const root = '/srv/site/';

test('serves a normal file and index.html for a folder', () => {
  assert.deepEqual(resolveStaticPath(root, '/assets/css/styles.css'), { file: '/srv/site/assets/css/styles.css' });
  assert.deepEqual(resolveStaticPath(root, '/'), { file: '/srv/site/index.html' });
});

test('blocks api/ and scripts/ in any letter case (macOS disks are case-insensitive)', () => {
  for (const p of ['/api/apply.js', '/API/apply.js', '/Api/_lib/forms/site.js', '/scripts/dev.mjs', '/Scripts/dev.mjs', '/NODE_MODULES/x.js']) {
    assert.deepEqual(resolveStaticPath(root, p), { status: 404 }, p);
  }
});

test('blocks dotfiles and paths outside the root', () => {
  assert.deepEqual(resolveStaticPath(root, '/.env.local'), { status: 404 });
  assert.deepEqual(resolveStaticPath(root, '/.git/config'), { status: 404 });
  assert.deepEqual(resolveStaticPath(root, '/../other/.env.local'), { status: 404 });
  assert.deepEqual(resolveStaticPath(root, '/%2e%2e/other/index.html'), { status: 404 });
});

test('a malformed percent-encoding is a 400, not a crash', () => {
  assert.deepEqual(resolveStaticPath(root, '/%ff'), { status: 400 });
});
