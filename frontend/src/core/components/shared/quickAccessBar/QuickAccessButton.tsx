import React from 'react';

interface QuickAccessButtonProps {
  icon: React.ReactNode;
  label: string;
  isActive: boolean;
  onClick?: (e: React.MouseEvent) => void;
  href?: string;
  ariaLabel: string;
  textClassName?: 'button-text' | 'all-tools-text';
  backgroundColor?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  component?: 'a' | 'button';
  dataTestId?: string;
  dataTour?: string;
  disabled?: boolean;
}

// MUC: top bar button, icon and label side by side. backgroundColor, color, size and
// textClassName are accepted for the callers but no longer used: the bar styles itself.
const QuickAccessButton: React.FC<QuickAccessButtonProps> = ({
  icon,
  label,
  isActive,
  onClick,
  href,
  ariaLabel,
  className,
  component = 'button',
  dataTestId,
  dataTour,
  disabled = false,
}) => {
  const classes = ['muc-topbar__btn', className].filter(Boolean).join(' ');
  const content = (
    <>
      <span className="muc-topbar__btn-icon" aria-hidden="true">{icon}</span>
      <span className="muc-topbar__btn-label">{label}</span>
    </>
  );

  if (component === 'a' && href) {
    return (
      <a
        href={href}
        onClick={disabled ? (e) => e.preventDefault() : onClick}
        aria-label={ariaLabel}
        aria-current={isActive ? 'page' : undefined}
        aria-disabled={disabled || undefined}
        data-active={isActive ? 'true' : 'false'}
        data-testid={dataTestId}
        data-tour={dataTour}
        className={classes}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-pressed={isActive}
      disabled={disabled}
      data-active={isActive ? 'true' : 'false'}
      data-testid={dataTestId}
      data-tour={dataTour}
      className={classes}
    >
      {content}
    </button>
  );
};

export default QuickAccessButton;
