import { readFile, mkdir, writeFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const output = new URL('../dist/foundation/', import.meta.url);
const [template, records, ...scripts] = await Promise.all([
  read('src/foundation.template.html'),
  read('content/foundation.json'),
  ...['content', 'simulation', 'rendering', 'browser'].map(name => read('src/' + name + '.js'))
]);
const data = JSON.stringify(JSON.parse(records)).replaceAll('<', '\\u003c');
const bundle = ['const builtInRecords = ' + data + ';', ...scripts].join('\n');
await mkdir(output, { recursive: true });
await writeFile(new URL('index.html', output), template.replace('/* BUNDLE */', () => bundle));
