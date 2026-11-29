// MUC: tools removed from the internal build. Mirrors EndpointConfiguration.MUC_REMOVED_ENDPOINTS
// in the engine (which refuses them with 403). Knowing them here hides those tools from the very
// first render, before the engine's endpoint status has arrived.
export const MUC_REMOVED_ENDPOINTS: ReadonlySet<string> = new Set([
  'file-to-pdf',
  'pdf-to-word',
  'pdf-to-presentation',
  'pdf-to-rtf',
  'pdf-to-html',
  'pdf-to-xml',
  'pdf-to-pdfa',
  'html-to-pdf',
  'url-to-pdf',
  'markdown-to-pdf',
  'eml-to-pdf',
  'pdf-to-epub',
  'timestamp-pdf',
  'show-javascript',
  'dev-api-docs',
  'dev-folder-scanning-docs',
  'dev-sso-guide-docs',
  'dev-airgapped-docs',
]);

/** A tool is removed when it needs endpoints and every one of them is removed. */
export function isRemovedInMuc(endpoints: readonly string[] | undefined): boolean {
  return !!endpoints && endpoints.length > 0 && endpoints.every((e) => MUC_REMOVED_ENDPOINTS.has(e));
}
