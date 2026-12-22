import { XrpcResponseError } from '@atproto/lex';
import { marginsbible } from '@marginsbible/atproto/lexicons';
import { getAuthenticatedHappyViewClient } from '../atproto/client';
import { parseAtRecordUri } from '../atproto/xrpc';
import { AppError } from '../error';

const Like = marginsbible.like;

async function likeTarget(accountDid: string, uri: string) {
  const annotation = parseAtRecordUri(uri, marginsbible.annotation.$nsid);
  if (!annotation) {
    throw new AppError(AppError.Code.BadRequest, 'Invalid annotation URI');
  }
  const { session, client } = await getAuthenticatedHappyViewClient();
  if (accountDid !== session.did || annotation.authorDid === session.did) {
    throw new AppError(AppError.Code.Forbidden, 'Cannot like this annotation');
  }
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(uri),
  );
  const rkey = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return { client, rkey };
}

export async function getAnnotationLike(accountDid: string, uri: string) {
  const { client, rkey } = await likeTarget(accountDid, uri);
  try {
    const { value } = await client.get(Like, { rkey });
    if (value.subject.uri !== uri) {
      throw new AppError(AppError.Code.Conflict, 'Unexpected like subject');
    }
    return true;
  } catch (error) {
    if (
      error instanceof XrpcResponseError &&
      error.error === 'RecordNotFound'
    ) {
      return false;
    }
    throw error;
  }
}

export async function setAnnotationLike(
  accountDid: string,
  uri: string,
  cid: string,
  liked: boolean,
) {
  const { client, rkey } = await likeTarget(accountDid, uri);
  if (liked) {
    const record = Like.$parse({
      $type: Like.$nsid,
      subject: { uri, cid },
      createdAt: new Date().toISOString(),
    });
    await client.putRecord(record, rkey);
  } else {
    await client.deleteRecord(Like.$nsid, rkey);
  }
  return liked;
}
