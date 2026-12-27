import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

async function loadScript(name, libraries) {
  const source = await readFile(
    new URL(`./${name}.ts`, import.meta.url),
    'utf8',
  );
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: (id) => {
      if (!(id in libraries)) throw new Error(`Unexpected library: ${id}`);
      return { default: libraries[id], __esModule: true };
    },
  });
  return exports.default;
}

function mockDb(pages) {
  const calls = [];
  return {
    calls,
    db: {
      records(collection) {
        const request = { collection };
        const chain = {
          did(value) {
            request.did = value;
            return chain;
          },
          where(field, op, value) {
            request.filter = { field, op, value };
            return chain;
          },
          limit(value) {
            request.limit = value;
            return chain;
          },
          cursor(value) {
            request.cursor = value;
            return chain;
          },
          async run() {
            calls.push(request);
            return pages[request.cursor ?? 'first'];
          },
        };
        return chain;
      },
    },
  };
}

const row = (uri, record) => ({ uri, record, cid: null });
const plain = (value) => JSON.parse(JSON.stringify(value));

test('follows paginate and flatten v3 records using the authenticated DID', async () => {
  const mock = mockDb({
    first: {
      records: [row('at://one', { subject: 'did:one' })],
      cursor: 'next',
    },
    next: { records: [row('at://two', { subject: 'did:two' })] },
  });
  const handle = await loadScript('list-follows', { 'happyview.db': mock.db });
  assert.deepEqual(plain(await handle({}, {})), { records: [] });
  assert.deepEqual(plain(await handle({}, { caller_did: 'did:me' })), {
    records: [
      { uri: 'at://one', subject: 'did:one' },
      { uri: 'at://two', subject: 'did:two' },
    ],
  });
  assert.equal(mock.calls.length, 2);
  assert.equal(mock.calls[0].did, 'did:me');
  assert.equal(mock.calls[1].cursor, 'next');
});

test('repeated database cursors fail rather than loop', async () => {
  const mock = mockDb({
    first: { records: [], cursor: 'same' },
    same: { records: [], cursor: 'same' },
  });
  const handle = await loadScript('list-follows', { 'happyview.db': mock.db });
  await assert.rejects(
    handle({}, { caller_did: 'did:me' }),
    /repeated record cursor/,
  );
});

test('annotation cursor orders by descending creation time and ascending URI', async () => {
  const base = 'at://did:me/com.marginsbible.annotation/';
  const mock = mockDb({
    first: {
      records: [
        row(`${base}b`, { createdAt: '2026-01-02', comment: 'b', verses: [] }),
        row(`${base}a`, { createdAt: '2026-01-02', comment: 'a', verses: [] }),
        row(`${base}c`, { createdAt: '2026-01-01', comment: 'c', verses: [] }),
        row(`${base}bad`, {
          createdAt: '2026-01-03',
          comment: ' ',
          verses: [],
        }),
      ],
    },
  });
  const handle = await loadScript('list-my-annotations', {
    'happyview.db': mock.db,
  });
  const first = await handle({ limit: '1' }, { caller_did: 'did:me' });
  assert.equal(first.records[0].uri, `${base}a`);
  assert.equal(first.cursor, `2026-01-02\t${base}a`);
  const next = await handle(
    { limit: 1, cursor: first.cursor },
    { caller_did: 'did:me' },
  );
  assert.equal(next.records[0].uri, `${base}b`);
  await assert.rejects(
    handle({ cursor: 'bad' }, { caller_did: 'did:me' }),
    /Invalid cursor/,
  );
});

test('highlight and profile queries use v3 filters and flat records', async () => {
  const mock = mockDb({
    first: {
      records: [row('at://profile', { handle: 'alice', createdAt: 'now' })],
      cursor: 'next',
    },
  });
  const profile = await loadScript('list-profiles', {
    'happyview.db': mock.db,
  });
  assert.deepEqual(plain(await profile({ did: 'did:alice', limit: '2' })), {
    records: [{ uri: 'at://profile', handle: 'alice', createdAt: 'now' }],
    cursor: 'next',
  });
  assert.equal(mock.calls[0].did, 'did:alice');
  const highlights = await loadScript('list-highlights-for-chapter', {
    'happyview.db': mock.db,
  });
  await assert.rejects(
    highlights({ bookId: 'GEN/%', chapter: 1 }, { caller_did: 'did:me' }),
    /Invalid bookId/,
  );
});

test('batch profile lookup deduplicates DIDs and projects profile fields', async () => {
  const mock = mockDb({
    first: {
      records: [
        row('at://did:alice/profile/one', {
          handle: 'alice.test',
          createdAt: 'now',
          displayName: 'Alice',
          extra: 'not public',
        }),
      ],
    },
  });
  const handle = await loadScript('list-profiles-for-dids', {
    'happyview.db': mock.db,
  });
  const result = await handle({ dids: 'did:alice,did:alice' });
  assert.deepEqual(plain(result), {
    records: [
      {
        uri: 'at://did:alice/profile/one',
        handle: 'alice.test',
        createdAt: 'now',
        displayName: 'Alice',
      },
    ],
  });
  assert.equal(mock.calls.length, 1);
  await assert.rejects(handle({ dids: 'invalid' }), /Invalid DID/);
});

test('indexing hook forwards events and surfaces upstream errors', async () => {
  const requests = [];
  const http = {
    async post(url, options) {
      requests.push({ url, ...options });
      return { status: 200, body: '' };
    },
  };
  const handle = await loadScript('index-record', { 'happyview.http': http });
  const event = {
    uri: 'at://record',
    collection: 'collection',
    action: 'delete',
    record: null,
  };
  assert.equal(await handle(event), true);
  assert.deepEqual(JSON.parse(requests[0].body), event);
  http.post = async () => ({ status: 503, body: 'unavailable' });
  await assert.rejects(handle(event), /Annotation indexing failed \(503\)/);
});

test('recommendations are public and forward only pagination', async () => {
  const recommended = await loadScript('list-recommended-annotations', {
    'happyview.http': {
      async post(url, options) {
        assert.match(url, /\/annotations\/recommended$/);
        assert.deepEqual(JSON.parse(options.body), {
          limit: 2,
          cursor: 'first',
        });
        return { status: 200, body: '{"records":[],"cursor":"next"}' };
      },
    },
  });
  assert.deepEqual(
    plain(
      await recommended(
        { limit: '2', cursor: 'first', callerDid: 'did:me' },
        {},
      ),
    ),
    { records: [], cursor: 'next' },
  );
  await assert.rejects(recommended({ limit: 101 }, {}), /Invalid limit/);
});

test('indexer queries use only the authenticated caller and validate responses', async () => {
  const requests = [];
  const http = {
    async post(url, options) {
      requests.push(JSON.parse(options.body));
      return { status: 200, body: '{"records":[]}' };
    },
  };
  const chapter = await loadScript('list-annotations-for-chapter', {
    'happyview.http': http,
  });
  assert.deepEqual(plain(await chapter({ bookId: 'GEN', chapter: '1' }, {})), {
    records: [],
  });
  await chapter({ bookId: 'GEN', chapter: '2' }, { caller_did: 'did:me' });
  assert.deepEqual(requests[0], {
    callerDid: 'did:me',
    bookId: 'GEN',
    chapter: 2,
  });
  await assert.rejects(
    chapter({ bookId: 'GEN', chapter: '0' }, { caller_did: 'did:me' }),
    /Invalid chapter/,
  );
  const following = await loadScript('list-following-annotations', {
    'happyview.http': http,
  });
  http.post = async () => ({ status: 200, body: '{}' });
  await assert.rejects(
    following({}, { caller_did: 'did:me' }),
    /invalid record page/,
  );
});
