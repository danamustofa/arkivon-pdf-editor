// MUC: node desktop/windowSize.test.js (run by scripts/arkivon/package.ps1)
const assert = require('node:assert');
const { presetBounds, defaultBounds, MIN_SIZE } = require('./windowSize');

const inside = (b, a) => b.x >= a.x && b.y >= a.y && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height;
const screens = [
  { x: 0, y: 0, width: 1536, height: 824 }, // 1920x1080 at 125%, taskbar at the bottom
  { x: 0, y: 0, width: 1366, height: 728 }, // common small laptop
  { x: 1920, y: 0, width: 2560, height: 1400 }, // second monitor to the right
  { x: 0, y: 0, width: 1024, height: 1200 }, // portrait-ish: width is the limit
];
for (const area of screens) {
  const four = presetBounds('4:3', area);
  const wide = presetBounds('16:9', area);
  assert.ok(inside(four, area) && inside(wide, area), `inside ${JSON.stringify(area)}`);
  assert.ok(Math.abs(four.width / four.height - 4 / 3) < 0.01, '4:3 ratio');
  assert.ok(Math.abs(wide.width / wide.height - 16 / 9) < 0.01, '16:9 ratio');
}
assert.deepStrictEqual(presetBounds('4:3', screens[0]), { x: 274, y: 41, width: 989, height: 742 });
for (const area of screens.slice(0, 3)) {
  const four = presetBounds('4:3', area);
  const wide = presetBounds('16:9', area);
  assert.ok(inside(defaultBounds(area), area), `default inside ${JSON.stringify(area)}`);
  assert.ok([four, wide].every((b) => b.width >= MIN_SIZE.width && b.height >= MIN_SIZE.height), 'presets above the minimum');
}
assert.deepStrictEqual(defaultBounds(screens[0]), { x: 128, y: 12, width: 1280, height: 800 }); // 16:10 fits
assert.deepStrictEqual(defaultBounds(screens[1]), { x: 43, y: 4, width: 1280, height: 720 }); // 1366x768: 16:9
assert.deepStrictEqual(defaultBounds({ x: 0, y: 0, width: 1024, height: 700 }), { x: 0, y: 0, width: 1024, height: 700 });
console.log('windowSize: ok');
