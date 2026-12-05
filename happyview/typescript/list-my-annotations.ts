import db from 'happyview.db';

export default async function handle(
  input: { limit?: string | number; cursor?: string },
  ctx: { caller_did?: string },
) {
  if (!ctx.caller_did) return { records: [] };
  const limit = input.limit === undefined ? 100 : Number(input.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new Error('Invalid limit');
  const cursor =
    input.cursor === undefined
      ? null
      : /^([^\t]*)\t(at:\/\/[^/]+\/com\.marginsbible\.annotation\/[^/]+)$/.exec(
          input.cursor,
        );
  if (input.cursor !== undefined && !cursor) throw new Error('Invalid cursor');

  const records: Array<
    Record<string, unknown> & { uri: string; createdAt: string }
  > = [];
  const cursors = new Set<string>();
  let pageCursor: string | undefined;
  do {
    const page = await db
      .records('com.marginsbible.annotation')
      .did(ctx.caller_did)
      .limit(100)
      .cursor(pageCursor)
      .run();
    for (const { record, uri } of page.records) {
      if (
        typeof record.createdAt !== 'string' ||
        typeof record.comment !== 'string' ||
        !/\S/.test(record.comment) ||
        !Array.isArray(record.verses)
      )
        continue;
      if (
        cursor &&
        !(
          record.createdAt < cursor[1] ||
          (record.createdAt === cursor[1] && uri > cursor[2])
        )
      )
        continue;
      records.push({ ...record, uri, createdAt: record.createdAt });
    }
    pageCursor = page.cursor;
    if (pageCursor && cursors.has(pageCursor))
      throw new Error('HappyView returned a repeated record cursor');
    if (pageCursor) cursors.add(pageCursor);
  } while (pageCursor);
  records.sort((a, b) =>
    a.createdAt === b.createdAt
      ? a.uri < b.uri
        ? -1
        : a.uri > b.uri
          ? 1
          : 0
      : a.createdAt > b.createdAt
        ? -1
        : 1,
  );
  const page = records.slice(0, limit);
  const last = page[page.length - 1];
  return {
    records: page,
    ...(records.length > limit
      ? { cursor: `${last.createdAt}\t${last.uri}` }
      : {}),
  };
}
