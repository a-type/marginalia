import db from 'happyview.db';

export default async function handle(
  input: { bookId?: string; chapter?: string | number },
  ctx: { caller_did?: string },
) {
  if (!ctx.caller_did) return { records: [] };
  const chapter = Number(input.chapter);
  if (
    typeof input.bookId !== 'string' ||
    !/^[A-Za-z0-9_-]+$/.test(input.bookId)
  ) {
    throw new Error('Invalid bookId');
  }
  if (!Number.isSafeInteger(chapter) || chapter < 1)
    throw new Error('Invalid chapter');
  const records: Record<string, unknown>[] = [];
  const cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await db
      .records('com.marginsbible.highlight')
      .did(ctx.caller_did)
      .where('verse.id', 'like', `${input.bookId}/${chapter}:%`)
      .limit(100)
      .cursor(cursor)
      .run();
    records.push(
      ...page.records.map(({ record, uri }) => ({ ...record, uri })),
    );
    cursor = page.cursor;
    if (cursor && cursors.has(cursor))
      throw new Error('HappyView returned a repeated record cursor');
    if (cursor) cursors.add(cursor);
  } while (cursor);
  return { records };
}
