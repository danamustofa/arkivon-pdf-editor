import React from 'react';
import { SlideConfig } from '@app/types/types';
import styles from '@app/components/onboarding/InitialOnboardingModal/InitialOnboardingModal.module.css';
import { UNIFIED_CIRCLE_CONFIG } from '@app/components/onboarding/slides/unifiedBackgroundConfig';

// MUC: internal welcome text (plain, not the upstream release notes)
function WelcomeSlideTitle() {
  return <span className={styles.welcomeTitleContainer}>Welcome to MUC PDF</span>;
}

const WelcomeSlideBody = () => (
  <span>
    PDF tools for MUC staff. Everything runs on this laptop, so your files never leave it.
    No account is needed.
  </span>
);

export default function WelcomeSlide(): SlideConfig {
  return {
    key: 'welcome',
    title: <WelcomeSlideTitle />,
    body: <WelcomeSlideBody />,
    background: {
      gradientStops: ['#2E3192', '#054DA2'],
      circles: UNIFIED_CIRCLE_CONFIG,
    },
  };
}

