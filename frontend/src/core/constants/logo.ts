import type { LogoVariant } from '@app/services/preferencesService';

export const LOGO_FOLDER_BY_VARIANT: Record<LogoVariant, string> = {
  // MUC: both variants use the MUC logo set (file names kept so the upstream hooks work)
  modern: 'muc-logo',
  classic: 'muc-logo',
};

export const ensureLogoVariant = (value?: string | null): LogoVariant => {
  return value === 'classic' ? 'classic' : 'modern';
};

export const getLogoFolder = (variant?: LogoVariant | null): string => {
  return LOGO_FOLDER_BY_VARIANT[ensureLogoVariant(variant)];
};

