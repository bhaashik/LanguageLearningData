# Course packages · reader contract 1

Run these commands at the repository root with Node 24. A build reads the independent course sources and writes a local candidate under the ignored `course-releases/` directory. The static Pages deployment excludes this directory. Building and verifying use no network.

```sh
node publishing/release.mjs build 1.0.0
node publishing/release.mjs verify course-releases/v1.0.0
```

Choose an unused numeric major.minor.patch version. The builder refuses to overwrite an existing version. An incomplete directory without an index is unusable. Keep the previous verified version for rollback. The optional inputs in this example must be supplied together at build time.

```sh
node publishing/release.mjs build 1.0.1 /private/bhaasa-work.zip /private/ml-phonetics-approved.zip
node publishing/release.mjs verify course-releases/v1.0.1
```

## Contents and policy

- **Core** contains the Malayalam and French catalogs, sections, number forms, tracing guides and recording plans. It excludes generation prompts, sample audio, learner state, Studio settings and credentials. The item IDs and plan order follow the [course contract](../content/README.md).
- **Practice** is grouped by language. Supply Studio work exports containing at least one reviewed practice batch each. Batches must have current IDs, order, answers and four distinct choices. Only the seven card fields defined by the practice editor survive. Unreviewed rows, other tasks, attachments, versions and unknown fields are excluded. Inspect the actual card text before clearance.
- **Audio** is grouped by collection. Supply one approved ZIP per collection from the Phase 4C reviewer. Check the exact slot, provider, voice, text and approval marker. Only simple PCM WAVs with no extra metadata chunks are accepted. If conversion is needed, review and approve the converted recording again. Audio bundles stay private. The existing Malayalam Sounds publisher still consumes the original approved ZIP, not this new package format.

An editor's review and an archive's approval marker describe their source. Neither authenticates the author or grants redistribution rights. Only use inputs from trusted reviewers.

## Index and validation

`index.json` uses `bhaasa-course-index` schema 1. The numeric release version names an immutable set of files. The content version and fingerprint identify the underlying catalog independently. The minimum reader capability is `courseReader: 1`. The learner pins the core-only v1.0.0 candidate index for local testing. Phase 4F also accepts optional reviewed practice ZIPs from a separately pinned release. Install the matching index, core and chosen practice ZIPs together in Progress → Course data. The learner verifies the core dependency and batch order before changing the active course.

Each ZIP includes a `bhaasa-course-pack` manifest with filenames, byte counts, SHA-256 digests, counts, source provenance, language IDs and locales, review status and exact core dependency for supplemental packages. Each index record includes the complete ZIP digest and length. Files use ZIP STORE. The verifier checks the exact inventory against the current source checkout, rebuilds canonical bytes and rejects additional or modified files. Reproduce historic packs from their tagged source.

For each future learner release, pin the index digest in the learner build, verify schema and reader support, verify each package and dependency before installation, then switch versions atomically. A checksum from the same untrusted download cannot establish authenticity. Never install an authoring backup or a local candidate through the update channel.

## Public release procedure

The initial curriculum is **unapproved**, with rights pending review. No release decision has been made. Review licensing, course text and provenance for the exact files. Record clearance only after authorization. The source status in the index is historical. A separate distribution decision covers that precise index and all its packages.

1. Independently inspect and verify the candidate. Record its index SHA-256 and the review evidence.
2. In a reviewed commit, add one entry to `publishing/approvals.json` with `version`, `indexSha256`, `repository` set to `bhaashik/LanguageLearningData`, `visibility` set to `public`, `status` set to `approved`, `rights` set to `cleared`, and a non-sensitive public `reference` to the decision. Never include private notes. Tag the reviewed commit as `course-vVERSION` on GitHub.
3. From the trusted tagged checkout, run `node publishing/release.mjs draft course-releases/vVERSION` only when authorized to upload. It checks the release, refuses any audio bundle, stages the verified ZIPs, index and clearance receipt and invokes GitHub CLI to create a draft against the existing tag. It never edits an existing release.
4. Compare the draft inventory and checksums with the decision, then publish manually in GitHub Releases. Use a new version for corrections. Do not upload work backups or private audio to the public repository.

## Private audio handoff to the Phase 4G learner

Keep releases containing audio private. Verify the entire candidate and provide the index digest to the private learner build through an independently trusted channel. Under Progress → Course data, select the pinned index, matching core, desired practice packs and at most one approved audio ZIP per collection. Check coverage and play the intended voices under Audio Library → Audio source → Approved course audio. Test rollback on the same device. The learner reads package clips separately from personal audio storage. Do not upload any private pack or its index to Pages. The separate BhaasaAudio pilot still uses its own approved archive.
