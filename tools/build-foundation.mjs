import { readFile, mkdir, writeFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const output = new URL('../dist/foundation/', import.meta.url);
const [template, records, twoFloor, navigation, artworkLibrary, packageSchema, missionSchema, ...scripts] = await Promise.all([
  read('src/foundation.template.html'),
  read('content/foundation.json'),
  read('content/two-floor.json'),
  read('content/navigation-challenge.json'),
  read('content/artwork-library.json'),
  read('content/schemas/mission-package-v1.schema.json'),
  read('content/schemas/mission-definition-v1.schema.json'),
  ...['content', 'simulation', 'floor-transitions', 'rescue-custody', 'rescue-events', 'mission-artwork', 'artwork-library', 'mission-zip', 'two-floor-session', 'mission-draft', 'package-dependencies', 'mission-package', 'draft-validation', 'editor-plan', 'browser-artwork', 'editor', 'rendering', 'browser'].map(name => read('src/' + name + '.js'))
]);
const embed = (name, source) => 'const ' + name + ' = ' + JSON.stringify(JSON.parse(source)).replaceAll('<', '\\u003c') + ';';
const bundle = [
  embed('builtInRecords', records),
  embed('twoFloorData', twoFloor),
  embed('navigationData', navigation),
  embed('builtInArtworkData', artworkLibrary),
  embed('publicPackageSchema', packageSchema),
  embed('publicMissionSchema', missionSchema),
  ...scripts
].join('\n');
await mkdir(output, { recursive: true });
await writeFile(new URL('index.html', output), template.replace('/* BUNDLE */', () => bundle));
