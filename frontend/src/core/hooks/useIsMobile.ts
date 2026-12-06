import { useMediaQuery } from '@mantine/hooks';

/**
 * Custom hook to detect mobile viewport
 * Uses a consistent breakpoint across the application
 */
export const useIsMobile = (): boolean => {
  // MUC: 768px, not 1024px: desktop windows go down to 800px wide and keep the desktop layout,
  // with a foldable tool panel instead of the swipe layout
  return useMediaQuery('(max-width: 768px)') ?? false;
};

/**
 * Custom hook to detect phone-sized viewport (≤768px)
 * Use for layouts that need a more compact single-column arrangement
 */
export const useIsPhone = (): boolean => {
  return useMediaQuery('(max-width: 768px)') ?? false;
};
