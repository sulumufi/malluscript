// npm marks bin files executable on install; this makes the local build runnable too.
import { chmodSync } from 'node:fs';
chmodSync('dist/mallu.js', 0o755);
