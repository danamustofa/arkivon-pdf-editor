import { Stack, Text, Tooltip } from "@mantine/core";
import FitText from "@app/components/shared/FitText";

export interface ButtonOption<T> {
  value: T;
  label: string;
  disabled?: boolean;
  tooltip?: string;  // Tooltip shown on hover (useful for explaining why option is disabled)
}

interface ButtonSelectorProps<T> {
  value: T | undefined;
  onChange: (value: T) => void;
  options: ButtonOption<T>[];
  label?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  buttonClassName?: string;
  textClassName?: string;
}

const ButtonSelector = <T extends string | number>({
  value,
  onChange,
  options,
  label = undefined,
  disabled = false,
  fullWidth = true,
  buttonClassName,
  textClassName,
}: ButtonSelectorProps<T>) => {
  return (
    <Stack gap='var(--mantine-spacing-sm)'>
      {/* Label (if it exists) */}
      {label && <Text style={{
        fontSize: "var(--mantine-font-size-sm)",
        lineHeight: "var(--mantine-line-height-sm)",
        fontWeight: "var(--font-weight-medium)",
      }}>{label}</Text>}

      {/* MUC: one segmented track instead of separate outline buttons */}
      <div
        className={`muc-segmented${fullWidth ? '' : ' muc-segmented--auto'}`}
        role="group"
        aria-label={label}
      >
        {options.map((option) => {
          const isDisabled = disabled || option.disabled;
          const isActive = value === option.value;
          const button = (
            <button
              key={option.value}
              type="button"
              aria-pressed={isActive}
              data-active={isActive ? 'true' : 'false'}
              data-variant={isActive ? 'filled' : 'outline'}
              onClick={() => onChange(option.value)}
              disabled={isDisabled}
              className={['muc-segmented__option', buttonClassName].filter(Boolean).join(' ')}
            >
              <FitText
                text={option.label}
                lines={1}
                minimumFontScale={0.7}
                fontSize={13}
                className={textClassName}
              />
            </button>
          );

          // Wrap with tooltip if provided (useful for disabled state explanations)
          if (option.tooltip && isDisabled) {
            return (
              <Tooltip key={option.value} label={option.tooltip} position="top" withArrow>
                <span style={{ flex: fullWidth ? '1 1 0' : undefined, display: 'flex', minWidth: 0 }}>{button}</span>
              </Tooltip>
            );
          }

          return button;
        })}
      </div>
    </Stack>
  );
};

export default ButtonSelector;
