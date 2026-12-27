import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

async function runProvisioning(port, overrides = {}) {
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL('./provision-happyview.mjs', import.meta.url))],
    {
      env: {
        PATH: process.env.PATH,
        APP_URL: 'http://127.0.0.1:7654',
        HAPPYVIEW_BASE_URL: `http://127.0.0.1:${port}/api`,
        HAPPYVIEW_ADMIN_KEY: 'test-admin-key',
        ANNOTATION_INDEXER_URL:
          'http://annotation-indexer.railway.internal:3000',
        ...overrides,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  let output = '';
  child.stdout.on('data', (data) => {
    output += data;
  });
  child.stderr.on('data', (data) => {
    output += data;
  });
  const [code] = await once(child, 'close');
  return { code, output };
}

it('installs v3 plugins and provisions TypeScript hooks before backfill', async () => {
  const calls = [];
  const server = createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    const body = text ? JSON.parse(text) : undefined;
    calls.push({ path: request.url, method: request.method, body });
    response.setHeader('content-type', 'application/json');
    if (request.url === '/api/config') {
      response.end(JSON.stringify({ version: '3.0.0-beta.51' }));
    } else if (request.url === '/api/admin/settings/xrpc-proxy') {
      response.end(
        JSON.stringify({
          mode: 'open',
          nsids: [],
          routing: 'serviceproxy',
        }),
      );
    } else if (
      request.url === '/api/admin/plugins' &&
      request.method === 'GET'
    ) {
      response.end(JSON.stringify({ plugins: [] }));
    } else if (request.url === '/api/admin/plugins/preview') {
      response.end(
        JSON.stringify({
          id: body.registry.name,
          capabilities: { declared: [] },
          registry: { version: '1.0.0-beta.3' },
        }),
      );
    } else if (request.url === '/api/admin/api-clients') {
      response.end(JSON.stringify({ client_key: 'hvc_test_public_key' }));
    } else {
      response.end('{}');
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  try {
    const { code, output } = await runProvisioning(port);
    expect(code, output).toBe(0);
    const scriptCalls = calls.filter(
      (call) => call.path === '/api/admin/scripts',
    );
    expect(
      scriptCalls.every((call) => call.body.script_type === 'typescript'),
    ).toBe(true);
    const pluginInstalls = calls.filter(
      (call) => call.path === '/api/admin/plugins' && call.method === 'POST',
    );
    expect(pluginInstalls.map((call) => call.body.registry.name)).toEqual([
      'happyview-typescript',
      'happyview-db',
      'happyview-http',
    ]);
    const previews = calls.filter(
      (call) => call.path === '/api/admin/plugins/preview',
    );
    expect(previews).toHaveLength(3);
    for (const [index, preview] of previews.entries()) {
      expect(preview.body.registry.version).toBe('1.0.0-beta.3');
      expect(preview.body.registry).not.toHaveProperty('channel');
      expect(pluginInstalls[index].body.registry).toEqual({
        ...preview.body.registry,
        expected_version: '1.0.0-beta.3',
      });
    }
    expect(calls.indexOf(pluginInstalls[2])).toBeLessThan(
      calls.indexOf(scriptCalls[0]),
    );
    const hooks = scriptCalls.filter((call) =>
      call.body.id.startsWith('record.index:'),
    );
    expect(hooks.map((call) => call.body.id)).toEqual([
      'record.index:com.marginsbible.annotation',
      'record.index:com.marginsbible.follow',
      'record.index:com.marginsbible.like',
    ]);
    const firstBackfill = calls.findIndex((call) => call.body?.backfill);
    for (const hook of hooks) {
      expect(calls.indexOf(hook)).toBeLessThan(firstBackfill);
    }
    const chapterQuery = scriptCalls.find(
      (call) =>
        call.body.id ===
        'xrpc.query:com.marginsbible.annotation.listForChapter',
    );
    const feedNsid = 'com.marginsbible.annotation.listFollowing';
    const feedQuery = scriptCalls.find(
      (call) => call.body.id === `xrpc.query:${feedNsid}`,
    );
    for (const script of [...hooks, chapterQuery, feedQuery]) {
      expect(script.body.body).toContain(
        '"http://annotation-indexer.railway.internal:3000"',
      );
      expect(script.body.body).not.toContain('__ANNOTATION_INDEXER_URL__');
    }
    expect(chapterQuery.body.body).toContain('callerDid: ctx.caller_did');
    expect(feedQuery.body.body).toContain('callerDid: ctx.caller_did');
    expect(feedQuery.body.body).toContain('/annotations/following');
    expect(
      calls
        .filter((call) => call.path === '/api/admin/lexicons')
        .every((call) => !('target_collection' in call.body)),
    ).toBe(true);
    expect(
      scriptCalls.some(
        (call) => call.body.id === 'xrpc.query:com.marginsbible.profile.list',
      ),
    ).toBe(true);
    const client = calls.find(
      (call) =>
        call.path === '/api/admin/api-clients' && call.method === 'POST',
    ).body;
    expect(client).toMatchObject({
      client_uri: 'http://127.0.0.1:7654',
      redirect_uris: ['http://127.0.0.1:7654/oauth/callback'],
      allowed_origins: ['http://127.0.0.1:7654'],
      client_type: 'public',
    });
    const clientId = new URL(client.client_id_url);
    expect(clientId.origin).toBe('http://localhost');
    expect(clientId.searchParams.get('scope')).toContain(`lxm=${feedNsid}`);
    expect(clientId.searchParams.get('redirect_uri')).toBe(
      'http://127.0.0.1:7654/oauth/callback',
    );
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

it('updates the configured public client instead of creating another', async () => {
  const calls = [];
  const client = {
    id: 'existing-client',
    name: 'Margins Bible',
    client_key: 'hvc_existing',
    scopes: 'outdated',
  };
  const server = createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    const body = text ? JSON.parse(text) : undefined;
    calls.push({ path: request.url, method: request.method, body });
    response.setHeader('content-type', 'application/json');
    if (request.url === '/api/config') {
      response.end(JSON.stringify({ version: '3.0.0-beta.51' }));
    } else if (request.url === '/api/admin/settings/xrpc-proxy') {
      response.end(
        JSON.stringify({ mode: 'open', nsids: [], routing: 'serviceproxy' }),
      );
    } else if (
      request.url === '/api/admin/plugins' &&
      request.method === 'GET'
    ) {
      response.end(
        JSON.stringify({
          plugins: [
            { id: 'happyview-typescript', enabled: true },
            { id: 'happyview-db', enabled: true },
            { id: 'happyview-http', enabled: true },
          ],
        }),
      );
    } else if (request.url === '/api/admin/api-clients') {
      response.end(JSON.stringify([client]));
    } else if (request.url === '/api/admin/api-clients/existing-client') {
      if (request.method === 'PUT') client.scopes = body.scopes;
      response.end(JSON.stringify(client));
    } else {
      response.end('{}');
    }
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const { code, output } = await runProvisioning(server.address().port, {
      VITE_HAPPYVIEW_CLIENT_KEY: 'hvc_existing',
    });
    expect(code, output).toBe(0);
    expect(
      calls.some(
        (call) =>
          call.path === '/api/admin/api-clients' && call.method === 'POST',
      ),
    ).toBe(false);
    const update = calls.find(
      (call) =>
        call.path === '/api/admin/api-clients/existing-client' &&
        call.method === 'PUT',
    );
    expect(update.body.scopes).toContain(
      'com.marginsbible.annotation.listForChapter',
    );
    expect(update.body.scopes).toContain('action=delete');
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

it.each([
  {
    reason: 'unexpected capabilities',
    declared: [{ name: 'database:write' }],
    version: '1.0.0-beta.3',
  },
  { reason: 'a different version', declared: [], version: '1.0.0-beta.4' },
])('refuses a plugin preview with $reason', async ({ declared, version }) => {
  const calls = [];
  const server = createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    const body = text ? JSON.parse(text) : undefined;
    calls.push({ path: request.url, method: request.method });
    response.setHeader('content-type', 'application/json');
    if (request.url === '/api/config') {
      response.end(JSON.stringify({ version: '3.0.0-beta.51' }));
    } else if (request.url === '/api/admin/settings/xrpc-proxy') {
      response.end(
        JSON.stringify({ mode: 'open', nsids: [], routing: 'serviceproxy' }),
      );
    } else if (
      request.url === '/api/admin/plugins' &&
      request.method === 'GET'
    ) {
      response.end(JSON.stringify({ plugins: [] }));
    } else if (request.url === '/api/admin/plugins/preview') {
      response.end(
        JSON.stringify({
          id: body.registry.name,
          capabilities: { declared },
          registry: { version },
        }),
      );
    } else {
      response.end('{}');
    }
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const { code, output } = await runProvisioning(server.address().port);
    expect(code).not.toBe(0);
    expect(output).toContain('Unexpected capabilities or version');
    expect(calls.some((call) => call.path === '/api/admin/scripts')).toBe(
      false,
    );
    expect(
      calls.some(
        (call) => call.path === '/api/admin/plugins' && call.method === 'POST',
      ),
    ).toBe(false);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

it.each(['2.15.0', '3.0.0-beta.40'])(
  'rejects incompatible HappyView %s before changing its configuration',
  async (version) => {
    const calls = [];
    const server = createServer((request, response) => {
      calls.push({ path: request.url, method: request.method });
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ version }));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const { code, output } = await runProvisioning(server.address().port);
      expect(code).not.toBe(0);
      expect(output).toContain('Margins requires HappyView 3.0.0-beta.51');
      expect(output).toContain(version);
      expect(calls.map((call) => call.path)).toEqual([
        '/health',
        '/api/config',
      ]);
      expect(calls.every((call) => call.method === 'GET')).toBe(true);
    } finally {
      server.closeAllConnections();
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  },
);
