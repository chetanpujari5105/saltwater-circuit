import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const [template, css, license, bundle] = await Promise.all([
  readFile(new URL('src/index.html', import.meta.url), 'utf8'),
  readFile(new URL('src/style.css', import.meta.url), 'utf8'),
  readFile(new URL('node_modules/three/LICENSE', import.meta.url), 'utf8'),
  build({
    absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
    entryPoints: ['src/game.js'],
    bundle: true,
    minify: true,
    write: false,
    format: 'iife',
    legalComments: 'inline',
    target: 'es2022',
  }),
]);
const page = template
  .replace('<!-- STYLES -->', () => '<style>' + css + '</style>')
  .replace('<!-- LICENSE -->', () => '<!-- Three.js\n' + license + '-->')
  .replace('<!-- GAME -->', () => '<script>' + bundle.outputFiles[0].text.replaceAll('</script', '<\\/script') + '</script>');
await mkdir(new URL('docs/', import.meta.url), { recursive: true });
await Promise.all([
  writeFile(new URL('Saltwater Circuit.html', import.meta.url), page),
  writeFile(new URL('docs/index.html', import.meta.url), page),
]);
