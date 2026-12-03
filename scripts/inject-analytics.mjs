// Post-build step: add the unified ZHUBAO analytics loader to every generated
// HTML page (SPA shell + static deep-link fallbacks). Idempotent.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dist = path.resolve(fileURLToPath(new URL('../dist', import.meta.url)));

const SNIPPET = `<meta name="referrer" content="strict-origin-when-cross-origin" />
    <script>
      // 与 SPA 外壳一致：分析脚本延后到首次交互或 8 秒后加载。
      (function () {
        var loaded = false;
        function load() {
          if (loaded) return;
          loaded = true;
          var s = document.createElement('script');
          s.src = '/uRead/js/zhubao-analytics.js';
          s.async = true;
          s.setAttribute('fetchpriority', 'low');
          s.setAttribute('data-site-id', 'uRead');
          s.setAttribute('data-site-group', 'THINK');
          s.setAttribute('data-repo', 'zhubao315/uRead');
          document.head.appendChild(s);
        }
        var events = ['pointerdown', 'keydown', 'scroll'];
        function start() {
          events.forEach(function (name) { window.removeEventListener(name, start, { passive: true }); });
          load();
        }
        events.forEach(function (name) { window.addEventListener(name, start, { passive: true }); });
        window.setTimeout(start, 8000);
      })();
    </script>
`;

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else if (entry.isFile() && entry.name.endsWith('.html')) files.push(full);
  }
  return files;
}

let injected = 0;
let already = 0;
let skipped = 0;
for (const file of await walk(dist)) {
  const html = await readFile(file, 'utf8');
  if (html.includes('zhubao-analytics.js')) {
    already++;
    continue;
  }
  if (!html.includes('</head>')) {
    skipped++;
    continue;
  }
  await writeFile(file, html.replace('</head>', `${SNIPPET}</head>`));
  injected++;
}

console.log(`analytics injection: ${injected} added, ${already} already present, ${skipped} skipped`);
