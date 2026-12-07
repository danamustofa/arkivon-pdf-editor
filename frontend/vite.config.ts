import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react-swc';
import tsconfigPaths from 'vite-tsconfig-paths';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const VALID_MODES = ['core', 'proprietary', 'saas', 'desktop'] as const;
type BuildMode = typeof VALID_MODES[number];

const TSCONFIG_MAP: Record<BuildMode, string> = {
  core: './tsconfig.core.vite.json',
  proprietary: './tsconfig.proprietary.vite.json',
  saas: './tsconfig.saas.vite.json',
  desktop: './tsconfig.desktop.vite.json',
};

export default defineConfig(({ mode }) => {

  // Load env file based on `mode` in the current working directory.
  // Set the third parameter to '' to load all env regardless of the
  // `VITE_` prefix.
  const env = loadEnv(mode, process.cwd(), '')

  // Resolve the effective build mode.
  // MUC: only the MIT-licensed core layer exists in this fork, so core is the only default.
  const effectiveMode: BuildMode = (VALID_MODES as readonly string[]).includes(mode)
    ? (mode as BuildMode)
    : 'core';

  const tsconfigProject = TSCONFIG_MAP[effectiveMode];

  return {
    plugins: [
      react(),
      tsconfigPaths({
        projects: [tsconfigProject],
      }),
      viteStaticCopy({
        targets: [
          {
            //provides static pdfium so embedpdf can run without cdn
            src: 'node_modules/@embedpdf/pdfium/dist/pdfium.wasm',
            dest: 'pdfium'
          }
          // MUC: jscanify/OpenCV (mobile scanner, ~9 MB) are not shipped; the feature is off
        ]
      })
    ],
    server: {
      // MUC: dev server is reachable from this laptop only
      host: '127.0.0.1',
      // make sure this port matches the devUrl port in tauri.conf.json file
      port: 5173,
      // Tauri expects a fixed port, fail if that port is not available
      strictPort: true,
      watch: {
        // tell vite to ignore watching `src-tauri`
        ignored: ['**/src-tauri/**'],
      },
      // Only use proxy in web mode - Tauri handles backend connections directly
      proxy: effectiveMode === 'desktop' ? undefined : {
        '/api': {
          target: 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
          xfwd: true,
        },
        // MUC: files the engine ships (e.g. the Split page-divider sheet)
        '/files': {
          target: 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
        },
        // MUC: Settings > About reads the backend's third-party licence list
        '/3rdPartyLicenses.json': {
          target: 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
        },
        '/oauth2': {
          target: 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
          xfwd: true,
        },
        '/saml2': {
          target: 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
          xfwd: true,
        },
        '/login/oauth2': {
          target: 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
          xfwd: true,
        },
        '/login/saml2': {
          target: 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
          xfwd: true,
        },
        '/swagger-ui': {
          target: 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
          xfwd: true,
        },
        '/v1/api-docs': {
          target: 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
          xfwd: true,
        },
      },
    },
    base: env.RUN_SUBPATH ? `/${env.RUN_SUBPATH}` : './',
  };
});
