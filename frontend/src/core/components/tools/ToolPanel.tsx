import { useEffect } from 'react';
import { useToolWorkflow } from '@app/contexts/ToolWorkflowContext';
import ToolPicker from '@app/components/tools/ToolPicker';
import SearchResults from '@app/components/tools/SearchResults';
import ToolRenderer from '@app/components/tools/ToolRenderer';
import ToolSearch from '@app/components/tools/toolPicker/ToolSearch';
import { useSidebarContext } from "@app/contexts/SidebarContext";
import { ActionIcon } from '@mantine/core';
import LocalIcon from '@app/components/shared/LocalIcon';
import { ToolId } from '@app/types/toolId';
import { useIsMobile } from '@app/hooks/useIsMobile';
import { useTranslation } from 'react-i18next';
import { Tooltip } from '@app/components/shared/Tooltip';
import { requestOpenAllTools } from '@app/constants/events';
import ReadOnlyNotice from '@app/components/shared/ReadOnlyNotice';
import '@app/components/tools/ToolPanel.css';

/**
 * MUC: the inspector on the right of the document. Without a tool it lists the tools; with one it
 * shows the tool's header and form. Stirling's fullscreen tool grid is replaced by the All tools
 * page (AllToolsOverlay), opened from the expand button here, the top bar or Ctrl+K.
 */
export default function ToolPanel() {
  const { t } = useTranslation();
  const { sidebarRefs } = useSidebarContext();
  const { toolPanelRef } = sidebarRefs;
  const isMobile = useIsMobile();

  const {
    leftPanelView,
    isPanelVisible,
    searchQuery,
    filteredTools,
    toolRegistry,
    setSearchQuery,
    selectedToolKey,
    selectedTool,
    handleBackToTools,
    handleToolSelect,
    setPreviewFile,
    setSidebarsVisible,
  } = useToolWorkflow();

  // a tool chosen while the panel is folded away (All tools, Ctrl+K, a link) opens it again
  useEffect(() => {
    if (selectedToolKey) setSidebarsVisible(true);
  }, [selectedToolKey, setSidebarsVisible]);

  const computedWidth = () => {
    if (isMobile) {
      return '100%';
    }

    if (!isPanelVisible) {
      return '0';
    }

    return 'var(--muc-ui-inspector-w)';
  };

  const showToolList = leftPanelView === 'toolPicker' || searchQuery.trim().length > 0;
  const allToolsLabel = t('toolGroups.page.title', 'All tools');

  return (
    <div
      ref={toolPanelRef}
      data-sidebar="tool-panel"
      data-tour="tool-panel"
      data-open={isPanelVisible ? 'true' : 'false'}
      className={`tool-panel flex flex-col overflow-hidden bg-[var(--bg-toolbar)] border-l border-[var(--border-default)] transition-all duration-300 ease-out ${isMobile ? 'h-full border-l-0' : 'h-full'}`}
      style={{
        width: computedWidth(),
        padding: '0'
      }}
    >
      <div
        style={{
          opacity: isMobile || isPanelVisible ? 1 : 0,
          transition: 'opacity 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
          height: '100%',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {showToolList && (
          <div className="tool-panel__search-row muc-inspector__search">
            <ToolSearch
              value={searchQuery}
              onChange={setSearchQuery}
              toolRegistry={toolRegistry}
              mode="filter"
            />
            {!isMobile && (
              <Tooltip content={allToolsLabel} position="bottom" arrow={true} openOnFocus={false}>
                <ActionIcon
                  variant="subtle"
                  radius="md"
                  size="lg"
                  onClick={requestOpenAllTools}
                  aria-label={allToolsLabel}
                  className="tool-panel__mode-toggle"
                >
                  <LocalIcon icon="lucide:maximize-2" width="1.05rem" height="1.05rem" />
                </ActionIcon>
              </Tooltip>
            )}
          </div>
        )}
        <ReadOnlyNotice />

        {searchQuery.trim().length > 0 ? (
          <div className="flex-1 flex flex-col overflow-y-auto">
            <SearchResults
              filteredTools={filteredTools}
              onSelect={(id) => handleToolSelect(id as ToolId)}
              searchQuery={searchQuery}
            />
          </div>
        ) : leftPanelView === 'toolPicker' ? (
          <div className="flex-1 flex flex-col overflow-auto">
            <ToolPicker
              selectedToolKey={selectedToolKey}
              onSelect={(id) => handleToolSelect(id as ToolId)}
              filteredTools={filteredTools}
              isSearching={false}
            />
          </div>
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden">
            {selectedTool && (
              <div className="muc-inspector__head">
                <button
                  type="button"
                  className="muc-inspector__back"
                  onClick={handleBackToTools}
                >
                  <LocalIcon icon="lucide:chevron-left" width="0.9rem" height="0.9rem" />
                  {t('toolPanel.backToTools', 'All tools')}
                </button>
                <div className="muc-inspector__title">
                  <span className="muc-inspector__icon" aria-hidden="true">{selectedTool.icon}</span>
                  <h2>{selectedTool.name}</h2>
                </div>
                {selectedTool.description && (
                  <p className="muc-inspector__desc">{selectedTool.description}</p>
                )}
              </div>
            )}
            {/* MUC: a plain scroller (not ScrollArea) so the run button can stick to its bottom */}
            <div className="flex-1 min-h-0 muc-inspector__body" style={{ overflow: 'auto' }}>
              {selectedToolKey ? (
                <ToolRenderer
                  selectedToolKey={selectedToolKey}
                  onPreviewFile={setPreviewFile}
                />
              ) : (
                <div className="tool-panel__placeholder">
                  {t('toolPanel.placeholder', 'Choose a tool to get started')}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
