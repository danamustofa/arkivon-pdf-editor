// MUC: flip Electron fuses on the packaged "Arkivon PDF Editor.exe" (same set as the MUC Tad build).
//  - RunAsNode off: the exe cannot be used as a Node.js interpreter (ELECTRON_RUN_AS_NODE=1)
//  - NODE_OPTIONS and --inspect ignored: no code injection or debugger attach
//  - OnlyLoadAppFromAsar on: app code is only loaded from app.asar
// GrantFileProtocolExtraPrivileges stays on: the splash screen is a file:// page in app.asar.
const path = require('path');

exports.default = async function afterPack(context) {
  const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');
  const exe = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  console.log('afterPack: flipping Electron fuses on', exe);
  await flipFuses(exe, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
  });
};
