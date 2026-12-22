import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { TranslationManifest } from '../../lib/bible/manifests';
import {
  importTranslation,
  previewTranslation,
  removeTranslation,
} from '../../lib/bible/translation-jobs';
import { requestPersistence } from './translationManagerUtils';
import { showActionError } from '../showActionError';

export function useTranslationImport() {
  const [draft, setDraft] = useState<{
    file: File;
    manifest: TranslationManifest;
  }>();
  const preview = useMutation({
    networkMode: 'always',
    mutationFn: previewTranslation,
    onError: showActionError,
    onSuccess: (manifest, file) => setDraft({ file, manifest }),
  });
  const importJob = useMutation({
    networkMode: 'always',
    mutationFn: async (value: NonNullable<typeof draft>) => {
      requestPersistence();
      await importTranslation(
        value.file,
        value.manifest.title,
        value.manifest.id,
      );
    },
    onSuccess: () => setDraft(undefined),
    onError: showActionError,
  });
  const selectFile = (file?: File) => {
    setDraft(undefined);
    importJob.reset();
    if (file) preview.mutate(file);
  };
  const cancelImport = () => {
    if (draft && importJob.isPending)
      void removeTranslation(draft.manifest.id).catch(showActionError);
    setDraft(undefined);
  };
  return { draft, setDraft, preview, importJob, selectFile, cancelImport };
}
