import type { LogoVariant } from '@app/services/preferencesService';

export const LOGO_FOLDER_BY_VARIANT: Record<LogoVariant, string> = {
  // both variants use the Arkivon logo set (file names kept so the upstream hooks work)
  modern: 'arkivon-logo',
  classic: 'arkivon-logo',
};

export const ensureLogoVariant = (value?: string | null): LogoVariant => {
  return value === 'classic' ? 'classic' : 'modern';
};

export const getLogoFolder = (variant?: LogoVariant | null): string => {
  return LOGO_FOLDER_BY_VARIANT[ensureLogoVariant(variant)];
};

