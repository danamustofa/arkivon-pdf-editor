import { useSyncExternalStore } from 'react';
import apiClient from '@app/services/apiClient';

// Arkivon: licence status as the engine sees it (ArkivonLicense.java). One shared copy for the
// whole page, re-read every minute and after every change made in Settings > Licence.
export interface ArkivonLicenseStatus {
  status: 'none' | 'active' | 'lease_expired' | 'expired' | 'invalid';
  toolsAllowed: boolean;
  enforced: boolean;
  plan: string | null;
  subEnd: number | null;
  exp: number | null;
  deviceId: string;
}

let current: ArkivonLicenseStatus | null = null;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

export async function reloadLicenseStatus(): Promise<void> {
  try {
    const res = await apiClient.get<ArkivonLicenseStatus>('/api/v1/arkivon/license', { suppressErrorToast: true });
    current = res.data;
  } catch {
    // engine not reachable: keep the last known status
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    void reloadLicenseStatus();
    timer = setInterval(reloadLicenseStatus, 60_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) clearInterval(timer);
  };
}

/** null while loading; tools stay usable until the engine says otherwise. */
export function useArkivonLicense(): ArkivonLicenseStatus | null {
  return useSyncExternalStore(subscribe, () => current);
}
