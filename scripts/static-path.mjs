import { join, normalize, sep } from 'node:path';

const BLOCKED_TOP = new Set(['api', 'scripts', 'node_modules']);

/**
 * Maps a URL path to a file under `root` for the local dev server, or a status to send.
 * Stays inside the repo and never serves dotfiles (.env.local, .git), api/, scripts/ or
 * node_modules/. The folder check ignores letter case, because macOS disks do too:
 * /API/apply.js opens the same file as /api/apply.js.
 * @param {string} root absolute path ending in a separator
 * @param {string} pathname the URL pathname, still percent-encoded
 * @returns {{ file: string } | { status: 400 | 404 }}
 */
export function resolveStaticPath(root, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return { status: 400 };
  }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = normalize(join(root, rel));
  if (!file.startsWith(root)) return { status: 404 };
  const parts = file.slice(root.length).split(sep).filter(Boolean);
  if (parts.some((p) => p.startsWith('.')) || BLOCKED_TOP.has((parts[0] ?? '').toLowerCase())) {
    return { status: 404 };
  }
  return { file };
}
