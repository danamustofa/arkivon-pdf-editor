import React, { createContext, useContext, useMemo } from 'react';
import { Text, Stack } from '@mantine/core';
import LocalIcon from '@app/components/shared/LocalIcon';
import { Tooltip } from '@app/components/shared/Tooltip';
import { TooltipTip } from '@app/types/tips';
import { createFilesToolStep, FilesToolStepProps } from '@app/components/tools/shared/FilesToolStep';
import { createReviewToolStep, ReviewToolStepProps } from '@app/components/tools/shared/ReviewToolStep';

interface ToolStepContextType {
  visibleStepCount: number;
  forceStepNumbers?: boolean;
}

const ToolStepContext = createContext<ToolStepContextType | null>(null);

export interface ToolStepProps {
  title: string;
  isVisible?: boolean;
  isCollapsed?: boolean;
  onCollapsedClick?: () => void;
  children?: React.ReactNode;
  helpText?: string;
  showNumber?: boolean;
  _stepNumber?: number; // Internal prop set by ToolStepContainer
  _excludeFromCount?: boolean; // Internal prop to exclude from visible count calculation
  _noPadding?: boolean; // Internal prop to exclude from default left padding
  alwaysShowTooltip?: boolean; // Force tooltip to show even when collapsed
  tooltip?: {
    content?: React.ReactNode;
    tips?: TooltipTip[];
    header?: {
      title: string;
      logo?: React.ReactNode;
    };
  };
}

const renderTooltipTitle = (
  title: string,
  tooltip: ToolStepProps['tooltip'],
  isCollapsed: boolean,
  alwaysShowTooltip: boolean = false
) => {
  if (tooltip && (!isCollapsed || alwaysShowTooltip)) {
    return (
      <Tooltip
        content={tooltip.content}
        tips={tooltip.tips}
        header={tooltip.header}
        sidebarTooltip={true}
        pinOnClick={true}
      >
        <span className="muc-step__title" onClick={(e) => e.stopPropagation()}>
          {title}
          <LocalIcon icon="lucide:info" width="0.95rem" height="0.95rem" className="muc-step__info" />
        </span>
      </Tooltip>
    );
  }

  return <span className="muc-step__title">{title}</span>;
};

const ToolStep = ({
  title,
  isVisible = true,
  isCollapsed = false,
  onCollapsedClick,
  children,
  helpText,
  showNumber,
  _stepNumber,
  _noPadding,
  alwaysShowTooltip = false,
  tooltip
}: ToolStepProps) => {
  const parent = useContext(ToolStepContext);

  // MUC: numbers only when a tool asks for them; short forms read better without
  const shouldShowNumber = useMemo(() => {
    if (showNumber !== undefined) return showNumber; // Individual step override
    return Boolean(parent?.forceStepNumbers);
  }, [showNumber, parent]);

  if (!isVisible) return null;

  const stepNumber = _stepNumber;
  const clickable = Boolean(onCollapsedClick);

  return (
    <section
      className="muc-step"
      data-collapsed={isCollapsed ? 'true' : 'false'}
      data-clickable={clickable ? 'true' : 'false'}
    >
      <div
        className="muc-step__head"
        onClick={onCollapsedClick}
        role={clickable ? 'button' : undefined}
        tabIndex={clickable ? 0 : undefined}
        aria-expanded={clickable ? !isCollapsed : undefined}
        onKeyDown={clickable ? (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onCollapsedClick?.();
          }
        } : undefined}
      >
        {shouldShowNumber && stepNumber !== undefined && (
          <span className="muc-step__num">{stepNumber}</span>
        )}
        {renderTooltipTitle(title, tooltip, isCollapsed, alwaysShowTooltip)}
        {clickable && (
          <LocalIcon
            icon={isCollapsed ? 'lucide:chevron-right' : 'lucide:chevron-down'}
            width="1rem"
            height="1rem"
            className="muc-step__chevron"
          />
        )}
      </div>

      {!isCollapsed && (
        <Stack gap="sm" className={`muc-step__body${_noPadding ? ' muc-step__body--flush' : ''}`}>
          {helpText && (
            <Text size="sm" c="dimmed">
              {helpText}
            </Text>
          )}
          {children}
        </Stack>
      )}
    </section>
  );
};

// ToolStepFactory for creating numbered steps
export function createToolSteps() {
  let stepNumber = 1;
  const steps: React.ReactElement[] = [];

  const create = (
    title: string,
    props: Omit<ToolStepProps, 'title' | '_stepNumber'> = {},
    children?: React.ReactNode
  ): React.ReactElement => {
    const isVisible = props.isVisible !== false;
    const currentStepNumber = isVisible ? stepNumber++ : undefined;

    const step = React.createElement(
      ToolStep,
      {
        ...props,
        title,
        _stepNumber: currentStepNumber,
        key: `step-${title.toLowerCase().replace(/\s+/g, '-')}`
      },
      children
    );

    steps.push(step);
    return step;
  };

  const createFilesStep = (props: FilesToolStepProps): React.ReactElement => {
    return createFilesToolStep(create, props);
  };

  const createReviewStep = <TParams = unknown>(props: ReviewToolStepProps<TParams>): React.ReactElement => {
    return createReviewToolStep(create, props);
  };

  const getVisibleCount = () => {
    return steps.filter(step => {
      const stepProps = step.props as ToolStepProps;
      const isVisible = stepProps.isVisible !== false;
      const excludeFromCount = stepProps._excludeFromCount === true;
      return isVisible && !excludeFromCount;
    }).length;
  };

  return { create, createFilesStep, createReviewStep, getVisibleCount, steps };
}

// Context provider wrapper for tools using the factory
export function ToolStepProvider({ children, forceStepNumbers }: { children: React.ReactNode; forceStepNumbers?: boolean }) {
  // Count visible steps from children that are ToolStep elements
  const visibleStepCount = useMemo(() => {
    let count = 0;
    React.Children.forEach(children, (child) => {
      if (React.isValidElement(child) && child.type === ToolStep) {
        const stepProps = child.props as ToolStepProps;
        const isVisible = stepProps.isVisible !== false;
        const excludeFromCount = stepProps._excludeFromCount === true;
        if (isVisible && !excludeFromCount) count++;
      }
    });
    return count;
  }, [children]);

  const contextValue = useMemo(() => ({
    visibleStepCount,
    forceStepNumbers
  }), [visibleStepCount, forceStepNumbers]);

  return (
    <ToolStepContext.Provider value={contextValue}>
      {children}
    </ToolStepContext.Provider>
  );
}

export type { FilesToolStepProps } from '@app/components/tools/shared/FilesToolStep';
export type { ReviewToolStepProps } from '@app/components/tools/shared/ReviewToolStep';
export default ToolStep;
