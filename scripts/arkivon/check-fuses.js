// MUC: verify the Electron fuses of a packaged "Arkivon PDF Editor.exe" (adapted from the MUC Tad build).
//   node scripts/arkivon/check-fuses.js "C:\Program Files\Arkivon PDF Editor\Arkivon PDF Editor.exe"
// Exit code 1 if any fuse is not as expected.
const path = require('path');
const fuses = require(require.resolve('@electron/fuses', { paths: [path.join(__dirname, '..', '..', 'desktop')] }));
const { getCurrentFuseWire, FuseV1Options } = fuses;

const exe = process.argv[2];
if (!exe) {
  console.error('usage: node check-fuses.js <path to Arkivon PDF Editor.exe>');
  process.exit(2);
}
const expected = {
  RunAsNode: false,
  EnableNodeOptionsEnvironmentVariable: false,
  EnableNodeCliInspectArguments: false,
  OnlyLoadAppFromAsar: true,
};
getCurrentFuseWire(exe).then(
  (wire) => {
    let ok = true;
    for (const [name, want] of Object.entries(expected)) {
      const v = wire[FuseV1Options[name]];
      const on = v === '1' || v === 49;
      if (on !== want) ok = false;
      console.log(`${on === want ? 'PASS' : 'FAIL'}  ${name.padEnd(40)} ${on ? 'enabled' : 'disabled'}`);
    }
    console.log(ok ? 'RESULT: PASS' : 'RESULT: FAIL');
    process.exit(ok ? 0 : 1);
  },
  (err) => {
    console.error('cannot read fuses:', err.message);
    process.exit(1);
  }
);
