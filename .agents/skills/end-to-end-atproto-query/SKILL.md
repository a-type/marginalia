---
name: end-to-end-atproto-query
description: >
  Create or change an end-to-end ATProto query in Margins. Use when adding a
  query lexicon or wiring a query through HappyView TypeScript, provisioning,
  server functions, and TanStack React Query queryOptions.
---

# End-to-End ATProto Query Workflow

Use this workflow when a query must be available through Margins's HappyView
XRPC service and consumed by the application. Keep the lexicon, script result,
server function, and React Query result shape aligned.

## 1. Trace The Existing Pattern

- Read the relevant record lexicon, a nearby query lexicon, and the closest
  implementation in `happyview/typescript/`, `src/lib/`, `src/queries/`, and
  `scripts/provision-happyview.mjs`.
- Confirm whether the query is caller-scoped or public, which collection it
  reads, and the exact records or response shape its caller expects.
- Reuse the existing XRPC helpers and generated lexicon modules. Do not create
  duplicate collection IDs, NSIDs, validators, or pagination conventions.

## 2. Define The Query Lexicon

- Add or update the query JSON in `lexicons/` using the canonical NSID as its
  filename and `id`.
- Declare every accepted parameter and the output record/object shape in the
  lexicon. Use the actual wire casing and ATProto formats used by the records.
- If the query takes no inputs, define the query without inventing parameters;
  rely on `ctx.caller_did` for authenticated caller scope when appropriate.
- Regenerate TypeScript with `pnpm lexicons`. Never hand-edit `src/lexicons/`.

## 3. Implement The HappyView TypeScript Query

- Add a TypeScript file under `happyview/typescript/` with a default-exported
  `handle(input, ctx)` function. The script ID used at provisioning must be
  `xrpc.query:<lexicon-nsid>`.
- Use HappyView's `ctx.caller_did` for authenticated caller scope. Return the
  lexicon-compatible empty result for unauthenticated callers when that is the
  established behavior; never accept a caller DID parameter as authorization.
- Import `happyview.db` and read records using `db.records(collection)`, with
  validated lexicon parameters. Page through all results when the query contract
  requires all records: use a bounded page limit, advance the cursor, and reject
  a repeated cursor.
- Library reads return envelopes with the body in `record`; flatten each into
  `{ ...record, uri }` when the XRPC client expects flat records. Return
  JavaScript arrays for record pages. Validate inputs before using them in query
  filters or SQL. Do not concatenate untrusted values into raw SQL.
- Keep the returned fields and record validation consistent with the generated
  lexicon and the TypeScript server function.

## 4. Register Provisioning

Update `scripts/provision-happyview.mjs`:

- Add a `scripts` entry with ID `xrpc.query:<queryNsid>`, the TypeScript
  filename, and a useful description.
- Name the collection in the script. v3 has no `target_collection`, and a list
  query without a script returns 501.

The provisioning loop installs both lexicons and scripts. Do not manually
register the query elsewhere unless the current HappyView setup requires an
additional deployment surface. Do not run `pnpm happyview:provision` against a
live service unless explicitly requested.

## 5. Add The Server Query Function

- Implement the function in the owning module under `src/lib/` and export it
  for the query options module. Keep transport/session handling in the
  appropriate ATProto helper boundary.
- Import generated lexicon NSIDs, parsers, builders, or validators instead of
  duplicating protocol identifiers and record shapes.
- Validate input at the application boundary, enforce authentication where
  required, parse returned records, and return a typed application-level value.
  Skip or report malformed records consistently with nearby code.
- Use the existing HappyView XRPC helpers for pagination and request behavior;
  keep query/domain code out of UI components.

## 6. Define React Query Options

- Add an exported `queryOptions` definition in the owning module under
  `src/queries/` and call it from consumers rather than duplicating keys or
  query functions.
- Use a stable key rooted in the domain, such as `['social', 'followed']`.
  Include every input that changes the result in the key, and pass that same
  input to the server function.
- Follow nearby conventions for whether options are constants or factories.
  Invalidate the new key after mutations that can change its result.
- Keep UI components thin; use the shared options with `useQuery` or route
  loader prefetching as appropriate.

## 7. Verify The Whole Contract

- Add focused tests for input validation, authenticated and unauthenticated
  behavior as relevant, pagination, result parsing, and meaningful query
  filtering. Prefer observable behavior over implementation-only assertions.
- Check provisioning JavaScript with `node --check scripts/provision-happyview.mjs`.
- Run `pnpm lexicons` after lexicon edits, focused Vitest tests, `pnpm lint`, and
  `pnpm check` for changed files or the repository as appropriate. Run
  `pnpm build` for changes that affect server/client boundaries.
- Run `pnpm happyview:check` to type-check and test the TypeScript scripts.
- Review that the lexicon NSID, script ID, TypeScript collection,
  server query call, and React Query key all describe the same query.
