import { readFile, mkdir, writeFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const output = new URL('../dist/foundation/', import.meta.url);
const [template, records, twoFloor, ...scripts] = await Promise.all([
  read('src/foundation.template.html'),
  read('content/foundation.json'),
  read('content/two-floor.json'),
  ...['content', 'simulation', 'floor-transitions', 'rescue-custody', 'rescue-events', 'two-floor-session', 'rendering', 'browser'].map(name => read('src/' + name + '.js'))
]);
const data = JSON.stringify(JSON.parse(records)).replaceAll('<', '\\u003c');
const bundle = ['const builtInRecords = ' + data + ';', 'const twoFloorData = ' + JSON.stringify(JSON.parse(twoFloor)).replaceAll('<', '\\u003c') + ';', ...scripts].join('\n');
await mkdir(output, { recursive: true });
await writeFile(new URL('index.html', output), template.replace('/* BUNDLE */', () => bundle));
