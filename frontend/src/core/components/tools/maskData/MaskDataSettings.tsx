import { Stack, Text, Checkbox, SimpleGrid, Textarea, SegmentedControl, Switch } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  MASK_DATA_TYPES,
  MaskDataParameters,
  MaskDataType,
  MaskStyle,
} from "@app/hooks/tools/maskData/useMaskDataParameters";

interface MaskDataSettingsProps {
  parameters: MaskDataParameters;
  onParameterChange: <K extends keyof MaskDataParameters>(key: K, value: MaskDataParameters[K]) => void;
  disabled?: boolean;
}

// MUC: what to find and how to mask it. Also the step settings in Automate.
const MaskDataSettings = ({ parameters, onParameterChange, disabled = false }: MaskDataSettingsProps) => {
  const { t } = useTranslation();

  const typeLabels: Record<MaskDataType, string> = {
    nik: t("maskData.types.nik", "NIK"),
    npwp: t("maskData.types.npwp", "NPWP"),
    nitku: t("maskData.types.nitku", "NITKU"),
    fakturPajak: t("maskData.types.fakturPajak", "Tax invoice number"),
    nopPbb: t("maskData.types.nopPbb", "NOP PBB"),
    ntpn: t("maskData.types.ntpn", "NTPN"),
    kodeBilling: t("maskData.types.kodeBilling", "Billing code"),
    nib: t("maskData.types.nib", "NIB"),
    rekening: t("maskData.types.rekening", "Bank account number"),
    email: t("maskData.types.email", "Email"),
    phone: t("maskData.types.phone", "Phone number"),
    company: t("maskData.types.company", "Company names"),
    person: t("maskData.types.person", "Person names"),
  };

  const toggleType = (type: MaskDataType, checked: boolean) => {
    const next = checked
      ? MASK_DATA_TYPES.filter((x) => x === type || parameters.dataTypes.includes(x))
      : parameters.dataTypes.filter((x) => x !== type);
    onParameterChange("dataTypes", next);
  };

  return (
    <Stack gap="md">
      <Stack gap={6}>
        <Text size="sm" fw={500}>
          {t("maskData.find", "Data to find")}
        </Text>
        <SimpleGrid cols={2} spacing={6} verticalSpacing={6}>
          {MASK_DATA_TYPES.map((type) => (
            <Checkbox
              key={type}
              size="xs"
              label={typeLabels[type]}
              checked={parameters.dataTypes.includes(type)}
              onChange={(e) => toggleType(type, e.currentTarget.checked)}
              disabled={disabled}
            />
          ))}
        </SimpleGrid>
      </Stack>

      <Textarea
        label={t("maskData.clientNames", "Client names")}
        description={t("maskData.clientNamesDesc", "One per line. Used for this run only, not saved.")}
        placeholder={t("maskData.clientNamesPlaceholder", "PT Contoh Sejahtera")}
        autosize
        minRows={2}
        maxRows={6}
        value={parameters.clientNames}
        onChange={(e) => onParameterChange("clientNames", e.currentTarget.value)}
        disabled={disabled}
      />

      <Textarea
        label={t("maskData.customTerms", "Other text")}
        description={t("maskData.customTermsDesc", "Exact words to mask, one per line.")}
        autosize
        minRows={1}
        maxRows={4}
        value={parameters.customTerms}
        onChange={(e) => onParameterChange("customTerms", e.currentTarget.value)}
        disabled={disabled}
      />

      <Stack gap={6}>
        <Text size="sm" fw={500}>
          {t("maskData.style", "Mask style")}
        </Text>
        <SegmentedControl
          fullWidth
          value={parameters.maskStyle}
          onChange={(v) => onParameterChange("maskStyle", v as MaskStyle)}
          disabled={disabled}
          data={[
            { value: "box", label: t("maskData.styles.box", "Black box") },
            { value: "label", label: t("maskData.styles.label", "Label") },
            { value: "partial", label: t("maskData.styles.partial", "Partial") },
          ]}
        />
        <Text size="xs" c="dimmed">
          {parameters.maskStyle === "label"
            ? t("maskData.styles.labelDesc", "Replaced by a label such as [NPWP-1]. The same value gets the same label.")
            : parameters.maskStyle === "partial"
              ? t("maskData.styles.partialDesc", "Only part stays visible, for example 3175 •••• •••• 0001.")
              : t("maskData.styles.boxDesc", "Covered by a black box. The safest choice.")}
        </Text>
      </Stack>

      <Switch
        label={t("maskData.toImage", "Turn pages into images")}
        description={t("maskData.toImageDesc", "Safest, also for scans. Text can no longer be selected.")}
        checked={parameters.convertPDFToImage}
        onChange={(e) => onParameterChange("convertPDFToImage", e.currentTarget.checked)}
        disabled={disabled}
      />
    </Stack>
  );
};

export default MaskDataSettings;
