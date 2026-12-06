// MUC: window bounds for a size preset on a screen's work area (Settings > General > Window size).
// 4:3 at 90% of the screen height, 16:9 at 80% of its width; always centred and inside the screen.
function presetBounds(size, area) {
  let width;
  let height;
  if (size === '16:9') {
    width = Math.round(area.width * 0.8);
    height = Math.round((width * 9) / 16);
    if (height > area.height * 0.9) { height = Math.round(area.height * 0.9); width = Math.round((height * 16) / 9); }
  } else {
    height = Math.round(area.height * 0.9);
    width = Math.round((height * 4) / 3);
    if (width > area.width * 0.95) { width = Math.round(area.width * 0.95); height = Math.round((width * 3) / 4); }
  }
  return { x: area.x + Math.round((area.width - width) / 2), y: area.y + Math.round((area.height - height) / 2), width, height };
}

// smallest window (4:3); the 4:3 and 16:9 presets stay above it even on a 1366x768 laptop
const MIN_SIZE = { width: 800, height: 600 };

// first launch: 1280x800 (16:10), else 1280x720 (16:9) on short screens such as 1366x768,
// else the whole work area; centred
function defaultBounds(area) {
  const width = Math.min(1280, area.width);
  const height = area.height >= 800 ? 800 : Math.min(720, area.height);
  return { x: area.x + Math.round((area.width - width) / 2), y: area.y + Math.round((area.height - height) / 2), width, height };
}

module.exports = { presetBounds, defaultBounds, MIN_SIZE };
