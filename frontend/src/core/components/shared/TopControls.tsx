import React, { useState, useCallback } from "react";
import { Loader } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { WorkbenchType, isValidWorkbench } from '@app/types/workbench';
import { PageEditorFileDropdown } from '@app/components/shared/PageEditorFileDropdown';
import type { CustomWorkbenchViewInstance } from '@app/contexts/ToolWorkflowContext';
import { usePageEditorDropdownState } from '@app/components/pageEditor/hooks/usePageEditorDropdownState';
import { FileId } from '@app/types/file';
import LocalIcon from '@app/components/shared/LocalIcon';
import { PrivateContent } from '@app/components/shared/PrivateContent';
import { truncateCenter } from '@app/utils/textUtils';

const pageEditorPillStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.5rem',
  padding: '0 0.75rem',
};

interface TopControlsProps {
  currentView: WorkbenchType;
  setCurrentView: (view: WorkbenchType) => void;
  customViews?: CustomWorkbenchViewInstance[];
  activeFiles?: Array<{ fileId: string; name: string; versionNumber?: number }>;
  currentFileIndex?: number;
  onFileSelect?: (index: number) => void;
  onFileRemove?: (fileId: FileId) => void;
}

/**
 * MUC: workbar controls. Open files as tabs on the left and the View / Pages / Files switch on
 * the right; both are direct children of .muc-workbar so the right rail can sit between them.
 */
const TopControls = ({
  currentView,
  setCurrentView,
  customViews = [],
  activeFiles = [],
  currentFileIndex = 0,
  onFileSelect,
  onFileRemove,
}: TopControlsProps) => {
  const { t } = useTranslation();
  const [switchingTo, setSwitchingTo] = useState<WorkbenchType | null>(null);
  const pageEditorState = usePageEditorDropdownState();

  const handleViewChange = useCallback((view: string) => {
    if (!isValidWorkbench(view) || view === currentView) {
      return;
    }

    const workbench = view;

    // Show immediate feedback
    setSwitchingTo(workbench);

    // Defer the heavy view change to next frame so spinner can render
    requestAnimationFrame(() => {
      // Give the spinner one more frame to show
      requestAnimationFrame(() => {
        setCurrentView(workbench);

        // Clear the loading state after view change completes
        setTimeout(() => setSwitchingTo(null), 300);
      });
    });
  }, [currentView, setCurrentView]);

  const openFile = (index: number) => {
    onFileSelect?.(index);
    if (currentView !== 'viewer') {
      handleViewChange('viewer');
    }
  };

  const views: Array<{ value: string; label: string; icon: React.ReactNode }> = [
    { value: 'viewer', label: t('workbench.view', 'View'), icon: <LocalIcon icon="lucide:file-text" width="1rem" height="1rem" /> },
    { value: 'pageEditor', label: t('workbench.pages', 'Pages'), icon: <LocalIcon icon="lucide:copy" width="1rem" height="1rem" /> },
    { value: 'fileEditor', label: t('workbench.files', 'Files'), icon: <LocalIcon icon="lucide:folder" width="1rem" height="1rem" /> },
    ...customViews
      .filter((view) => view.data != null)
      .map((view) => ({
        value: view.workbenchId,
        label: view.label,
        icon: view.icon || <LocalIcon icon="lucide:file" width="1rem" height="1rem" />,
      })),
  ];

  const showPageEditorFiles = currentView === 'pageEditor' && pageEditorState.totalCount > 0;

  return (
    <>
      <div className="muc-workbar__files">
        {showPageEditorFiles ? (
          <div className="muc-workbar__pagefiles">
            <PageEditorFileDropdown
              files={pageEditorState.files}
              onToggleSelection={pageEditorState.onToggleSelection}
              onReorder={pageEditorState.onReorder}
              switchingTo={switchingTo}
              viewOptionStyle={pageEditorPillStyle}
              fileColorMap={pageEditorState.fileColorMap}
              selectedCount={pageEditorState.selectedCount}
              totalCount={pageEditorState.totalCount}
            />
          </div>
        ) : (
          <div className="muc-filetabs" aria-label={t('workbench.openFiles', 'Open files')}>
            {activeFiles.map((file, index) => {
              const name = file?.name || 'Untitled';
              const isActive = currentView === 'viewer' && index === currentFileIndex;
              return (
                <div key={file.fileId} className="muc-filetab" data-active={isActive ? 'true' : 'false'}>
                  <button
                    type="button"
                    className="muc-filetab__open"
                    onClick={() => openFile(index)}
                    aria-current={isActive ? 'true' : undefined}
                    title={name}
                  >
                    <LocalIcon icon="lucide:file-text" width="0.95rem" height="0.95rem" />
                    <PrivateContent>
                      <span className="muc-filetab__name">{truncateCenter(name, 32)}</span>
                    </PrivateContent>
                    {file.versionNumber && file.versionNumber > 1 && (
                      <span className="muc-filetab__ver">v{file.versionNumber}</span>
                    )}
                  </button>
                  {onFileRemove && (
                    <button
                      type="button"
                      className="muc-filetab__close"
                      onClick={() => onFileRemove(file.fileId as FileId)}
                      aria-label={t('workbench.closeFile', 'Close {{name}}', { name })}
                    >
                      <LocalIcon icon="lucide:x" width="0.85rem" height="0.85rem" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div
        className="muc-segmented muc-segmented--auto muc-viewswitch"
        role="group"
        aria-label={t('workbench.viewSwitcher', 'Workspace view')}
        data-tour="view-switcher"
      >
        {views.map((view) => {
          const isActive = currentView === view.value;
          return (
            <button
              key={view.value}
              type="button"
              className="muc-segmented__option muc-viewswitch__option"
              data-active={isActive ? 'true' : 'false'}
              aria-pressed={isActive}
              onClick={() => handleViewChange(view.value)}
            >
              {switchingTo === view.value ? <Loader size={14} /> : view.icon}
              <span>{view.label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
};

export default TopControls;
