import React, { useEffect, useMemo, useState } from 'react';
import { Accordion, Anchor, Badge, Button, Code, Divider, Group, ScrollArea, Stack, Table, Text, Title, useMantineColorScheme } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { useAppConfig } from '@app/contexts/AppConfigContext';
import { useLogoAssets } from '@app/hooks/useLogoAssets';
import frontendLicenses from '../../../../../assets/3rdPartyLicenses.json'; // eslint-disable-line no-restricted-imports -- Outside app paths

// MUC: Settings > About. Identity of the internal build plus the attribution, licence and
// third-party notices of Stirling-PDF. All text here is plain (not passed through t()), so the
// i18n brand rename never alters the upstream names, copyright or licence wording.

const UPSTREAM_VERSION = '2.9.2';
const LINKS = {
  stirlingSite: 'https://www.stirling.com',
  stirlingSource: 'https://github.com/Stirling-Tools/Stirling-PDF',
  mucSource: 'https://github.com/mucitdev-source/stirling-muc',
  itSupport: 'https://it-support.mucsystem.net/',
};

// Plain copy in both supported languages (not translation keys, see the note above)
const COPY = {
  en: {
    title: 'About MUC PDF Editor',
    subtitle:
      'PDF tools for internal use at MUC Consulting (PT Multi Utama Consultindo). For MUC staff only, not for distribution outside the company.',
    version: 'Version',
    internal: 'Internal use only',
    offline: 'Runs offline',
    maintainerTitle: 'Maintainer',
    maintainer:
      'MUC PDF Editor is maintained for MUC Consulting by Dana Mustofa Alhasyimi (IT Support). Report problems or request changes through IT Support.',
    privacyTitle: 'Privacy',
    privacy:
      'MUC PDF Editor runs only on this laptop. Your files are processed locally and are never sent to another computer or service. There is no account, no analytics and no update check. New versions are distributed by IT Support.',
    basedTitle: 'Based on Stirling-PDF, adapted for MUC Consulting',
    based: (v: string) =>
      `MUC PDF Editor uses Stirling-PDF ${v}, an open-source project by Stirling PDF Inc., as its base. It has been adapted to the internal needs and work of MUC Consulting: tools that are not needed were removed, it works offline without an account, OCR reads Indonesian and English, compression keeps documents small enough to submit, and the look follows the MUC brand. Only the MIT-licensed parts of Stirling-PDF are included; its commercial parts (login and enterprise features, AI engine, desktop and cloud editions) are not.`,
    trademark:
      '"Stirling PDF" is a name of Stirling PDF Inc. MUC PDF Editor is an internal build of PT Multi Utama Consultindo and is not affiliated with or endorsed by Stirling PDF Inc.',
    linkSite: 'Stirling PDF website',
    linkSource: 'Stirling-PDF source code',
    linkMuc: 'MUC PDF Editor source code',
    licence: 'Stirling-PDF licence (MIT)',
    thirdUi: 'Third-party components: interface',
    thirdEngine: 'Third-party components: PDF engine',
    component: 'Component',
    versionCol: 'Version',
    licenceCol: 'Licence',
    notAvailable: 'The list is not available.',
    lockedTitle: 'Licence details are locked',
    lockedHint: 'Administrator permission is needed. The licence files are also in the licenses folder of the installation.',
    openLicences: 'Open licences',
    unlockFailed: 'Not opened. Administrator permission was not given.',
    appOnly: 'Open MUC PDF Editor to view this part.',
  },
  id: {
    title: 'Tentang MUC PDF Editor',
    subtitle:
      'Alat PDF untuk penggunaan internal MUC Consulting (PT Multi Utama Consultindo). Khusus karyawan MUC, tidak untuk diedarkan ke luar perusahaan.',
    version: 'Versi',
    internal: 'Khusus internal',
    offline: 'Berjalan offline',
    maintainerTitle: 'Pemelihara',
    maintainer:
      'MUC PDF Editor dipelihara untuk MUC Consulting oleh Dana Mustofa Alhasyimi (IT Support). Laporkan masalah atau ajukan perubahan melalui IT Support.',
    privacyTitle: 'Privasi',
    privacy:
      'MUC PDF Editor hanya berjalan di laptop ini. Berkas Anda diproses secara lokal dan tidak pernah dikirim ke komputer atau layanan lain. Tidak ada akun, analitik, maupun pengecekan pembaruan. Versi baru dibagikan oleh IT Support.',
    basedTitle: 'Berbasis Stirling-PDF, disesuaikan untuk MUC Consulting',
    based: (v: string) =>
      `MUC PDF Editor menggunakan Stirling-PDF ${v}, proyek open source milik Stirling PDF Inc., sebagai dasarnya. Aplikasi ini telah disesuaikan dengan kebutuhan dan fungsi internal MUC Consulting: alat yang tidak diperlukan dihapus, berjalan offline tanpa akun, OCR membaca bahasa Indonesia dan Inggris, kompresi menjaga ukuran dokumen tetap kecil untuk keperluan submit, dan tampilannya mengikuti identitas MUC. Hanya bagian Stirling-PDF berlisensi MIT yang disertakan; bagian komersialnya (login dan fitur enterprise, AI engine, edisi desktop dan cloud) tidak.`,
    trademark:
      '"Stirling PDF" adalah nama milik Stirling PDF Inc. MUC PDF Editor adalah build internal PT Multi Utama Consultindo dan tidak berafiliasi dengan maupun didukung oleh Stirling PDF Inc.',
    linkSite: 'Situs Stirling PDF',
    linkSource: 'Kode sumber Stirling-PDF',
    linkMuc: 'Kode sumber MUC PDF Editor',
    licence: 'Lisensi Stirling-PDF (MIT, teks asli)',
    thirdUi: 'Komponen pihak ketiga: antarmuka',
    thirdEngine: 'Komponen pihak ketiga: mesin PDF',
    component: 'Komponen',
    versionCol: 'Versi',
    licenceCol: 'Lisensi',
    notAvailable: 'Daftar tidak tersedia.',
    lockedTitle: 'Detail lisensi dikunci',
    lockedHint: 'Perlu izin administrator. File lisensinya juga ada di folder licenses pada instalasi.',
    openLicences: 'Buka lisensi',
    unlockFailed: 'Tidak dibuka. Izin administrator tidak diberikan.',
    appOnly: 'Buka MUC PDF Editor untuk melihat bagian ini.',
  },
};

type Copy = typeof COPY.en;

const MIT_LICENSE = `MIT License

Copyright (c) 2025 Stirling PDF Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

interface LicenseEntry {
  moduleName: string;
  moduleVersion?: string;
  moduleLicense?: string;
}

const listOf = (json: unknown): LicenseEntry[] => {
  const deps = (json as { dependencies?: LicenseEntry[] })?.dependencies;
  return Array.isArray(deps) ? deps : [];
};

const ExternalLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Anchor href={href} target="_blank" rel="noopener noreferrer" size="sm">
    {children}
  </Anchor>
);

const LicenseTable = ({ entries, c }: { entries: LicenseEntry[]; c: Copy }) => (
  <ScrollArea.Autosize mah={320} type="auto">
    <Table striped withTableBorder fz="xs" verticalSpacing={4}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{c.component}</Table.Th>
          <Table.Th>{c.versionCol}</Table.Th>
          <Table.Th>{c.licenceCol}</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {entries.map((e) => (
          <Table.Tr key={`${e.moduleName}@${e.moduleVersion}`}>
            <Table.Td>{e.moduleName}</Table.Td>
            <Table.Td>{e.moduleVersion ?? ''}</Table.Td>
            <Table.Td>{e.moduleLicense ?? ''}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  </ScrollArea.Autosize>
);

// MUC: the "Based on Stirling-PDF" part and the licences are blurred until an administrator
// approves in the Windows prompt (desktop app). Kept until the app closes; a display lock only,
// the licence files stay in the installation folder.
let licencesUnlocked = import.meta.env.DEV;

const AboutSection: React.FC = () => {
  const { config } = useAppConfig();
  const { i18n } = useTranslation();
  const c = i18n.language?.startsWith('id') ? COPY.id : COPY.en;
  const { colorScheme } = useMantineColorScheme();
  const { wordmark } = useLogoAssets();
  const frontend = useMemo(() => listOf(frontendLicenses), []);
  const [backend, setBackend] = useState<LicenseEntry[] | null>(null);
  const [unlocked, setUnlocked] = useState(licencesUnlocked);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockFailed, setUnlockFailed] = useState(false);
  const canUnlock = typeof window.mucDesktop?.unlockLicences === 'function';

  const openLicences = async () => {
    setUnlocking(true);
    setUnlockFailed(false);
    try {
      const ok = (await window.mucDesktop?.unlockLicences()) === true;
      licencesUnlocked = ok;
      setUnlocked(ok);
      setUnlockFailed(!ok);
    } catch {
      setUnlockFailed(true);
    } finally {
      setUnlocking(false);
    }
  };

  useEffect(() => {
    // served by the local backend (same origin)
    fetch('/3rdPartyLicenses.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => setBackend(listOf(json)))
      .catch(() => setBackend([]));
  }, []);

  return (
    <Stack gap="lg">
      <div>
        {/* brand rule: logo top-left; colour logo on light, white logo on dark */}
        <img
          src={colorScheme === 'dark' ? wordmark.white : wordmark.black}
          alt="MUC Consulting"
          style={{ height: 44, width: 'auto', display: 'block', marginBottom: 'var(--space-md)' }}
        />
        <Title order={3}>{c.title}</Title>
        <Text size="sm" c="dimmed" mt={4}>
          {c.subtitle}
        </Text>
        <Group gap="xs" mt="sm">
          <Badge variant="light">{c.version} {config?.appVersion ?? UPSTREAM_VERSION}</Badge>
          <Badge variant="light" color="primary">{c.internal}</Badge>
          <Badge variant="light" color="green">{c.offline}</Badge>
        </Group>
      </div>

      <div>
        <Title order={5}>{c.privacyTitle}</Title>
        <Text size="sm" mt={4}>
          {c.privacy}
        </Text>
      </div>

      <div>
        <Title order={5}>{c.maintainerTitle}</Title>
        <Text size="sm" mt={4}>
          {c.maintainer}
        </Text>
      </div>

      <Divider />

      <div style={{ position: 'relative' }}>
      <Stack
        gap="lg"
        inert={!unlocked}
        aria-hidden={!unlocked}
        style={unlocked ? undefined : { filter: 'blur(6px)', userSelect: 'none', pointerEvents: 'none' }}
      >
      <div>
        <Title order={5}>{c.basedTitle}</Title>
        <Text size="sm" mt={4}>
          {c.based(UPSTREAM_VERSION)}
        </Text>
        <Text size="sm" mt="xs">
          {c.trademark}
        </Text>
        <Group gap="lg" mt="sm">
          <ExternalLink href={LINKS.stirlingSite}>{c.linkSite}</ExternalLink>
          <ExternalLink href={LINKS.stirlingSource}>{c.linkSource}</ExternalLink>
          <ExternalLink href={LINKS.mucSource}>{c.linkMuc}</ExternalLink>
          <ExternalLink href={LINKS.itSupport}>IT Support</ExternalLink>
        </Group>
      </div>

      <Accordion variant="contained" multiple>
        <Accordion.Item value="mit">
          <Accordion.Control>{c.licence}</Accordion.Control>
          <Accordion.Panel>
            <Code block style={{ whiteSpace: 'pre-wrap', fontSize: '0.75rem' }}>{MIT_LICENSE}</Code>
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="frontend">
          <Accordion.Control>{c.thirdUi} ({frontend.length})</Accordion.Control>
          <Accordion.Panel>
            <LicenseTable entries={frontend} c={c} />
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="backend">
          <Accordion.Control>
            {c.thirdEngine} ({backend === null ? '...' : backend.length})
          </Accordion.Control>
          <Accordion.Panel>
            {backend && backend.length > 0
              ? <LicenseTable entries={backend} c={c} />
              : <Text size="sm" c="dimmed">{c.notAvailable}</Text>}
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
      </Stack>
      {!unlocked && (
        <Stack
          gap="xs"
          align="center"
          justify="center"
          style={{ position: 'absolute', inset: 0, textAlign: 'center', padding: 'var(--space-md)' }}
        >
          <Text fw={600}>{c.lockedTitle}</Text>
          <Text size="sm" c="dimmed" maw={420}>
            {canUnlock ? c.lockedHint : c.appOnly}
          </Text>
          {canUnlock && (
            <Button mt="xs" onClick={openLicences} loading={unlocking}>
              {c.openLicences}
            </Button>
          )}
          {unlockFailed && (
            <Text size="xs" c="red">
              {c.unlockFailed}
            </Text>
          )}
        </Stack>
      )}
      </div>
    </Stack>
  );
};

export default AboutSection;
