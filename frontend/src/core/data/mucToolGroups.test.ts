import { describe, expect, test } from 'vitest';
import type { TFunction } from 'i18next';
import type { ToolId } from '@app/types/toolId';
import { groupToolsByTask, MUC_OTHER_GROUP_ID, MUC_TOOL_GROUPS } from '@app/data/mucToolGroups';

const t = ((_key: string, fallback: string) => fallback) as unknown as TFunction;

describe('groupToolsByTask', () => {
  test('keeps group order, drops empty groups and puts unknown tools under More tools', () => {
    const ids = ['compress', 'merge', 'devApi', 'redact'] as ToolId[];
    const groups = groupToolsByTask(ids, (id) => id, t);

    expect(groups.map((g) => g.id)).toEqual(['organize', 'optimize', 'protect', MUC_OTHER_GROUP_ID]);
    expect(groups.flatMap((g) => g.items).sort()).toEqual([...ids].sort());
    expect(groups[0].label).toBe('Organise pages');
  });

  test('no tool is listed in two groups', () => {
    const all = MUC_TOOL_GROUPS.flatMap((g) => g.tools);
    expect(new Set(all).size).toBe(all.length);
  });
});
