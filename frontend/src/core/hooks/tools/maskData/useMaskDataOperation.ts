import { useTranslation } from 'react-i18next';
import { ToolType, useToolOperation } from '@app/hooks/tools/shared/useToolOperation';
import { createStandardErrorHandler } from '@app/utils/toolErrorHandler';
import { MaskDataParameters, defaultParameters } from '@app/hooks/tools/maskData/useMaskDataParameters';

// MUC: the same form for the masking run, the review scan and automation
export const buildMaskDataFormData = (parameters: MaskDataParameters, file: File): FormData => {
  const formData = new FormData();
  formData.append('fileInput', file);
  formData.append('dataTypes', parameters.dataTypes.join(','));
  formData.append('clientNames', parameters.clientNames ?? '');
  formData.append('customTerms', parameters.customTerms ?? '');
  formData.append('excludeValues', (parameters.excludeValues ?? []).join('\n'));
  formData.append('maskStyle', parameters.maskStyle ?? 'box');
  formData.append('convertPDFToImage', String(parameters.convertPDFToImage ?? false));
  return formData;
};

export const maskDataOperationConfig = {
  toolType: ToolType.singleFile,
  buildFormData: buildMaskDataFormData,
  operationType: 'maskData',
  endpoint: '/api/v1/security/mask-pdf',
  multiFileEndpoint: false,
  defaultParameters,
} as const;

export const useMaskDataOperation = () => {
  const { t } = useTranslation();

  return useToolOperation<MaskDataParameters>({
    ...maskDataOperationConfig,
    getErrorMessage: createStandardErrorHandler(t('maskData.error.failed', 'An error occurred while masking the PDF.')),
  });
};
