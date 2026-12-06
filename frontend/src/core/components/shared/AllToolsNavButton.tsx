import React from 'react';
import { useTranslation } from 'react-i18next';
import LocalIcon from '@app/components/shared/LocalIcon';
import { useSidebarNavigation } from '@app/hooks/useSidebarNavigation';
import { handleUnlessSpecialClick } from '@app/utils/clickHandlers';
import QuickAccessButton from '@app/components/shared/quickAccessBar/QuickAccessButton';
import { requestOpenAllTools } from '@app/constants/events';

interface AllToolsNavButtonProps {
  activeButton: string;
  setActiveButton: (id: string) => void;
}

/**
 * MUC: Tools opens the All tools page. Opening it navigates nowhere, so there is no unsaved-changes
 * prompt here; choosing a tool goes through handleToolSelect, which keeps its own guard.
 */
const AllToolsNavButton: React.FC<AllToolsNavButtonProps> = ({ setActiveButton }) => {
  const { t } = useTranslation();
  const { getHomeNavigation } = useSidebarNavigation();
  const navProps = getHomeNavigation();

  const openAllTools = () => {
    setActiveButton('tools');
    requestOpenAllTools();
  };

  return (
    <div>
      <QuickAccessButton
        icon={<LocalIcon icon="lucide:layout-grid" width="1.125rem" height="1.125rem" />}
        label={t("quickAccess.allTools", "Tools")}
        isActive={false}
        onClick={(e) => handleUnlessSpecialClick(e, openAllTools)}
        href={navProps.href}
        ariaLabel={t("quickAccess.allTools", "Tools")}
        component="a"
      />
    </div>
  );
};

export default AllToolsNavButton;
