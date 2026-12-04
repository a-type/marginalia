import { Select } from '@a-type/ui';
import { useState } from 'react';

import { m } from '#/paraglide/messages';
import { translationShortCode } from '../../lib/bible/manifests';
import {
  readRecentTranslations,
  storeTranslationId,
} from '../../lib/bible/source';
import type { BookId } from '../../lib/bible/verse';
import { useWebSearchProvider } from '../../lib/useWebSearchProvider';
import {
  getChapterWebSearchUrl,
  getVerseWebSearchUrl,
} from '../../lib/webSearch';
import { useSelectedVerseIds } from '../annotations/VerseSelection';
import { TranslationManagerDialog } from '../settings/TranslationManagerDialog';
import cls from './ReaderTranslationSelect.module.css';
import { useSelectTranslation } from './useSelectTranslation';

const manageTranslationsOption = '__manage_translations__';
const webSearchOption = '__web_search__';

export function ReaderTranslationSelect({
  bookId,
  chapter,
  translationId,
  title,
}: {
  bookId: BookId;
  chapter: number;
  translationId: string;
  title: string;
}) {
  const [announcement, setAnnouncement] = useState('');
  const [showTranslationManager, setShowTranslationManager] = useState(false);
  const [open, setOpen] = useState(false);
  const selectedVerses = useSelectedVerseIds();
  const [webSearchProvider] = useWebSearchProvider();
  const changeTranslation = useSelectTranslation({
    bookId,
    chapter,
    onChange({ translation, book, chapter: nextChapter }) {
      storeTranslationId(translation);
      setAnnouncement(
        book !== bookId || nextChapter !== chapter
          ? m.translation_location_changed()
          : '',
      );
    },
  });
  const recentTranslations = [
    { id: translationId, title },
    ...readRecentTranslations(),
  ]
    .filter(
      (translation, index, translations) =>
        translations.findIndex((entry) => entry.id === translation.id) ===
        index,
    )
    .slice(0, 3);
  const translationOptions = [
    ...recentTranslations.map((translation) => translation.id),
    manageTranslationsOption,
    webSearchOption,
  ];
  const translationById = new Map(
    recentTranslations.map((translation) => [translation.id, translation]),
  );
  const translationShortId = translationShortCode(translationId);

  return (
    <>
      <Select
        items={translationOptions.map((id) => ({
          label:
            id === manageTranslationsOption
              ? m.translation_more()
              : id === webSearchOption
                ? m.web_search_open()
                : (translationById.get(id)?.title ?? id),
          value: id,
        }))}
        modal={false}
        value={translationId}
        open={open}
        onOpenChange={setOpen}
        onValueChange={(value, eventDetails) => {
          if (!value) return;
          if (eventDetails.reason !== 'item-press') return;
          setOpen(false);
          if (value === manageTranslationsOption) {
            setShowTranslationManager(true);
            return;
          }
          if (value === webSearchOption) {
            const url = selectedVerses.length
              ? getVerseWebSearchUrl(selectedVerses, webSearchProvider)
              : getChapterWebSearchUrl(bookId, chapter, webSearchProvider);
            window.open(url, '_blank', 'noopener,noreferrer');
            return;
          }
          if (translationById.has(value)) changeTranslation.mutate(value);
        }}
      >
        <Select.Trigger
          className={cls.input}
          placeholder={m.translation_label()}
          aria-label={m.translation_label()}
          emphasis="ghost"
        >
          {translationShortId}
        </Select.Trigger>
        <Select.Content sideOffset={8} align="end" className={cls.content}>
          {recentTranslations.map(({ id }) => (
            <Select.Item
              key={id}
              value={id}
              className={cls.option}
              disabled={changeTranslation.isPending}
            >
              {translationById.get(id)?.title ?? id}
            </Select.Item>
          ))}
          <Select.Item
            value={manageTranslationsOption}
            className={cls.manageOption}
          >
            {m.translation_more()}
          </Select.Item>
          <Select.Separator />
          <Select.Group>
            <Select.Item value={webSearchOption}>
              {m.web_search_open()}
            </Select.Item>
          </Select.Group>
        </Select.Content>
      </Select>
      {changeTranslation.error && (
        <p className={cls.status} role="alert">
          {m.translation_unavailable()} {changeTranslation.error.message}
        </p>
      )}
      <TranslationManagerDialog
        open={showTranslationManager}
        onOpenChange={setShowTranslationManager}
        onSelect={(translation) => {
          setShowTranslationManager(false);
          setOpen(false);
          changeTranslation.mutate(translation.id);
        }}
      />
      {announcement && (
        <p className={cls.status} role="status">
          {announcement}
        </p>
      )}
    </>
  );
}
