import React from 'react';
import { Trans } from 'react-i18next';
import i18n from '@app/i18n';
import { SlideConfig } from '@app/types/types';
import { UNIFIED_CIRCLE_CONFIG } from '@app/components/onboarding/slides/unifiedBackgroundConfig';
import styles from '@app/components/onboarding/InitialOnboardingModal/InitialOnboardingModal.module.css';

export default function TourOverviewSlide(): SlideConfig {
  return {
    key: 'tour-overview',
    title: i18n.t('onboarding.tourOverview.title', 'Tour Overview'),
    body: (
      <span className={styles.bodyCopyInner}>
        <Trans
          i18nKey="onboarding.tourOverview.body"
          defaults="Take a quick tour to see the main areas of the app and where to find the tools you need."
          components={{ strong: <strong /> }}
        />
      </span>
    ),
    background: {
      gradientStops: ['#1B3558', '#3274A6'],
      circles: UNIFIED_CIRCLE_CONFIG,
    },
  };
}

