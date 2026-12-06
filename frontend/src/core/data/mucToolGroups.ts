import type { TFunction } from 'i18next';
import type { ToolId } from '@app/types/toolId';

/**
 * MUC: tools grouped by what the user wants to do, for the tool list and the All tools page.
 * Display only: the registry, tool IDs and URLs are unchanged. A tool missing from every group
 * still shows up, under "More tools", so nothing can disappear from the lists.
 */
export interface MucToolGroup {
  id: string;
  label: string;
  hint: string;
  tools: readonly ToolId[];
}

export const MUC_TOOL_GROUPS: readonly MucToolGroup[] = [
  {
    id: 'organize',
    label: 'Organise pages',
    hint: 'Change which pages are in the file and how they sit',
    tools: ['merge', 'split', 'rotate', 'reorganizePages', 'removePages', 'removeBlanks', 'extractPages', 'crop',
      'scalePages', 'addPageNumbers', 'pageLayout', 'bookletImposition', 'pdfToSinglePage', 'scannerImageSplit', 'multiTool'],
  },
  {
    id: 'convert',
    label: 'Convert and OCR',
    hint: 'Turn files into other formats or make scans searchable',
    tools: ['convert', 'ocr'],
  },
  {
    id: 'optimize',
    label: 'Optimise and repair',
    hint: 'Make files smaller, fix them or adjust how they look',
    tools: ['compress', 'repair', 'flatten', 'adjustContrast', 'replaceColor', 'scannerEffect'],
  },
  {
    id: 'protect',
    label: 'Protect',
    hint: 'Control who can open, copy or read the content',
    tools: ['maskData', 'redact', 'addPassword', 'removePassword', 'changePermissions', 'sanitize', 'unlockPDFForms'],
  },
  {
    id: 'sign',
    label: 'Sign and verify',
    hint: 'Add signatures and check the ones already there',
    tools: ['sign', 'certSign', 'removeCertSign', 'validateSignature', 'timestampPdf'],
  },
  {
    id: 'edit',
    label: 'Edit and add',
    hint: 'Change text, add marks or take content out',
    tools: ['pdfTextEditor', 'addText', 'addImage', 'annotate', 'formFill', 'watermark', 'addStamp', 'addAttachments',
      'editTableOfContents', 'changeMetadata', 'overlayPdfs', 'removeAnnotations', 'removeImage', 'extractImages'],
  },
  {
    id: 'inspect',
    label: 'Inspect',
    hint: 'Read, compare and look inside documents',
    tools: ['compare', 'getPdfInfo', 'showJS', 'read'],
  },
  {
    id: 'automate',
    label: 'Automate',
    hint: 'Run several tools in one go',
    tools: ['automate', 'autoRename'],
  },
];

export const MUC_OTHER_GROUP_ID = 'more';

export interface GroupedTools<T> {
  id: string;
  label: string;
  hint: string;
  items: T[];
}

/** Splits items into the MUC groups, keeping group order; empty groups are left out. */
export function groupToolsByTask<T>(
  items: readonly T[],
  getId: (item: T) => ToolId,
  t: TFunction,
): GroupedTools<T>[] {
  const byId = new Map(items.map((item) => [getId(item), item] as const));
  const placed = new Set<ToolId>();
  const groups: GroupedTools<T>[] = [];

  for (const group of MUC_TOOL_GROUPS) {
    const groupItems: T[] = [];
    for (const id of group.tools) {
      const item = byId.get(id);
      if (item !== undefined && !placed.has(id)) {
        groupItems.push(item);
        placed.add(id);
      }
    }
    if (groupItems.length > 0) {
      groups.push({
        id: group.id,
        label: t(`toolGroups.${group.id}.label`, group.label),
        hint: t(`toolGroups.${group.id}.hint`, group.hint),
        items: groupItems,
      });
    }
  }

  const rest = items.filter((item) => !placed.has(getId(item)));
  if (rest.length > 0) {
    groups.push({
      id: MUC_OTHER_GROUP_ID,
      label: t('toolGroups.more.label', 'More tools'),
      hint: t('toolGroups.more.hint', 'Everything else'),
      items: rest,
    });
  }
  return groups;
}
