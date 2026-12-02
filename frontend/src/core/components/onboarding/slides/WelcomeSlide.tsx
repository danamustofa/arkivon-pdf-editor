import React from 'react';
import { useTranslation } from 'react-i18next';
import { SlideConfig } from '@app/types/types';
import styles from '@app/components/onboarding/InitialOnboardingModal/InitialOnboardingModal.module.css';
import { UNIFIED_CIRCLE_CONFIG } from '@app/components/onboarding/slides/unifiedBackgroundConfig';

// MUC: internal welcome text (plain, not the upstream release notes), English or Indonesian
const useIndonesian = () => useTranslation().i18n.language?.startsWith('id') ?? false;

function WelcomeSlideTitle() {
  const id = useIndonesian();
  return <span className={styles.welcomeTitleContainer}>{id ? 'Selamat datang di MUC PDF Editor' : 'Welcome to MUC PDF Editor'}</span>;
}

const WelcomeSlideBody = () => {
  const id = useIndonesian();
  return (
    <span>
      {id
        ? 'Alat PDF untuk karyawan MUC. Semua berjalan di laptop ini, jadi berkas Anda tidak pernah keluar. Tidak perlu akun.'
        : 'PDF tools for MUC staff. Everything runs on this laptop, so your files never leave it. No account is needed.'}
    </span>
  );
};

export default function WelcomeSlide(): SlideConfig {
  return {
    key: 'welcome',
    title: <WelcomeSlideTitle />,
    body: <WelcomeSlideBody />,
    background: {
      gradientStops: ['#1B3558', '#3274A6'],
      circles: UNIFIED_CIRCLE_CONFIG,
    },
  };
}

