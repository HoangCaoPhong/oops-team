// Create a double-clickable demo from the memory-router build with all code and styles inline.
import { readFile, writeFile } from 'node:fs/promises';
const dir = new URL('../dist-preview/', import.meta.url);
const read = (name) => readFile(new URL(name, dir), 'utf8');
const html = await read('index.html');
const moduleTag =
  /<script type="module"[^>]*src="(\.\/assets\/[\w.-]+\.js)"><\/script>/;
const stylesheet =
  /<link rel="stylesheet"[^>]*href="(\.\/assets\/[\w.-]+\.css)"\s*\/?>/;
const jsPath = html.match(moduleTag)?.[1];
const cssPath = html.match(stylesheet)?.[1];
if (!jsPath || !cssPath) throw Error('Expected one Vite entry and stylesheet');
const js = (await read(jsPath)).replace(/<\/script/gi, '<\\/script');
const css = (await read(cssPath)).replace(/<\/style/gi, '<\\/style');
const shell = html.replace(moduleTag, '').replace(stylesheet, '');
if (shell.includes('./assets/'))
  throw Error('Unexpected external dependency in portable preview');
const preview = shell
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace('</body>', () => '<script type="module">' + js + '</script></body>');
await writeFile(new URL('OOPS-Hustly.html', dir), preview);
console.log('Offline preview in dist-preview/OOPS-Hustly.html');
