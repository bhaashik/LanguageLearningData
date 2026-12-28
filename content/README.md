# Course contract v1

The initial snapshot comes from [LanguageLearning at 1fadf4f](https://github.com/bhaashik/LanguageLearning/tree/1fadf4f5384a69368f0a1a5593bf7a885808aa8c). See the original [source notes](https://github.com/bhaashik/LanguageLearning/blob/1fadf4f5384a69368f0a1a5593bf7a885808aa8c/docs/CONTENT.md) and [number notes](https://github.com/bhaashik/LanguageLearning/blob/1fadf4f5384a69368f0a1a5593bf7a885808aa8c/docs/NUMBERS.md). Distribution rights remain pending review. No private recordings or learner history belong here.

## Authoritative inputs

- [contract.json](contract.json) defines stable course IDs, locales, English source, ordered sections, schema and content versions, provenance and publication state. Version 1 is an authoring snapshot. Publication requires separate approval and rights clearance.
- [ml.json](ml.json) and [fr.json](fr.json) contain ordered curriculum items, lessons, construction units and sound topics. An item is identified by course ID and item ID. Never recycle an ID. The historical field `ml` holds target text in either language. `meaning` holds the English gloss. Keep script, romanization, IPA, gloss, notes and examples intact. Lessons and units reference item IDs. The builder expands unit references for compatibility.
- [numbers.json](numbers.json) contains 100 ordered forms. It supplies the Malayalam and English number items and display metadata. The tracing guide file preserves the original paths.
- [recordings.json](recordings.json) lists the exact ordered item IDs per collection. The same word may be used in several collections. Each position produces target and English tracks, each male and female, with the original locale, spoken form, prompt and filename. The local plan generator was adapted from the original recording-plan.js. Keep existing positions stable because the file path identifies a saved take.
- The local test-audio ZIPs are original synthetic eSpeak NG preview assets. They have no editorial approval. The Firebase client, SDK and legal notice, and ZIP implementation are preserved under web/. Studio-specific defaults and historical empty progress templates live outside the catalog in studio-defaults.json.

## Output and identity

Run `node build.mjs` with Node 24. The build reads only this repository. It emits the Studio application, source data and archives under docs/. The pure catalog function in catalog.mjs returns courses, recording plans and archive inputs without progress, credentials or model settings. A future learner package should use these domain objects after review. The full Studio data.json also contains UI defaults and empty progress templates for older consumers.

The build adds a contract to data.json. Schema version describes the data shape. Content version describes a snapshot. Source revision records historical provenance. The SHA-256 fingerprint covers the serialized courses, plans, number forms and sections in build order followed by the raw tracing guide bytes. This is a compatibility check, not proof of editorial approval or authenticity.

Studio keeps storage version 1 and the historical revision string as a fixed namespace for IndexedDB, queue locks and task keys. No data copying or deletion is needed. A versioned work ZIP must match the current identity. The original unversioned work manifest remains accepted for this exact catalog and revision. Import preserves existing entries. See web/compatibility.js.

The v1 compatibility guard rejects a changed fingerprint before opening storage or writing build output. For a new content release, review the change in IDs, recording positions, practice batch membership and source text first. Add an explicit compatibility rule or migration with rollback tests before enabling the new fingerprint. Retain the historical fixture. Never use a Git commit as a rotating storage namespace.

## Task and approval rules

- Audio keys are plan folder plus relative WAV path. ASR keys reference one audio key. OCR and translation keys include mode, language, section and item ID.
- Practice batches contain up to eight items in catalog order. Each answer and target must match the source text. Four distinct choices include the answer. Each card requires its original ID, English gloss, question and hint. See web/tasks.js for the executable validator.
- Pending, saved and reviewed are local work states. Generated versions and recovery drafts remain separate. A reviewed task does not confer distribution rights. Work ZIPs include private authoring inputs and must never serve as public course packs.

## Compatibility checks

Run `node test.mjs` for schema, invalid input, task mapping, backup identity and historical compatibility tests. The fixture records SHA-256 digests of the files and ordered task keys from Studio 811e174. The data comparison removes only the new contract metadata. Run `bash tests/standalone.sh` to reconstruct the committed build without prebuilt files.

For the optional same-origin upgrade test use Python Playwright, Chromium and a checkout with the historical Studio commit available. This test creates a disposable profile and a local HTTP server, blocks service workers and mocks model responses.

```sh
old=$(mktemp -d)
git archive 811e174 docs | tar -x -C "$old"
python3 tests/upgrade.py "$old/docs"
```
