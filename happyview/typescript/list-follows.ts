import db from 'happyview.db';

export default async function handle(
  _input: unknown,
  ctx: { caller_did?: string },
) {
  if (!ctx.caller_did) return { records: [] };
  const records: Record<string, unknown>[] = [];
  const cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await db
      .records('com.marginsbible.follow')
      .did(ctx.caller_did)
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
