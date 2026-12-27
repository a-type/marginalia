import { TID } from '@atproto/common-web';
import { marginsbible, type Annotation } from '@marginsbible/atproto/lexicons';
import { z } from 'zod';
import { logger } from '../../logger';
import {
  getAuthenticatedHappyViewClient,
  getHappyViewSession,
} from '../atproto/client';
import { fetchXrpcRecordPage, parseAtRecordUri } from '../atproto/xrpc';
import type { BibleLocation } from '../bible/location';
import type { VerseId } from '../bible/verse';
import { isBookId, isValidVerseId, parseVerseId } from '../bible/verse';
import { AppError } from '../error';
import type {
  AnnotationRecord,
  AnnotationSyncPage,
  ChapterAnnotationSnapshot,
} from './collections';
import { getAnnotationChapterKeys } from './collections';

const uploadAnnotationSchema = z.object({
  rkey: z.string().refine(TID.is, 'Invalid annotation key'),
  verses: z
    .array(z.string().refine(isValidVerseId, 'Invalid annotation verse'))
    .min(1, 'Invalid annotation verses'),
  comment: z.string().trim().min(1, 'Annotation requires a comment'),
  translation: z.string().toLowerCase().optional(),
  createdAt: z
    .string()
    .refine(
      (value) => !Number.isNaN(Date.parse(value)),
      'Invalid annotation date',
    ),
});

export type UploadAnnotationInput = z.input<typeof uploadAnnotationSchema>;

const listChapterAnnotationsSchema = z.object({
  bookId: z.string().refine(isBookId, 'Invalid book ID'),
  chapter: z.number().int().positive(),
});

const listMyAnnotationsSchema = z.object({
  cursor: z.string().optional(),
});

const listFeedSchema = z.object({
  cursor: z.string().min(1).max(4096).optional(),
});

type FollowedAnnotation = AnnotationRecord & { authorDid: string };

const remoteAnnotationSchema = z
  .object({
    uri: z.string(),
    cid: z.string().nullish(),
    verses: z.array(z.object({ id: z.string() })),
    comment: z.string(),
    createdAt: z.string(),
  })
  .passthrough();

export async function uploadAnnotation({
  data,
}: {
  data: UploadAnnotationInput;
}) {
  const input = uploadAnnotationSchema.parse(data);
  const { client } = await getAuthenticatedHappyViewClient();
  const record = marginsbible.annotation.$build({
    verses: input.verses.map((id) => ({ id })),
    comment: input.comment,
    translation: input.translation,
    createdAt: input.createdAt as Annotation['createdAt'],
  });
  const response = await client.putRecord(record, input.rkey);
  return {
    uri: response.body.uri,
    cid: response.body.cid,
  };
}

export async function deleteAnnotation({ data }: { data: { uri: string } }) {
  const uriParts = parseAtRecordUri(data.uri, marginsbible.annotation.$nsid);
  if (!uriParts) {
    throw new AppError(AppError.Code.BadRequest, 'Invalid annotation URI');
  }

  const { session, client } = await getAuthenticatedHappyViewClient();
  if (uriParts.authorDid !== session.did) {
    throw new AppError(
      AppError.Code.Forbidden,
      "Cannot delete another account's annotation",
    );
  }

  await client.deleteRecord(marginsbible.annotation.$nsid, uriParts.rkey, {
    repo: session.did,
  });
}

export async function listChapterAnnotations({
  data,
}: {
  data: z.input<typeof listChapterAnnotationsSchema>;
}): Promise<ChapterAnnotationSnapshot> {
  const location = listChapterAnnotationsSchema.parse(data);
  const session = await getHappyViewSession();
  if (!session) return { annotations: [] };

  const page = await fetchXrpcRecordPage(
    session,
    marginsbible.annotation.listForChapter.$nsid,
    {
      bookId: location.bookId,
      chapter: String(location.chapter),
    },
  );
  return sortAnnotationSnapshot(parseAnnotationRecords(page.records, location));
}

export async function listMyAnnotationsPage({
  data,
}: {
  data: z.input<typeof listMyAnnotationsSchema>;
}): Promise<AnnotationSyncPage> {
  const { cursor } = listMyAnnotationsSchema.parse(data);
  const session = await getHappyViewSession();
  if (!session) return { annotations: [] };

  const page = await fetchXrpcRecordPage(
    session,
    marginsbible.annotation.listMine.$nsid,
    {
      limit: '100',
      ...(cursor ? { cursor } : {}),
    },
  );
  const snapshot = sortAnnotationSnapshot(
    parseAnnotationRecords(page.records, undefined, session.did),
  );
  return { ...snapshot, cursor: page.cursor };
}

export async function listRecommendedAnnotationsPage({
  data,
}: {
  data: z.input<typeof listFeedSchema>;
}): Promise<{ annotations: FollowedAnnotation[]; cursor?: string }> {
  const { cursor } = listFeedSchema.parse(data);
  const page = await fetchXrpcRecordPage(
    null,
    marginsbible.annotation.listRecommended.$nsid,
    cursor ? { cursor } : {},
  );
  return { ...parseAnnotationRecords(page.records), cursor: page.cursor };
}

export async function listFollowingAnnotationsPage({
  data,
}: {
  data: z.input<typeof listFeedSchema>;
}): Promise<{ annotations: FollowedAnnotation[]; cursor?: string }> {
  const { cursor } = listFeedSchema.parse(data);
  const session = await getHappyViewSession();
  if (!session) return { annotations: [] };

  const page = await fetchXrpcRecordPage(
    session,
    marginsbible.annotation.listFollowing.$nsid,
    cursor ? { cursor } : {},
  );
  return { ...parseAnnotationRecords(page.records), cursor: page.cursor };
}

function parseAnnotationRecords(
  candidates: unknown[],
  location?: BibleLocation,
  expectedAuthorDid?: string,
) {
  const annotations = new Map<string, FollowedAnnotation>();

  for (const candidate of candidates) {
    const parsed = remoteAnnotationSchema.safeParse(candidate);
    if (!parsed.success) {
      logger.warn('Skipping malformed HappyView annotation record', candidate);
      continue;
    }

    const uriParts = parseAtRecordUri(
      parsed.data.uri,
      marginsbible.annotation.$nsid,
    );
    if (!uriParts) {
      logger.warn(
        'Skipping HappyView annotation with invalid AT URI',
        parsed.data.uri,
      );
      continue;
    }
    if (expectedAuthorDid && uriParts.authorDid !== expectedAuthorDid) {
      logger.warn(
        'Skipping HappyView annotation from an unexpected author',
        parsed.data.uri,
      );
      continue;
    }

    let record: Annotation;
    try {
      record = marginsbible.annotation.$parse(parsed.data);
    } catch (error) {
      logger.warn(
        'Skipping invalid HappyView annotation record',
        parsed.data.uri,
        error,
      );
      continue;
    }

    const comment = record.comment.trim();
    if (!comment) {
      logger.warn(
        'Skipping HappyView annotation with an empty comment',
        parsed.data.uri,
      );
      continue;
    }

    const verses = new Map<VerseId, ReturnType<typeof parseVerseId>>();
    for (const verse of record.verses) {
      const verseId = verse.id;
      if (!isValidVerseId(verseId)) {
        logger.warn(
          'Skipping invalid verse in HappyView annotation',
          parsed.data.uri,
          verseId,
        );
        continue;
      }
      const parsedVerse = parseVerseId(verseId);
      if (
        Number.isSafeInteger(parsedVerse.chapter) &&
        Number.isSafeInteger(parsedVerse.verse) &&
        (!location ||
          (parsedVerse.bookId === location.bookId &&
            parsedVerse.chapter === location.chapter))
      ) {
        verses.set(verseId, parsedVerse);
      }
    }

    if (verses.size === 0) continue;
    const orderedVerses = [...verses.entries()]
      .sort(
        ([, left], [, right]) =>
          left.chapter - right.chapter || left.verse - right.verse,
      )
      .map(([verseId]) => verseId);
    const firstVerse = parseVerseId(orderedVerses[0]);

    annotations.set(parsed.data.uri, {
      id: parsed.data.uri,
      rkey: uriParts.rkey,
      uri: parsed.data.uri,
      cid: parsed.data.cid ?? null,
      authorDid: uriParts.authorDid,
      bookId: location?.bookId ?? firstVerse.bookId,
      chapter: location?.chapter ?? firstVerse.chapter,
      chapterKeys: getAnnotationChapterKeys(orderedVerses),
      verses: orderedVerses,
      comment,
      translation: record.translation?.toLowerCase(),
      createdAt: record.createdAt,
      status: 'synced',
      syncError: null,
    });
  }

  return {
    annotations: [...annotations.values()],
  };
}

function sortAnnotationSnapshot(snapshot: ChapterAnnotationSnapshot) {
  snapshot.annotations.sort((left, right) =>
    right.createdAt.localeCompare(left.createdAt),
  );
  return snapshot;
}
