import { BaseParameters } from '@app/types/parameters';
import { useBaseParameters, BaseParametersHook } from '@app/hooks/tools/shared/useBaseParameters';

// MUC: Mask Data. Data types the engine can find (MaskDataDetector.DataType ids)
export const MASK_DATA_TYPES = [
  'nik',
  'npwp',
  'nitku',
  'fakturPajak',
  'nopPbb',
  'ntpn',
  'kodeBilling',
  'nib',
  'rekening',
  'email',
  'phone',
  'company',
  'person',
] as const;

export type MaskDataType = (typeof MASK_DATA_TYPES)[number];
export type MaskStyle = 'box' | 'label' | 'partial';

export interface MaskDataParameters extends BaseParameters {
  dataTypes: MaskDataType[];
  clientNames: string; // typed for this run only, never saved
  customTerms: string;
  excludeValues: string[]; // found values unticked in the review
  maskStyle: MaskStyle;
  convertPDFToImage: boolean;
}

export const defaultParameters: MaskDataParameters = {
  dataTypes: [...MASK_DATA_TYPES],
  clientNames: '',
  customTerms: '',
  excludeValues: [],
  maskStyle: 'box',
  convertPDFToImage: false,
};

export type MaskDataParametersHook = BaseParametersHook<MaskDataParameters>;

export const useMaskDataParameters = (): MaskDataParametersHook => {
  return useBaseParameters({
    defaultParameters,
    endpointName: 'mask-pdf',
    validateFn: (p) => p.dataTypes.length > 0 || p.clientNames.trim() !== '' || p.customTerms.trim() !== '',
  });
};
