import React, { useEffect, useMemo, useState } from 'react';
import { Accordion, Anchor, Badge, Code, Divider, Group, ScrollArea, Stack, Table, Text, Title } from '@mantine/core';
import { useAppConfig } from '@app/contexts/AppConfigContext';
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

const LicenseTable = ({ entries }: { entries: LicenseEntry[] }) => (
  <ScrollArea.Autosize mah={320} type="auto">
    <Table striped withTableBorder fz="xs" verticalSpacing={4}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>Component</Table.Th>
          <Table.Th>Version</Table.Th>
          <Table.Th>Licence</Table.Th>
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

const AboutSection: React.FC = () => {
  const { config } = useAppConfig();
  const frontend = useMemo(() => listOf(frontendLicenses), []);
  const [backend, setBackend] = useState<LicenseEntry[] | null>(null);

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
        <Title order={3}>About MUC PDF</Title>
        <Text size="sm" c="dimmed" mt={4}>
          Internal PDF tools of PT Multi Utama Consultindo.
        </Text>
        <Group gap="xs" mt="sm">
          <Badge variant="light">Version {config?.appVersion ?? UPSTREAM_VERSION}</Badge>
          <Badge variant="light" color="green">Runs offline</Badge>
        </Group>
      </div>

      <div>
        <Title order={5}>Privacy</Title>
        <Text size="sm" mt={4}>
          MUC PDF runs only on this laptop. Your files are processed locally and are never sent to
          another computer or service. There is no account, no analytics and no update check.
          New versions are distributed by IT Support.
        </Text>
      </div>

      <Divider />

      <div>
        <Title order={5}>Based on Stirling-PDF</Title>
        <Text size="sm" mt={4}>
          MUC PDF is built from Stirling-PDF {UPSTREAM_VERSION}, an open-source project by
          Stirling PDF Inc. This build contains only the parts of Stirling-PDF released under the
          MIT License. The commercially licensed parts of Stirling-PDF (login and enterprise
          features, AI engine, desktop and cloud editions) are not included.
        </Text>
        <Text size="sm" mt="xs">
          &quot;Stirling PDF&quot; is a name of Stirling PDF Inc. MUC PDF is an internal build of
          PT Multi Utama Consultindo and is not affiliated with or endorsed by Stirling PDF Inc.
        </Text>
        <Group gap="lg" mt="sm">
          <ExternalLink href={LINKS.stirlingSite}>Stirling PDF website</ExternalLink>
          <ExternalLink href={LINKS.stirlingSource}>Stirling-PDF source code</ExternalLink>
          <ExternalLink href={LINKS.mucSource}>MUC PDF source code</ExternalLink>
          <ExternalLink href={LINKS.itSupport}>IT Support</ExternalLink>
        </Group>
      </div>

      <Accordion variant="contained" multiple>
        <Accordion.Item value="mit">
          <Accordion.Control>Stirling-PDF licence (MIT)</Accordion.Control>
          <Accordion.Panel>
            <Code block style={{ whiteSpace: 'pre-wrap', fontSize: '0.75rem' }}>{MIT_LICENSE}</Code>
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="frontend">
          <Accordion.Control>Third-party components: interface ({frontend.length})</Accordion.Control>
          <Accordion.Panel>
            <LicenseTable entries={frontend} />
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="backend">
          <Accordion.Control>
            Third-party components: PDF engine ({backend === null ? '...' : backend.length})
          </Accordion.Control>
          <Accordion.Panel>
            {backend && backend.length > 0
              ? <LicenseTable entries={backend} />
              : <Text size="sm" c="dimmed">The list is not available.</Text>}
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
    </Stack>
  );
};

export default AboutSection;
