import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { useToolWorkflow } from '@app/contexts/ToolWorkflowContext';
import { useAppConfig } from '@app/contexts/AppConfigContext';
import { useToolSections } from '@app/hooks/useToolSections';
import type { SubcategoryGroup } from '@app/hooks/useToolSections';
import { filterToolRegistryByQuery } from '@app/utils/toolSearch';
import { getToolDisabledReason } from '@app/components/tools/fullscreen/shared';
import { groupToolsByTask } from '@app/data/mucToolGroups';
import { OPEN_ALL_TOOLS_EVENT } from '@app/constants/events';
import type { ToolRegistryEntry } from '@app/data/toolsTaxonomy';
import type { ToolId } from '@app/types/toolId';
import LocalIcon from '@app/components/shared/LocalIcon';
import FavoriteStar from '@app/components/tools/toolPicker/FavoriteStar';

type Entry = { id: ToolId; tool: ToolRegistryEntry };
type Section = { id: string; label: string; hint: string; items: Entry[] };

/**
 * MUC: the All tools page. Replaces Stirling's fullscreen tool grid; also the Ctrl+K search.
 * Opening a tool goes through handleToolSelect, the same path as the tool list.
 */
export default function AllToolsOverlay() {
  const { t } = useTranslation();
  const { config } = useAppConfig();
  const { toolRegistry, toolAvailability, handleToolSelect, favoriteTools, isFavorite, toggleFavorite } = useToolWorkflow();
  const [opened, setOpened] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const catalogRef = useRef<HTMLDivElement>(null);

  const open = useCallback(() => {
    setQuery('');
    setActiveIndex(0);
    setOpened(true);
  }, []);

  useEffect(() => {
    const onOpen = () => open();
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener(OPEN_ALL_TOOLS_EVENT, onOpen);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener(OPEN_ALL_TOOLS_EVENT, onOpen);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const isUsable = useCallback(
    (id: ToolId, tool: ToolRegistryEntry) => getToolDisabledReason(id, tool, toolAvailability, config?.premiumEnabled) === null,
    [toolAvailability, config?.premiumEnabled],
  );

  const allItems = useMemo(
    () => filterToolRegistryByQuery(toolRegistry, '').filter(({ item: [id, tool] }) => isUsable(id, tool)),
    [toolRegistry, isUsable],
  );
  const { sections: toolSections } = useToolSections(allItems);

  const browseSections: Section[] = useMemo(() => {
    const entries: Entry[] = allItems.map(({ item: [id, tool] }) => ({ id, tool }));
    const byId = new Map(entries.map((e) => [e.id, e] as const));
    const result: Section[] = [];

    const favourites = favoriteTools.map((id) => byId.get(id)).filter((e): e is Entry => Boolean(e));
    if (favourites.length > 0) {
      result.push({ id: 'favourites', label: t('toolGroups.page.favourites', 'Favourites'), hint: t('toolGroups.page.favouritesHint', 'Star a tool to keep it here'), items: favourites });
    }
    const quick = toolSections.find((s) => s.key === 'quick');
    const recommended: Entry[] = [];
    quick?.subcategories.forEach((sc: SubcategoryGroup) => sc.tools.forEach((e) => recommended.push({ id: e.id as ToolId, tool: e.tool })));
    if (recommended.length > 0) {
      result.push({ id: 'recommended', label: t('toolGroups.page.recommended', 'Recommended'), hint: t('toolGroups.page.recommendedHint', 'The tools people use most'), items: recommended });
    }
    return [...result, ...groupToolsByTask(entries, (e) => e.id, t)];
  }, [allItems, favoriteTools, toolSections, t]);

  const searchResults: Entry[] = useMemo(() => {
    if (!query.trim()) return [];
    return filterToolRegistryByQuery(toolRegistry, query)
      .filter(({ item: [id, tool] }) => isUsable(id, tool))
      .map(({ item: [id, tool] }) => ({ id, tool }));
  }, [query, toolRegistry, isUsable]);

  const isSearching = query.trim().length > 0;

  const choose = (entry: Entry) => {
    setOpened(false);
    if (entry.tool.link) {
      window.open(entry.tool.link, '_blank', 'noopener,noreferrer');
      return;
    }
    handleToolSelect(entry.id);
  };

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isSearching) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, searchResults.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && searchResults[activeIndex]) {
      e.preventDefault();
      choose(searchResults[activeIndex]);
    }
  };

  useEffect(() => {
    if (!isSearching) return;
    catalogRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isSearching]);

  const jumpTo = (sectionId: string) => {
    catalogRef.current?.querySelector(`[data-section="${sectionId}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const renderTile = (entry: Entry, active = false) => (
    <div key={entry.id} className="muc-alltools__tile" data-active={active ? 'true' : 'false'}>
      <button type="button" className="muc-alltools__tile-main" onClick={() => choose(entry)}>
        <span className="muc-alltools__tile-icon" aria-hidden="true">{entry.tool.icon}</span>
        <span className="muc-alltools__tile-text">
          <span className="muc-alltools__tile-name">
            {entry.tool.name}
            {entry.tool.versionStatus === 'alpha' && <span className="muc-alltools__badge">{t('toolPanel.alpha', 'Alpha')}</span>}
            {entry.tool.link && <LocalIcon icon="lucide:external-link" width="0.8rem" height="0.8rem" />}
          </span>
          <span className="muc-alltools__tile-desc">{entry.tool.description}</span>
        </span>
      </button>
      {!entry.tool.link && (
        <FavoriteStar isFavorite={isFavorite(entry.id)} onToggle={() => toggleFavorite(entry.id)} className={`muc-alltools__star${isFavorite(entry.id) ? ' is-favourite' : ''}`} size="sm" />
      )}
    </div>
  );

  return (
    <Modal
      opened={opened}
      onClose={() => setOpened(false)}
      withCloseButton={false}
      size="min(68rem, 94vw)"
      padding={0}
      radius="md"
      centered
      classNames={{ content: 'muc-alltools', body: 'muc-alltools__body' }}
      aria-label={t('toolGroups.page.title', 'All tools')}
    >
      <div className="muc-alltools__head">
        <LocalIcon icon="lucide:search" width="1.125rem" height="1.125rem" />
        <input
          type="search"
          className="muc-alltools__search"
          placeholder={t('toolGroups.page.searchPlaceholder', 'Search tools, for example "smaller" or "password"')}
          aria-label={t('toolGroups.page.title', 'All tools')}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
          onKeyDown={onSearchKey}
          data-autofocus
        />
        <kbd className="muc-alltools__kbd">Ctrl K</kbd>
        <button type="button" className="muc-alltools__close" onClick={() => setOpened(false)} aria-label={t('toolGroups.page.close', 'Close')}>
          <LocalIcon icon="lucide:x" width="1.125rem" height="1.125rem" />
        </button>
      </div>

      <div className="muc-alltools__layout">
        {!isSearching && (
          <nav className="muc-alltools__nav" aria-label={t('toolGroups.page.title', 'All tools')}>
            {browseSections.map((section) => (
              <button key={section.id} type="button" onClick={() => jumpTo(section.id)}>
                <span>{section.label}</span>
                <span className="muc-alltools__count">{section.items.length}</span>
              </button>
            ))}
          </nav>
        )}

        <div className="muc-alltools__catalog" ref={catalogRef}>
          {isSearching ? (
            searchResults.length === 0 ? (
              <p className="muc-alltools__empty">
                {t('toolGroups.page.empty', 'No tool matches that search. Try another word, for example "smaller" or "password".')}
              </p>
            ) : (
              <div className="muc-alltools__tiles">
                {searchResults.map((entry, index) => renderTile(entry, index === activeIndex))}
              </div>
            )
          ) : (
            browseSections.map((section) => (
              <section key={section.id} className="muc-alltools__section" data-section={section.id}>
                <div className="muc-alltools__section-head">
                  <h3>{section.label}</h3>
                  <p>{section.hint}</p>
                </div>
                <div className="muc-alltools__tiles">
                  {section.items.map((entry) => renderTile(entry))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
