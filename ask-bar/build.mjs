// Builds dist/: the <script> for Webflow and plain pages, the ES modules, and the stylesheet.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const shared = { bundle: true, minify: true, target: 'es2020', legalComments: 'none' };
await Promise.all([
  // <script src=".../ask-bar.js">: window.KnockAskBar, and starts from the page's config.
  build({ ...shared, entryPoints: ['src/webflow.ts'], format: 'iife', outfile: 'dist/ask-bar.js' }),
  build({ ...shared, entryPoints: ['src/index.ts'], format: 'esm', outfile: 'dist/index.js' }),
  build({ ...shared, entryPoints: ['src/react.tsx'], format: 'esm', outfile: 'dist/react.js', external: ['react', 'react/jsx-runtime'] }),
  build({ ...shared, entryPoints: ['src/ask-bar.css'], outfile: 'dist/ask-bar.css' }),
]);

// No CDN (a private repo, a strict CSP, or no third-party scripts): the same files, ready to paste into Webflow's
// Head code and Footer code. Each stays under Webflow's 50,000 characters per field.
const css = await readFile('dist/ask-bar.css', 'utf8');
const js = await readFile('dist/ask-bar.js', 'utf8');
if (/<\/(style|script)/i.test(css + js)) throw new Error('A closing tag in the bundle would end the pasted block early.');
await mkdir('dist/paste', { recursive: true });
await writeFile('dist/paste/head.html', `<style>${css}</style>\n`);
await writeFile('dist/paste/footer.html', `<script>${js}</script>\n`);
for (const file of ['head', 'footer']) {
  const size = (await readFile(`dist/paste/${file}.html`, 'utf8')).length;
  if (size > 50000) throw new Error(`dist/paste/${file}.html is ${size} characters: over Webflow's limit.`);
}
