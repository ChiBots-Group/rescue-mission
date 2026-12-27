import { copyFile, readFile, mkdir, writeFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const logo = (await read('assets/chibots-logo.base64')).trim();
const pagesRoot = process.argv.includes('--pages-root');
const output = new URL(pagesRoot ? '../dist/pages/' : '../dist/foundation/', import.meta.url);
const [template, records, twoFloor, navigation, classic, artworkLibrary, packageSchema, missionSchema, cardArt, ...scripts] = await Promise.all([
  read('src/foundation.template.html'),
  read('content/foundation.json'),
  read('content/two-floor.json'),
  read('content/navigation-challenge.json'),
  read('content/provisional-classic.json'),
  read('content/artwork-library.json'),
  read('content/schemas/mission-package-v1.schema.json'),
  read('content/schemas/mission-definition-v1.schema.json'),
  read('src/mission-card-art.css'),
  ...['content', 'simulation', 'floor-transitions', 'rescue-custody', 'rescue-events', 'mission-artwork', 'artwork-library', 'mission-zip', 'robot-library', 'two-floor-session', 'mission-draft', 'package-dependencies', 'mission-package', 'draft-validation', 'editor-plan', 'browser-artwork', 'editor', 'rendering', 'browser'].map(name => read('src/' + name + '.js'))
]);
const embed = (name, source) => 'const ' + name + ' = ' + JSON.stringify(JSON.parse(source)).replaceAll('<', '\\u003c') + ';';
const bundle = [
  embed('builtInRecords', records),
  embed('twoFloorData', twoFloor),
  embed('navigationData', navigation),
  embed('classicData', classic),
  embed('builtInArtworkData', artworkLibrary),
  embed('publicPackageSchema', packageSchema),
  embed('publicMissionSchema', missionSchema),
  ...scripts
].join('\n');
let page = template.replace('/* CHIBOTS_LOGO */', logo).replaceAll('\r\n', '\n').replace('/* BUNDLE */', () => bundle).replace('/* MISSION_CARD_ART */', () => cardArt);
if (pagesRoot) {
  page = page.replace('<title>ChiBots | Rescue Mission Foundation</title>',
    '<title>ChiBots: Rescue Mission — Development Preview</title>');
  page = page.replace('https://chibots-group.github.io/rescue-mission/legacy/v0.1/', './legacy/v0.1/');
  const legacy = new URL('legacy/v0.1/', output);
  await mkdir(legacy, { recursive: true });
  await copyFile(new URL('../tests/fixtures/prototype-0.1.html', import.meta.url), new URL('index.html', legacy));
}
await mkdir(output, { recursive: true });
await writeFile(new URL('index.html', output), page);
