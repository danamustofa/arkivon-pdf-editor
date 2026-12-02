import { Button, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useArkivonLicense } from '@app/hooks/useArkivonLicense';

// Arkivon: shown above the tool list while the app is read-only (no active licence)
export default function ReadOnlyNotice() {
  const licence = useArkivonLicense();
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  if (!licence || licence.toolsAllowed) return null;

  const id = i18n.language?.startsWith('id');
  const text = licence.status === 'lease_expired'
    ? (id ? 'Hubungkan ke internet agar tool aktif lagi.' : 'Connect to the internet to turn the tools back on.')
    : (id ? 'Mode baca saja. Tool memerlukan lisensi aktif.' : 'Read-only mode. The tools need an active licence.');

  return (
    <div
      role="status"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        padding: '10px 12px',
        background: 'var(--ark-blue-50)',
        borderBottom: '1px solid var(--ark-blue-100)',
      }}
    >
      <Text size="sm" style={{ flex: '1 1 160px', color: 'var(--ark-navy-900)' }}>{text}</Text>
      <Button size="xs" onClick={() => navigate('/settings/license')}>
        {id ? 'Lisensi' : 'Licence'}
      </Button>
    </div>
  );
}
