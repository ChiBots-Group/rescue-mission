import { readFile, mkdir, writeFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const output = new URL('../dist/foundation/', import.meta.url);
const [template, records, twoFloor, navigation, ...scripts] = await Promise.all([
  read('src/foundation.template.html'),
  read('content/foundation.json'),
  read('content/two-floor.json'),
  read('content/navigation-challenge.json'),
  ...['content', 'simulation', 'floor-transitions', 'rescue-custody', 'rescue-events', 'two-floor-session', 'mission-draft', 'draft-validation', 'editor-plan', 'editor', 'rendering', 'browser'].map(name => read('src/' + name + '.js'))
]);
const embed = (name, source) => 'const ' + name + ' = ' + JSON.stringify(JSON.parse(source)).replaceAll('<', '\\u003c') + ';';
const bundle = [
  embed('builtInRecords', records),
  embed('twoFloorData', twoFloor),
  embed('navigationData', navigation),
  ...scripts
].join('\n');
await mkdir(output, { recursive: true });
await writeFile(new URL('index.html', output), template.replace('/* BUNDLE */', () => bundle));
