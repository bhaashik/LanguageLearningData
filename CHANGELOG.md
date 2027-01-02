# Changelog

## Phase 7J · Resume course video batches · Unreleased

- Resume a stopped export from its original folder. Verify the course, narration and finished videos before continuing. Carry forward timing warnings and keep verified videos intact. Older folders without checkpoints remain untouched.

## Phase 7I · Course video batches

- Render reviewed lessons sequentially into a new local folder with an ordered playlist. Keep finished videos when interrupted and flag timing differences at completion.

## Phase 7H · Lesson video export

- Render a reviewed lesson locally as a 720p video with synchronized captions, pronunciation guides and recall prompts. Preview, cancel, retry and download in Course production. Audio ZIPs and learner data remain unchanged.

## Phase 7G · Synchronized lesson text

- Include one WebVTT caption file per lesson and optional romanization, IPA, pronunciation and Devanagari fields in the chapter index. Keep audio timing and existing chapter references intact.

## Phase 7F · Listening variations

- Choose seven presets or adjust translation direction, plays, pauses and alternating voices in Course production. Preview, generation and WAV exports follow the selected sequence. Reuse existing audio and narration edits when switching styles.

## Phase 7E · Downloadable course audio

- Add local WAV drafts and render reviewed or approved speech into mono WAV lessons with timed pauses and embedded chapters. Download a lesson, use supported device sharing or export a playlist ZIP with CUE sheets and a timed index.

## Phase 7D · Course production

- Prepare multilingual lessons or the full course with editable English narration, familiar-language comparisons, voice choices and timed recall. Preview scripts and export cue references and review status as JSON.
- Match approved ZIPs, open recording slots directly and generate missing lines with Firebase AI Logic. Store drafts separately and reuse completed takes when resuming.

## Phases 7A–7C · Continuous course pilot

- Export a lesson timeline ZIP for the selected language from Files & backups. Include stable cue references and optional comparisons, excluding personal data and audio.

## Phase 6E · Linked vocabulary review compatibility

- Added tests for lessons built entirely from existing vocabulary. Linked words keep the same review IDs and recording slots in both languages.

## Phase 6D · Guided checkpoint compatibility

- Added Malayalam and French import tests to verify that appending vocabulary preserves earlier lesson IDs and checkpoint boundaries, including short lessons. The course format is unchanged.

## Phase 5F · Private vocabulary practice and speech

- Build a separate Studio from accepted CSVs. New vocabulary filters practice batches and recording slots for existing manual and AI tools.
- Package reviewed practice and approved WAV exports against the candidate catalog. Keep drafts, reviewer metadata and private Studio builds out of Pages.

## Phase 5E · Approved vocabulary import

- Build a verified private core from approved vocabulary CSVs. Reuse linked IDs, append lessons and recording selections, and optionally check continuity against a previous private release. Keep editorial metadata, private recordings and source CSVs out of the package.

## Phase 5D · Firebase vocabulary drafts

- Reused Studio’s saved Firebase AI Logic text model and App Check for optional single-word and five-entry drafts. Requests require confirmation and send only the selected term and language as vocabulary input.
- Preserved manual fields and decisions. Added cancellation, pending-only batch saves, draft provenance in review CSVs and tests with intercepted Firebase responses.

## Phase 5C · Vocabulary review interface

- Added a separate offline review page for private Malayalam and French CSV lists with search, decision filters, catalog matches, editable fields and a 500-headword counter.
- Added local list storage, conflicting-save detection, draft protection, complete CSV backups and accepted-only exports. No automatic learner catalog changes.
- Added CSV validation and browser coverage for offline review, small screens, save recovery, exports and invalid imports.

## Phase 5A · Frequency review

- Added a [reproducible vocabulary review workflow](vocabulary/README.md) for pinned Malayalam and French subtitle frequency lists. It emits private CSV files, provenance and optional 50-word pilot selections using existing IDs.
- Added tests for normalization, variant flags, malformed counts and spreadsheet safety. Generated lists stay outside Studio and public builds.

## Phase 4G · Approved course audio

- Documented private handoff to the learner and exercised all 11 collection formats with synthetic approved clips. Existing public release restrictions and BhaasaAudio publishing remain unchanged.

## Phase 4F · Reviewed practice

- Tested the existing practice package format against the learner with synthetic reviewed sets in both languages. The original core candidate remains unchanged. No practice content has been published.

## Phase 4E · Learner compatibility

- Verified core candidate 1.0.0 against the learner reader, including catalog parity, stable recording targets, offline installation and rollback. The learner compatibility workflow pins Data commit 193118a. No new public package or distribution clearance is included.

## Phase 4D · Versioned course packages

- Added a deterministic core ZIP and optional language practice and collection audio packages. All share the Studio catalog fingerprint and stable IDs.
- Added a release index, file sizes, SHA-256 checksums, reader requirements, provenance, review status and exact core dependencies.
- Added local verification and a separate GitHub draft command requiring explicit distribution clearance. Public drafts exclude audio. No curriculum rights or release approvals have been granted.
- Added tests for deterministic output, private field exclusion, invalid inputs, dependency changes, corruption and release permissions.

## Phase 4C · Approved audio integration

- Extended the Malayalam Sounds reviewer to support collection-specific approval and ZIP export for all 11 collections. Private publication remains limited to the learner's Malayalam Sounds pilot.
- Bound decisions to collection, slot and recording bytes. Check for replacements and revoked decisions before export or publication. Preserve known Firebase and gateway provenance.
- Added offline assets, browser coverage for changed takes and approval-only exports, and a bidirectional learner interoperability check.

## Malayalam Sounds pilot integration

- Integrated the existing reviewer, private merge workflow and phone navigation fixes into the independent build. Generate the 52-slot pilot directly from the local contract.

## Independent course sources and compatibility contract · Phases 4A and 4B

- Moved the two course catalogs, number forms, tracing guides, recording selections and plan builder into this repository. A clean Node 24 build also includes local Firebase and ZIP utilities and test audio.
- Added schema, content and storage versions, course IDs, provenance and a content fingerprint. Kept the original IndexedDB prefix and legacy work ZIP support.
- Added independent build verification, historical file and task fixtures, invalid source checks and an upgrade test with simulated media and model responses.
- The learner continues to use its existing catalog. Distribution approval and package installation remain separate work.

## Studio UI-4 through UI-6

- Added phrase replay and listening speed for ASR, zoom and contrast for OCR, and a bilingual editor with an editable reference copy for translation.
- Added A/B listening for saved versus new recordings and for generated versions. Improved keyboard access with a skip link, language-specific response labels and focus styles.
- Added a guided practice editor with per-card validation, a JSON fallback and batch progress. Added reference comparison and filtered review navigation.
- Added microphone peak monitoring and seekable waveforms with one-second steps and looping for takes, ASR inputs and saved audio versions.
- Added keyboard help and optional shortcuts for recording, playback, saving, navigation and search. Kept the existing storage and export formats.

## Studio workspace · UI-1 through UI-3

- Keep Stop available when playlist options close and enable Pause once playback starts.
- Recover unfinished takes and task edits locally across navigation and reload. Preserve the existing database, approvals and ZIP formats. Refresh filtered lists after saves and offer a reset when search returns no matches.
- Bring recording and saving into the first screen on phones, restore collection and file access at narrow widths, and improve keyboard focus, labels and task position feedback.
- Add settings shortcuts, optional automatic advance, text size and contrast preferences, storage information and persistent recording, playback and generation controls.
- Exercise desktop, tablet and two phone sizes on the deployed Pages site, including playback, draft recovery and review protection.

## Firebase AI Logic for all Studio tasks

- Extended direct Firebase generation to practice cards, WAV transcription, PNG and JPEG text recognition, and translation. All modes share the existing App Check settings. Speech retains its own model.
- Added a shared multimodal model setting, generation confirmations, foreground batch processing and validation before local save. Invalid or unclear results remain pending.
- Expanded the Pages browser check to exercise all five modes with the real SDK and simulated provider responses.

## Direct Firebase AI Logic speech

- Added an optional direct speech provider for GitHub Pages using the learner’s Firebase web client, App Check, PCM conversion and bundled SDK. Gateway mode remains the default.
- Added browser-local setup, connection checks and a model override. Jobs remember the original provider and model. Firebase quota failures pause for explicit retry.
- Added a browser test with intercepted Google services. Live Firebase access remains unverified.

## Gemini speech generation and persistent queue

- Added Generate and Generate missing beside recording, with a gateway check, prompt confirmation, voice and range selection, and request estimates.
- Adapted the learning app’s speech pacing and rate-limit retry. Saved requests survive reloads. Added pause, resume, cancellation, failed-job retry, history and a cross-tab lock.
- Saved generated takes separately from active recordings. Added comparison, explicit activation, previous-take retention and Studio ZIP restore.
- Added authenticated gateway status and model checks. Restart the updated gateway before generating.
- Added simulated speech and interruption checks to Pages verification and refreshed the downloadable preview.

## Pages deployment
- Run Chrome against the published site after deployment, including simulated capture, saved playback and offline reload.
- Added a self-contained [recording studio preview](downloads/Bhaasa-Studio.zip) with bundled test clips.

- Publish only the built studio from docs with pinned GitHub Actions. Keep the Jekyll template manual to avoid competing deployments.

## Recording studio

- Made recording the default view. Added clip navigation, unsaved take recovery within the tab, review and save-and-advance controls.
- Added four-track playback, saved range and timing preferences, device voices, offline eSpeak NG examples, WAV mixes and batch imports.
- Adapted the learner’s silence detector and segment editor. Added learner audio ZIP restore and retained Studio backups.
- Updated the offline cache and added Chromium coverage for the recording workflow.

## 1549538

- Added practice, speech, transcription, image and translation queues, local Gemini generation and portable work archives for Malayalam and French.
