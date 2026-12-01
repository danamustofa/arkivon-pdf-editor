// MUC: functions of the desktop app (desktop/preload.js); absent in a browser
declare global {
  interface Window {
    mucDesktop?: {
      getWindowSize: () => Promise<string | null>;
      setWindowSize: (size: string) => Promise<string | null>;
      // Windows administrator prompt; true when an administrator approved
      unlockLicences: () => Promise<boolean>;
    };
  }
}

export {};
