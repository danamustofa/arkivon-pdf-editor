import React, { useState } from 'react';
import { Badge, Button, Group, Stack, Text, TextInput, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { reloadLicenseStatus, useArkivonLicense, type ArkivonLicenseStatus } from '@app/hooks/useArkivonLicense';

// Arkivon: Settings > Licence. Activation, refresh and release go through the desktop window
// (desktop/license.js); the status shown here comes from the engine.

const COPY = {
  en: {
    title: 'Licence',
    subtitle: 'Without an active licence you can still open and read PDFs. The tools need a licence.',
    status: {
      active: 'Active',
      lease_expired: 'Needs a connection',
      expired: 'Ended',
      none: 'Not activated',
      invalid: 'Not activated',
    },
    plan: 'Plan',
    until: 'Valid until',
    connectBy: 'Connect to the internet before',
    leaseHint: 'The licence is checked online now and then. Connect once to keep the tools on.',
    keyLabel: 'Licence key',
    activate: 'Activate',
    refresh: 'Check now',
    release: 'Release this computer',
    releaseConfirm: 'Release this computer? The tools are locked here until you activate again.',
    released: 'This computer is released.',
    refreshed: 'Licence checked.',
    devNote: 'Development run: every tool works without a licence.',
    browserOnly: 'The licence is managed in the Arkivon PDF Editor app.',
    errors: {
      invalid_key: 'This licence key is not valid.',
      license_suspended: 'This licence is suspended. Contact the seller.',
      license_revoked: 'This licence has been cancelled.',
      license_expired: 'This licence has ended. Renew it to use the tools again.',
      device_limit_reached: 'This licence is already used on its maximum number of computers. Release one first.',
      device_revoked: 'This computer was removed from the licence.',
      app_version_unsupported: 'This version is too old. Install the latest version first.',
      offline: 'The licence server cannot be reached. Check the internet connection.',
      rate_limited: 'Too many attempts. Wait a minute, then try again.',
      server_not_configured: 'The licence server is not set up in this build yet.',
      no_token: 'This computer is not activated.',
      fallback: 'The licence server could not handle the request. Try again later.',
    } as Record<string, string>,
  },
  id: {
    title: 'Lisensi',
    subtitle: 'Tanpa lisensi aktif, PDF tetap bisa dibuka dan dibaca. Semua tool memerlukan lisensi.',
    status: {
      active: 'Aktif',
      lease_expired: 'Perlu terhubung',
      expired: 'Berakhir',
      none: 'Belum aktif',
      invalid: 'Belum aktif',
    },
    plan: 'Paket',
    until: 'Berlaku sampai',
    connectBy: 'Hubungkan ke internet sebelum',
    leaseHint: 'Lisensi dicek online secara berkala. Hubungkan sekali agar tool tetap aktif.',
    keyLabel: 'Kunci lisensi',
    activate: 'Aktifkan',
    refresh: 'Cek sekarang',
    release: 'Lepas komputer ini',
    releaseConfirm: 'Lepas komputer ini? Tool akan terkunci di sini sampai Anda mengaktifkan lagi.',
    released: 'Komputer ini sudah dilepas.',
    refreshed: 'Lisensi sudah dicek.',
    devNote: 'Mode pengembangan: semua tool berjalan tanpa lisensi.',
    browserOnly: 'Lisensi diatur di aplikasi Arkivon PDF Editor.',
    errors: {
      invalid_key: 'Kunci lisensi ini tidak valid.',
      license_suspended: 'Lisensi ini sedang ditangguhkan. Hubungi penjual.',
      license_revoked: 'Lisensi ini sudah dibatalkan.',
      license_expired: 'Lisensi ini sudah berakhir. Perpanjang untuk memakai tool lagi.',
      device_limit_reached: 'Lisensi ini sudah dipakai di jumlah komputer maksimal. Lepas salah satunya dulu.',
      device_revoked: 'Komputer ini sudah dikeluarkan dari lisensi.',
      app_version_unsupported: 'Versi ini terlalu lama. Pasang versi terbaru dulu.',
      offline: 'Server lisensi tidak terjangkau. Periksa koneksi internet.',
      rate_limited: 'Terlalu banyak percobaan. Tunggu satu menit, lalu coba lagi.',
      server_not_configured: 'Server lisensi belum diatur di build ini.',
      no_token: 'Komputer ini belum diaktifkan.',
      fallback: 'Server lisensi tidak bisa memproses permintaan. Coba lagi nanti.',
    } as Record<string, string>,
  },
};

const STATUS_COLOR: Record<ArkivonLicenseStatus['status'], string> = {
  active: 'green',
  lease_expired: 'yellow',
  expired: 'red',
  none: 'gray',
  invalid: 'gray',
};

const LicenseSection: React.FC = () => {
  const { i18n } = useTranslation();
  const lang = i18n.language?.startsWith('id') ? 'id' : 'en';
  const c = COPY[lang];
  const licence = useArkivonLicense();
  const desktop = window.mucDesktop;
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const date = (unix: number | null) =>
    unix ? new Date(unix * 1000).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

  const run = async (action: () => Promise<{ ok: boolean; error?: string } | null | undefined>, okText?: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await action();
      if (res?.ok) {
        setKey('');
        if (okText) setMessage({ ok: true, text: okText });
      } else {
        setMessage({ ok: false, text: c.errors[res?.error ?? ''] ?? c.errors.fallback });
      }
    } catch {
      setMessage({ ok: false, text: c.errors.fallback });
    } finally {
      await reloadLicenseStatus();
      setBusy(false);
    }
  };

  const status = licence?.status ?? 'none';
  const activated = status === 'active' || status === 'lease_expired';

  return (
    <Stack gap="lg">
      <div>
        <Title order={3}>{c.title}</Title>
        <Text size="sm" c="dimmed" mt={4}>{c.subtitle}</Text>
      </div>

      <Group gap="xs">
        <Badge variant="light" color={STATUS_COLOR[status]}>{c.status[status]}</Badge>
        {licence && !licence.enforced && <Text size="xs" c="dimmed">{c.devNote}</Text>}
      </Group>

      {licence?.plan && (
        <Stack gap={4}>
          <Text size="sm"><b>{c.plan}:</b> {licence.plan}</Text>
          <Text size="sm"><b>{c.until}:</b> {date(licence.subEnd)}</Text>
          {activated && <Text size="sm"><b>{c.connectBy}:</b> {date(licence.exp)}</Text>}
          {status === 'lease_expired' && <Text size="sm" c="dimmed">{c.leaseHint}</Text>}
        </Stack>
      )}

      {!desktop ? (
        <Text size="sm" c="dimmed">{c.browserOnly}</Text>
      ) : activated ? (
        <Group gap="sm">
          <Button variant="default" loading={busy} onClick={() => run(() => desktop.refreshLicense(), c.refreshed)}>
            {c.refresh}
          </Button>
          <Button
            variant="subtle"
            color="red"
            disabled={busy}
            onClick={() => { if (window.confirm(c.releaseConfirm)) void run(() => desktop.deactivateLicense(), c.released); }}
          >
            {c.release}
          </Button>
        </Group>
      ) : (
        <form
          onSubmit={(e) => { e.preventDefault(); if (key.trim()) void run(() => desktop.activateLicense(key.trim())); }}
        >
          <Group align="flex-end" gap="sm" wrap="wrap">
            <TextInput
              id="arkivon-license-key"
              label={c.keyLabel}
              placeholder="ARKV-XXXXX-XXXXX-XXXXX-XXXXX"
              value={key}
              onChange={(e) => setKey(e.currentTarget.value)}
              autoComplete="off"
              spellCheck={false}
              style={{ flex: '1 1 320px' }}
            />
            <Button type="submit" loading={busy} disabled={!key.trim()}>{c.activate}</Button>
          </Group>
        </form>
      )}

      {message && (
        <Text size="sm" c={message.ok ? 'green' : 'red'} role="status">{message.text}</Text>
      )}
    </Stack>
  );
};

export default LicenseSection;
