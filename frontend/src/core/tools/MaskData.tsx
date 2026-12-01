import { useTranslation } from "react-i18next";
import { createToolFlow } from "@app/components/tools/shared/createToolFlow";
import MaskDataSettings from "@app/components/tools/maskData/MaskDataSettings";
import MaskDataReview from "@app/components/tools/maskData/MaskDataReview";
import { useMaskDataParameters } from "@app/hooks/tools/maskData/useMaskDataParameters";
import { useMaskDataOperation } from "@app/hooks/tools/maskData/useMaskDataOperation";
import { useBaseTool } from "@app/hooks/tools/shared/useBaseTool";
import { BaseToolProps, ToolComponent } from "@app/types/tool";

// MUC: Mask Data. Finds and masks confidential client data (NIK, NPWP, tax numbers, client names).
const MaskData = (props: BaseToolProps) => {
  const { t } = useTranslation();

  const base = useBaseTool("maskData", useMaskDataParameters, useMaskDataOperation, props);

  return createToolFlow({
    files: {
      selectedFiles: base.selectedFiles,
      isCollapsed: base.hasResults,
    },
    steps: [
      {
        title: t("maskData.steps.settings", "Settings"),
        isCollapsed: base.settingsCollapsed,
        onCollapsedClick: base.settingsCollapsed ? base.handleSettingsReset : undefined,
        content: (
          <MaskDataSettings
            parameters={base.params.parameters}
            onParameterChange={base.params.updateParameter}
            disabled={base.endpointLoading}
          />
        ),
      },
      {
        title: t("maskData.steps.review", "Review"),
        isCollapsed: base.settingsCollapsed,
        content: (
          <MaskDataReview
            file={base.selectedFiles[0]}
            fileCount={base.selectedFiles.length}
            parameters={base.params.parameters}
            onExcludeChange={(values) => base.params.updateParameter("excludeValues", values)}
            disabled={base.endpointLoading}
          />
        ),
      },
    ],
    executeButton: {
      text: t("maskData.submit", "Mask data"),
      isVisible: !base.hasResults,
      loadingText: t("loading"),
      onClick: base.handleExecute,
      endpointEnabled: base.endpointEnabled,
      paramsValid: base.params.validateParameters(),
    },
    review: {
      isVisible: base.hasResults,
      operation: base.operation,
      title: t("maskData.results", "Masked files"),
      onFileClick: base.handleThumbnailClick,
      onUndo: base.handleUndo,
    },
  });
};

// Static method to get the operation hook for automation
MaskData.tool = () => useMaskDataOperation;

export default MaskData as ToolComponent;
