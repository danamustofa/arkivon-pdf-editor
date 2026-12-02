// MUC: functions of the desktop app (desktop/preload.js); absent in a browser
declare global {
  interface Window {
    mucDesktop?: {
      getWindowSize: () => Promise<string | null>;
      setWindowSize: (size: string) => Promise<string | null>;
      // Windows administrator prompt; true when an administrator approved
      unlockLicences: () => Promise<boolean>;
      // Arkivon subscription licence (desktop/license.js); null when the page is not the app page
      activateLicense: (key: string) => Promise<{ ok: boolean; error?: string } | null>;
      refreshLicense: () => Promise<{ ok: boolean; error?: string } | null>;
      deactivateLicense: () => Promise<{ ok: boolean; error?: string } | null>;
    };
  }
}

export {};
