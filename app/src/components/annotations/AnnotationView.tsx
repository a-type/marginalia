import { Box, Button, Dialog, Icon, Text, toast } from '@a-type/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { m } from '#/paraglide/messages';
import type { AnnotationRecord } from '../../lib/annotations/collections';
import { setAnnotationLike } from '../../lib/annotations/likes';
import { isTranslationId } from '../../lib/bible/source';
import {
  annotationLikeQueryOptions,
  recommendedAnnotationsQueryKey,
} from '../../queries/social';
import { readerManifestQueryOptions } from '../../queries/translations';
import { useSelectTranslation } from '../bible/useSelectTranslation';
import { retryQuery } from '../showActionError';
import { readerRoute } from './AnnotationPane';
import cls from './AnnotationView.module.css';

export interface AnnotationViewProps {
  accountDid: string | null;
  annotation: AnnotationRecord;
  onClose: () => void;
  onAdd: () => void;
  onDelete?: () => void;
  deletePending?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
}

export function AnnotationView({
  accountDid,
  annotation,
  onClose,
  onAdd,
  onDelete,
  deletePending = false,
  onPrevious,
  onNext,
}: AnnotationViewProps) {
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <Box
        gap
        col
        p="sm"
        items="stretch"
        full="width"
        className={cls.root}
        role="note"
      >
        <Box gap="sm" justify="between">
          <Button onClick={onAdd}>
            <Icon name="add_note" /> {m.annotation_add()}
          </Button>
          <Box gap="sm" items="center">
            {onDelete && (
              <Button
                aria-label={m.annotation_delete()}
                disabled={deletePending}
                onClick={() => setDeleteOpen(true)}
              >
                <Icon name="trash" />
              </Button>
            )}
            {onPrevious && onNext && (
              <>
                <Button
                  aria-label={m.annotation_previous()}
                  onClick={onPrevious}
                >
                  <Icon name="arrowLeft" />
                </Button>
                <Button aria-label={m.annotation_next()} onClick={onNext}>
                  <Icon name="arrowRight" />
                </Button>
              </>
            )}
            <Button aria-label={m.annotation_close()} onClick={onClose}>
              <Icon name="x" />
            </Button>
          </Box>
        </Box>
        <AnnotationTranslationNote translation={annotation.translation} />
        <span className={cls.comment}>{annotation.comment}</span>
        {accountDid &&
          annotation.authorDid &&
          annotation.authorDid !== accountDid &&
          annotation.uri &&
          annotation.cid && (
            <AnnotationLikeButton
              key={accountDid}
              accountDid={accountDid}
              uri={annotation.uri}
              cid={annotation.cid}
            />
          )}
      </Box>
      {onDelete && (
        <Dialog
          open={deleteOpen}
          onOpenChange={(open) => {
            if (!open && !deletePending) setDeleteOpen(false);
          }}
        >
          <Dialog.Content>
            <Dialog.Title>{m.annotation_delete_confirm()}</Dialog.Title>
            <Dialog.Description>
              {m.annotation_delete_description()}
            </Dialog.Description>
            <Dialog.Actions>
              <Dialog.Close disabled={deletePending}>
                {m.annotation_cancel()}
              </Dialog.Close>
              <Button
                disabled={deletePending}
                emphasis="light"
                color="attention"
                onClick={onDelete}
              >
                <Icon name="trash" /> {m.annotation_delete()}
              </Button>
            </Dialog.Actions>
          </Dialog.Content>
        </Dialog>
      )}
    </>
  );
}

function AnnotationLikeButton({
  accountDid,
  uri,
  cid,
}: {
  accountDid: string;
  uri: string;
  cid: string;
}) {
  const client = useQueryClient();
  const options = annotationLikeQueryOptions(accountDid, uri);
  const like = useQuery(options);
  const mutation = useMutation({
    mutationFn: (liked: boolean) =>
      setAnnotationLike(accountDid, uri, cid, liked),
    onError: () => {
      toast.error(m.annotation_like_error());
    },
    onSuccess: async (liked) => {
      await client.cancelQueries({ queryKey: options.queryKey });
      client.setQueryData(options.queryKey, liked);
      await client.invalidateQueries({
        queryKey: recommendedAnnotationsQueryKey,
      });
    },
  });

  if (like.isError) {
    return (
      <Box gap="sm" items="center">
        <span role="alert">{m.annotation_like_error()}</span>
        <Button
          size="small"
          onClick={() => retryQuery(like.refetch, m.annotation_like_error())}
        >
          {m.social_feed_retry()}
        </Button>
      </Box>
    );
  }
  return (
    <Box gap="sm" items="center">
      <Button
        size="small"
        toggled={like.data ?? false}
        loading={like.isPending || mutation.isPending}
        onClick={() => mutation.mutate(!like.data)}
      >
        {m.annotation_like()}
      </Button>
    </Box>
  );
}

function AnnotationTranslationNote({ translation }: { translation?: string }) {
  const { location, translationId } = readerRoute.useLoaderData();
  const code = translation?.toLowerCase();
  const shouldShow =
    !!code && isTranslationId(code) && code !== translationId.toLowerCase();
  const manifest = useQuery({
    ...readerManifestQueryOptions(code ?? ''),
    enabled: shouldShow,
  });
  const changeTranslation = useSelectTranslation({
    bookId: location.bookId,
    chapter: location.chapter,
  });

  if (!shouldShow || !manifest.data || !code) return null;

  return (
    <Box gap="sm" items="center">
      <Text emphasis="secondary">
        {m.annotation_translation_note({ translation: manifest.data.title })}
      </Text>
      <Button
        size="small"
        emphasis="ghost"
        loading={changeTranslation.isPending}
        onClick={() => changeTranslation.mutate(code)}
      >
        {m.annotation_translation_view()}
      </Button>
    </Box>
  );
}
