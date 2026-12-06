import { useMemo, useRef } from "react";
import { Box, Stack } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { ToolRegistryEntry } from "@app/data/toolsTaxonomy";
import "@app/components/tools/toolPicker/ToolPicker.css";
import { useToolSections } from "@app/hooks/useToolSections";
import type { SubcategoryGroup } from "@app/hooks/useToolSections";
import { useFavoriteToolItems } from "@app/hooks/tools/useFavoriteToolItems";
import NoToolsFound from "@app/components/tools/shared/NoToolsFound";
import { renderToolButtons } from "@app/components/tools/shared/renderToolButtons";
import ToolButton from "@app/components/tools/toolPicker/ToolButton";
import { useToolWorkflow } from "@app/contexts/ToolWorkflowContext";
import { ToolId } from "@app/types/toolId";
import { groupToolsByTask } from "@app/data/mucToolGroups";
import { ToolPickerFooterExtensions } from "@app/components/tools/toolPicker/ToolPickerFooterExtensions";

interface ToolPickerProps {
  selectedToolKey: string | null;
  onSelect: (id: string) => void;
  filteredTools: Array<{ item: [ToolId, ToolRegistryEntry]; matchedText?: string }>;
  isSearching?: boolean;
}

const ToolPicker = ({ selectedToolKey, onSelect, filteredTools, isSearching = false }: ToolPickerProps) => {
  const { t } = useTranslation();

  const scrollableRef = useRef<HTMLDivElement>(null);

  const { sections: visibleSections } = useToolSections(filteredTools);
  const { favoriteTools, toolRegistry } = useToolWorkflow();

  const favoriteToolItems = useFavoriteToolItems(favoriteTools, toolRegistry);

  const quickSection = useMemo(
    () => visibleSections.find(s => s.key === 'quick'),
    [visibleSections]
  );

  const recommendedItems = useMemo(() => {
    if (!quickSection) return [] as Array<{ id: string; tool: ToolRegistryEntry }>;
    const items: Array<{ id: string; tool: ToolRegistryEntry }> = [];
    quickSection.subcategories.forEach((sc: SubcategoryGroup) => sc.tools.forEach((toolEntry) => items.push(toolEntry)));
    return items;
  }, [quickSection]);

  const allSection = useMemo(
    () => visibleSections.find(s => s.key === 'all'),
    [visibleSections]
  );

  // MUC: the rest of the tools grouped by task instead of Stirling's subcategories
  const taskGroups = useMemo(() => {
    if (!allSection) return [];
    const entries: Array<{ id: string; tool: ToolRegistryEntry }> = [];
    allSection.subcategories.forEach((sc: SubcategoryGroup) => sc.tools.forEach((e) => entries.push(e)));
    return groupToolsByTask(entries, (e) => e.id as ToolId, t);
  }, [allSection, t]);

  // Build flat list by subcategory for search mode
  const emptyFilteredTools: ToolPickerProps['filteredTools'] = [];
  const effectiveFilteredForSearch: ToolPickerProps['filteredTools'] = isSearching ? filteredTools : emptyFilteredTools;
  const { searchGroups } = useToolSections(effectiveFilteredForSearch);

  return (
    <Box
      h="100%"
      style={{
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-toolbar)"
      }}
    >
      <Box
        ref={scrollableRef}
        style={{
          flex: 1,
          overflowY: "auto",
          overflowX: "hidden",
          minHeight: 0,
          height: "100%",
          marginTop: -2
        }}
        className="tool-picker-scrollable"
      >
        {isSearching ? (
          <Stack p="sm" gap="xs">
            {searchGroups.length === 0 ? (
              <NoToolsFound />
            ) : (
                      searchGroups.map(group => renderToolButtons(t, group, selectedToolKey, onSelect, true, false, filteredTools, true))
            )}
          </Stack>
        ) : (
          <>
        {/* Flat list: favorites and recommended first, then all subcategories */}
        <Stack p="sm" gap="xs">
          {favoriteToolItems.length > 0 && (
            <Box w="100%">
              <div className="muc-picker__heading">
                {t('toolPanel.fullscreen.favorites', 'Favourites')}
              </div>
              <div>
                {favoriteToolItems.map(({ id, tool }) => (
                  <ToolButton
                    key={`fav-${id}`}
                    id={id}
                    tool={tool}
                    isSelected={selectedToolKey === id}
                    onSelect={onSelect}
                    hasStars
                  />
                ))}
              </div>
            </Box>
          )}
          {recommendedItems.length > 0 && (
            <Box w="100%">
              <div className="muc-picker__heading">
                {t('toolPanel.fullscreen.recommended', 'Recommended')}
              </div>
              <div>
                {recommendedItems.map(({ id, tool }) => (
                  <ToolButton
                    key={`rec-${id}`}
                    id={id as ToolId}
                    tool={tool}
                    isSelected={selectedToolKey === id}
                    onSelect={onSelect}
                    hasStars
                  />
                ))}
              </div>
            </Box>
          )}
          {taskGroups.map((group) => (
            <Box key={group.id} w="100%">
              <div className="muc-picker__heading">{group.label}</div>
              <div>
                {group.items.map(({ id, tool }) => (
                  <ToolButton
                    key={`${group.id}-${id}`}
                    id={id as ToolId}
                    tool={tool}
                    isSelected={selectedToolKey === id}
                    onSelect={onSelect}
                    hasStars
                  />
                ))}
              </div>
            </Box>
          ))}
        </Stack>

        {!quickSection && !allSection && <NoToolsFound />}

        {/* bottom spacer to allow scrolling past the last row */}
        <div aria-hidden style={{ height: 200 }} />
          </>
        )}
      </Box>
      <ToolPickerFooterExtensions />
    </Box>
  );
};

export default ToolPicker;
