// MUC: the app is shown as "MUC PDF Editor". Every translated string (all languages, and the inline
// defaults passed to t()) goes through this, so upstream text needs no per-file edits.
// The Stirling-PDF attribution in Settings > About is plain text and is not rewritten.
export const MUC_APP_NAME = 'MUC PDF Editor';

export function mucBrand(text: string): string {
  return text.replace(/Stirling[\s-]?PDF/g, MUC_APP_NAME).replace(/\bStirling\b/g, MUC_APP_NAME);
}
