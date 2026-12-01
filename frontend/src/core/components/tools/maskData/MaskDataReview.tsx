import { useState } from "react";
import { Stack, Text, Button, Checkbox, Group, Badge, ScrollArea, Alert } from "@mantine/core";
import { useTranslation } from "react-i18next";
import apiClient from "@app/services/apiClient";
import { buildMaskDataFormData } from "@app/hooks/tools/maskData/useMaskDataOperation";
import { MaskDataParameters } from "@app/hooks/tools/maskData/useMaskDataParameters";

interface Finding {
  type: string;
  label: string;
  value: string;
  preview: string;
  count: number;
  pages: number[];
}

interface MaskDataReviewProps {
  file: File | undefined;
  fileCount: number;
  parameters: MaskDataParameters;
  onExcludeChange: (values: string[]) => void;
  disabled?: boolean;
}

// MUC: scan first, then untick what should stay. Unticked values are sent as excludeValues.
const MaskDataReview = ({ file, fileCount, parameters, onExcludeChange, disabled = false }: MaskDataReviewProps) => {
  const { t } = useTranslation();
  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  if (fileCount > 1) {
    return (
      <Text size="xs" c="dimmed">
        {t("maskData.review.manyFiles", "Review works on one file at a time. With several files, everything found is masked.")}
      </Text>
    );
  }

  const scan = async () => {
    if (!file) return;
    setLoading(true);
    setError(false);
    try {
      const { data } = await apiClient.post<Finding[]>(
        "/api/v1/security/mask-pdf/scan",
        buildMaskDataFormData({ ...parameters, excludeValues: [] }, file),
      );
      setFindings(data);
      onExcludeChange([]);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const toggle = (value: string, keep: boolean) => {
    const excluded = parameters.excludeValues.filter((v) => v !== value);
    onExcludeChange(keep ? excluded : [...excluded, value]);
  };

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Text size="xs" c="dimmed">
          {t("maskData.review.hint", "Check what was found before masking.")}
        </Text>
        <Button size="xs" variant="light" onClick={scan} loading={loading} disabled={disabled || !file}>
          {findings === null ? t("maskData.review.scan", "Scan") : t("maskData.review.rescan", "Scan again")}
        </Button>
      </Group>

      {error && (
        <Alert color="red" variant="light">
          {t("maskData.review.error", "The scan failed. You can still mask without a review.")}
        </Alert>
      )}

      {findings !== null && findings.length === 0 && (
        <Text size="sm">{t("maskData.review.none", "Nothing found with these settings.")}</Text>
      )}

      {findings !== null && findings.length > 0 && (
        <>
          <Text size="xs" c="dimmed">
            {t("maskData.review.count", "{{count}} values found. Untick what should stay.", { count: findings.length })}
          </Text>
          <ScrollArea.Autosize mah={320} type="auto">
            <Stack gap={8}>
              {findings.map((f) => (
                <Checkbox
                  key={f.label}
                  size="xs"
                  checked={!parameters.excludeValues.includes(f.value)}
                  onChange={(e) => toggle(f.value, e.currentTarget.checked)}
                  disabled={disabled}
                  label={
                    <Stack gap={0}>
                      <Group gap={6} wrap="nowrap">
                        <Badge size="xs" variant="light">
                          {f.label}
                        </Badge>
                        <Text size="sm" style={{ wordBreak: "break-all" }}>
                          {f.value}
                        </Text>
                      </Group>
                      <Text size="xs" c="dimmed">
                        {t("maskData.review.where", "Page {{pages}}, {{count}}x", {
                          pages: f.pages.join(", "),
                          count: f.count,
                        })}
                      </Text>
                    </Stack>
                  }
                />
              ))}
            </Stack>
          </ScrollArea.Autosize>
        </>
      )}
    </Stack>
  );
};

export default MaskDataReview;
