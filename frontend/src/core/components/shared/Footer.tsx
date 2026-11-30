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

// MUC: internal footer. The upstream links (survey, Discord, GitHub, Stirling legal pages) are
// replaced by MUC Consulting and IT Support; the Stirling-PDF attribution and licences are in
// Settings > About. Plain text on purpose, so the i18n brand rename does not touch it.
const MUC_URL = 'https://muc.co.id/en';
const IT_SUPPORT_URL = 'https://it-support.mucsystem.net/';

export default function Footer({ forceLightMode = false }: FooterProps) {
  const linkStyle = { color: 'inherit' };

  return (
    <div style={{
      height: 'var(--footer-height)',
      backgroundColor: forceLightMode ? '#f6f8fb' : 'var(--bg-raised)',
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
          color: forceLightMode ? '#4a5a72' : 'var(--text-secondary)',
        }}
      >
        <span className="px-3">
          MUC PDF Editor ·{' '}
          <a className="footer-link" style={linkStyle} target="_blank" rel="noopener noreferrer" href={MUC_URL}>
            MUC Consulting
          </a>
        </span>
        <a className="footer-link px-3" style={linkStyle} target="_blank" rel="noopener noreferrer" href={IT_SUPPORT_URL}>
          IT Support
        </a>
      </Flex>
    </div>
  );
}
