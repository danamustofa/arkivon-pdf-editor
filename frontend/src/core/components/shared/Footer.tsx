import { Flex } from '@mantine/core';

interface FooterProps {
  privacyPolicy?: string;
  termsAndConditions?: string;
  accessibilityStatement?: string;
  cookiePolicy?: string;
  impressum?: string;
  analyticsEnabled?: boolean;
  forceLightMode?: boolean;
}

// Arkivon: the upstream links (survey, Discord, GitHub, Stirling legal pages) are removed; the
// Stirling-PDF attribution and licences are in Settings > About. Plain text on purpose, so the
// i18n brand rename does not touch it.
export default function Footer({ forceLightMode = false }: FooterProps) {
  return (
    <div style={{
      height: 'var(--footer-height)',
      backgroundColor: forceLightMode ? '#f4f7fb' : 'var(--bg-raised)',
      borderTop: forceLightMode ? '1px solid #e2e8f0' : '1px solid var(--border-default)',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
    }}>
      <Flex
        gap="md"
        justify="center"
        align="center"
        direction="row"
        wrap="wrap"
        style={{
          fontSize: '0.75rem',
          color: forceLightMode ? '#62666d' : 'var(--text-secondary)',
        }}
      >
        <span className="px-3">Arkivon PDF Editor</span>
      </Flex>
    </div>
  );
}
