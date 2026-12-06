import type { StepType } from '@reactour/tour';
import type { TFunction } from 'i18next';
import { belowTarget } from '@app/components/onboarding/tourPosition';

async function waitForElement(selector: string, timeoutMs = 7000, intervalMs = 100): Promise<void> {
  if (typeof document === 'undefined') return;
  const start = Date.now();
  // Immediate hit
  if (document.querySelector(selector)) return;

  return new Promise((resolve) => {
    const check = () => {
      if (document.querySelector(selector) || Date.now() - start >= timeoutMs) {
        resolve();
        return;
      }
      setTimeout(check, intervalMs);
    };
    check();
  });
}

async function waitForHighlightable(selector: string, timeoutMs = 7000, intervalMs = 500): Promise<void> {
  if (typeof document === 'undefined') return;
  const start = Date.now();

  return new Promise((resolve) => {
    const check = () => {
      const el = document.querySelector<HTMLElement>(selector);
      const isVisible = !!el && el.getClientRects().length > 0;
      if (isVisible || Date.now() - start >= timeoutMs) {
        // Nudge Reactour to recalc positions in case layout shifted
        window.dispatchEvent(new Event('resize'));
        requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        resolve();
        return;
      }
      setTimeout(check, intervalMs);
    };
    check();
  });
}

export enum WhatsNewTourStep {
  QUICK_ACCESS,
  LEFT_PANEL,
  FILE_UPLOAD,
  RIGHT_RAIL,
  TOP_BAR,
  PAGE_EDITOR_VIEW,
  ACTIVE_FILES_VIEW,
  WRAP_UP,
}

interface WhatsNewStepActions {
  saveWorkbenchState: () => void;
  closeFilesModal: () => void;
  backToAllTools: () => void;
  openFilesModal: () => void;
  loadSampleFile: () => Promise<void> | void;
  switchToViewer: () => void;
  switchToPageEditor: () => void;
  switchToActiveFiles: () => void;
  selectFirstFile: () => void;
}

interface CreateWhatsNewStepsConfigArgs {
  t: TFunction;
  actions: WhatsNewStepActions;
}

export function createWhatsNewStepsConfig({ t, actions }: CreateWhatsNewStepsConfigArgs): Record<WhatsNewTourStep, StepType> {
  const {
    saveWorkbenchState,
    closeFilesModal,
    backToAllTools,
    openFilesModal,
    loadSampleFile,
    switchToViewer,
    switchToPageEditor,
    switchToActiveFiles,
    selectFirstFile,
  } = actions;

  return {
    [WhatsNewTourStep.QUICK_ACCESS]: {
      selector: '[data-tour="quick-access-bar"]',
      content: t(
        'onboarding.whatsNew.quickAccess',
        'Start at the <strong>top bar</strong> to open files, switch to Reader or Automate, and replay the tours.'
      ),
      position: belowTarget,
      padding: 10,
      action: () => {
        saveWorkbenchState();
        closeFilesModal();
        backToAllTools();
      },
    },
    [WhatsNewTourStep.LEFT_PANEL]: {
      selector: '[data-tour="tool-panel"]',
      content: t(
        'onboarding.whatsNew.leftPanel',
        'The <strong>Tools</strong> panel on the right lists everything you can do. Search it, or open All tools to see every tool.'
      ),
      position: 'center',
      padding: 0,
    },
    [WhatsNewTourStep.FILE_UPLOAD]: {
      selector: '[data-tour="files-button"]',
      content: t(
        'onboarding.whatsNew.fileUpload',
        'Use <strong>Open</strong> to upload or pick a recent PDF. We will load a sample so you can see the workspace.'
      ),
      position: belowTarget,
      padding: 10,
      action: async () => {
        openFilesModal();
        await waitForElement('[data-tour="file-sources"]', 5000, 100);
      },
      actionAfter: async () => {
        await Promise.resolve(loadSampleFile());
        closeFilesModal();
        switchToViewer();
        // wait for file render and top controls to mount
        await waitForElement('[data-tour="view-switcher"]', 7000, 100);
        await waitForHighlightable('[data-tour="view-switcher"]', 7000, 500);
      },
    },
    [WhatsNewTourStep.RIGHT_RAIL]: {
      selector: '[data-tour="right-rail-controls"]',
      highlightedSelectors: ['[data-tour="right-rail-controls"]', '[data-tour="right-rail-settings"]'],
      content: t(
        'onboarding.whatsNew.rightRail',
        'The <strong>toolbar</strong> above the document holds quick actions to select files, change the language, and download results.'
      ),
      position: belowTarget,
      padding: 10,
      action: async () => {
        await waitForElement('[data-tour="right-rail-controls"]', 7000, 100);
        selectFirstFile();
      },
    },
    [WhatsNewTourStep.TOP_BAR]: {
      selector: '[data-tour="view-switcher"]',
      content: t(
        'onboarding.whatsNew.topBar',
        'These tabs switch between <strong>View</strong>, <strong>Pages</strong>, and <strong>Files</strong>.'
      ),
      position: belowTarget,
      padding: 8,
      // Ensure the switcher has mounted before this step renders
      action: async () => {
        switchToViewer();
        await waitForElement('[data-tour="view-switcher"]', 7000, 100);
        await waitForHighlightable('[data-tour="view-switcher"]', 7000, 500);
      },
    },
    [WhatsNewTourStep.PAGE_EDITOR_VIEW]: {
      selector: '[data-tour="view-switcher"]',
      content: t(
        'onboarding.whatsNew.pageEditorView',
        'Switch to Pages to reorder, rotate, or delete pages.'
      ),
      position: belowTarget,
      padding: 8,
      action: async () => {
        switchToPageEditor();
        await waitForElement('[data-tour="view-switcher"]', 7000, 100);
        await waitForHighlightable('[data-tour="view-switcher"]', 7000, 500);
      },
    },
    [WhatsNewTourStep.ACTIVE_FILES_VIEW]: {
      selector: '[data-tour="view-switcher"]',
      content: t(
        'onboarding.whatsNew.activeFilesView',
        'Use Files to see everything you have open and pick what to work on.'
      ),
      position: belowTarget,
      padding: 8,
      action: async () => {
        switchToActiveFiles();
        await waitForElement('[data-tour="view-switcher"]', 7000, 100);
        await waitForHighlightable('[data-tour="view-switcher"]', 7000, 500);
      },
    },
    [WhatsNewTourStep.WRAP_UP]: {
      selector: '[data-tour="help-button"]',
      content: t(
        'onboarding.whatsNew.wrapUp',
        "That's the layout. Open the <strong>Tours</strong> menu anytime to replay this tour or the Tools tour."
      ),
      position: belowTarget,
      padding: 10,
    },
  };
}

