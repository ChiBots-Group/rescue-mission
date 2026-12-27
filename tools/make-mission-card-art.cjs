// Generate self-contained decorative backgrounds for mission selection.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const rect = (x, y, w, h, fill, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const line = (x, y, a, b, color, width = 2) =>
  `<path d="M${x} ${y}L${a} ${b}" stroke="${color}" stroke-width="${width}" fill="none"/>`;
const circle = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const robot = (x, y) => `<g transform="translate(${x} ${y})">
  ${rect(4, 16, 36, 10, '#b93f31', 'rx="3"')}
  ${circle(9, 25, 7, '#202c30')}${circle(9, 25, 4, '#a8b9bd')}
  ${circle(34, 25, 7, '#202c30')}${circle(34, 25, 4, '#a8b9bd')}
  ${rect(12, 10, 20, 7, '#879da2')}${rect(15, 2, 3, 11, '#c5d1cf')}
  ${rect(13, 0, 8, 5, '#4d646a', 'rx="1"')}${circle(17, 2, 1.5, '#83cce9')}
  ${rect(37, 15, 9, 4, '#e15a43')}${rect(43, 12, 4, 7, '#e15a43')}
  </g>`;
const lift = (x, y) => `<g transform="translate(${x} ${y})">
  ${rect(0, 0, 4, 45, '#b6c5c7')}${rect(42, 0, 4, 45, '#b6c5c7')}
  ${rect(0, 0, 46, 4, '#8fa4a8')}${rect(1, 35, 44, 7, '#3179ae')}
  ${line(8, 7, 8, 34, '#647c82', 1)}${line(38, 7, 38, 34, '#647c82', 1)}
  </g>`;
const house = `<g>
  ${rect(36, 15, 142, 60, '#8b6249')}${rect(40, 19, 134, 24, '#263d45')}
  ${rect(40, 48, 134, 23, '#263d45')}${rect(36, 43, 142, 5, '#ba8b60')}
  ${rect(60, 22, 43, 16, '#397498')}${rect(64, 25, 35, 10, '#78a9bb')}
  ${rect(116, 49, 27, 22, '#182d34')}${rect(31, 72, 153, 5, '#bd956b')}
  </g>`;
const grid = rect(0, 0, 240, 90, '#203237') +
  Array.from({length: 13}, (_, i) => line(i * 20, 0, i * 20, 90, '#2c4146', 1)).join('') +
  Array.from({length: 5}, (_, i) => line(0, i * 20, 240, i * 20, '#2c4146', 1)).join('');
const scenes = {
  'training/recovery': rect(34, 65, 170, 5, '#65847d') + robot(57, 35) +
    circle(165, 57, 8, '#e5a746') + line(108, 56, 149, 56, '#80c5aa', 2),
  'two-floor-preview': lift(110, 22) + robot(54, 38) + line(28, 70, 192, 70, '#8c75be', 3),
  'navigation-challenge': rect(47, 20, 8, 37, '#aa8159') + rect(85, 43, 8, 29, '#aa8159') +
    rect(124, 18, 8, 38, '#aa8159') + robot(147, 40) + circle(211, 61, 8, '#6eb789'),
  'provisional-classic': house + lift(178, 24) + robot(65, 39),
  'prototype/rescue': house + robot(91, 38),
  'shared-mission': robot(92, 32) + circle(178, 42, 14, '#467b88')
};
function background(scene) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 90">${grid}${scene}</svg>`;
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
}
let css = '.mission-card{padding-top:108px;background-color:#1b2c30;background-repeat:no-repeat;background-position:top center;background-size:100% 92px;background-image:' +
  background(scenes['shared-mission']) + '}\n';
for (const [id, scene] of Object.entries(scenes)) {
  css += `.mission-card[data-mission="${id}"]{background-image:${background(scene)}}\n`;
}
css += '@media (forced-colors:active){.mission-card{padding-top:16px;background-image:none!important}}\n';
fs.writeFileSync(path.join(root, 'src/mission-card-art.css'), css);
