# Frequency review

Run `node vocabulary/extract.mjs` from the Data repository with Node 24. This fetches the two pinned FrequencyWords files through GitHub and checks each digest. For offline use, place the original ml_50k.txt and fr_50k.txt in one folder and run `node vocabulary/extract.mjs /path/to/folder 2500`. The default review window is 1,500 rows. Run `node --test vocabulary/extract.test.mjs` for local checks.

Every run creates a fresh ignored vocabulary-work directory. Keep the source JSON with its CSV files. FrequencyWords by hermitdave uses OpenSubtitles 2018. The [content license](https://github.com/hermitdave/FrequencyWords/tree/525f9b560de45753a5ea01069454e72e9aa541c6) is CC BY-SA 4.0. Confirm compatibility before redistribution. The authoring snapshot and Pages app remain unchanged.

The review file preserves token ranks and counts and proposes exact existing word IDs after NFC and lowercasing. The pilot selects up to 50 single matches without additional flags. Malayalam final forms are compared heuristically and never merged automatically. Review inflections, homographs, fragments, register, names, French elisions and gender manually. Keep or link a sense, defer it, or reject with a reason. Supply reviewer, gloss, lemma, part of speech, example, pronunciation and section. Track 500 distinct accepted headwords per language separately from token overlap. Neither pilot selection nor a matching spelling is editorial approval.

For new words reserve ml-vocab- or fr-vocab- followed by an immutable lowercase slug. Use ml-set- or fr-set- for new lessons. Never derive IDs from frequency position. Append word rows to content and lesson rows after existing rows. Append recording selections at the end of the words collection. Keep old slots and lesson membership stable. Review any partially filled practice batch affected by the addition. Verify backups and rollback before pinning a new candidate.

If both pilot subsets reach 50 entries, pilot.json contains just the ordered existing IDs for a local learner build. Use a 2,500-row window with this catalog. Keep the attribution files alongside the private prototype. From LanguageLearning run `node scripts/build.mjs --pilot ../LanguageLearningData/vocabulary-work/<run>/pilot.json` and `python3 tests/guided.py`. Restore a standard build with `npm run build`. No frequency data or edit decisions are automatically published.

## Reviewing a list in Studio

Open **Vocabulary review** in the Collections sidebar. On short phones use **Files & backups → Vocabulary review**. This opens a separate page. Import a UTF-8 review or pilot CSV produced by the extraction command. The first visit to Studio needs a connection to cache the app. A list stays in this browser's IndexedDB. A second import creates another copy. Choose **Resume saved work** to reopen an existing list.

Search by spelling, gloss, ID or rank. Filter by matches, flags or decision. **Fill blanks from match** copies a single match's headword, gloss, pronunciation and section without replacing your entries. Verify the sense and pronunciation, including any approximate IPA. A match is a suggestion.

- **Pending** saves an unfinished draft.
- **Accept** marks a new vocabulary candidate. **Link** associates a verified sense with an existing catalog ID. Both require the vocabulary fields and reviewer.
- **Defer** and **Reject** require the reviewer's name and a reason in Notes.

**Save & next pending** searches the entire list, clears filters when it advances and wraps at the end. The progress bar counts distinct NFC lowercase headwords across linked and accepted entries in this list. Homographs count once. The counter does not merge lists or languages.

**Export all** includes drafts, decisions and linked IDs. Keep a backup and the corresponding source JSON outside the browser. **Export accepted** includes accepted and linked rows across all filters. Both CSV exports can be imported as new lists. Formula-like cells are escaped for spreadsheets. Closing without saving loses unsaved edits. On a conflicting save from another tab, copy the edits, reload and reapply them to the latest revision.

None of these actions updates the curriculum, learner history, Studio work ZIPs, private audio or remote services. Course integration and distribution still require separate review.

## Optional assisted drafting · Phase 5D

In the main Studio, select Firebase AI Logic and save the web settings and text model. Return to Vocabulary review in the same browser and open **Draft with Firebase AI Logic**. Manual review still works offline without Firebase. A draft request needs network access, a working Firebase project and App Check. Model charges may apply.

- **Draft this word** proposes values for empty vocabulary fields on a pending entry. Only the language and original term are sent as vocabulary input. No glossary, reviewer, notes, decisions or other rows are attached. Check that the generated sense agrees with your existing fields. Edit, save or discard the unsaved suggestion.
- **Draft up to five** takes up to five pending entries with all seven vocabulary fields blank, starting at the selected position in the filtered queue. Review the terms before confirming. Each request runs separately. Valid responses are saved immediately as pending drafts. Stop cancels outstanding work where possible. Already saved rows remain available. Stopping cannot reverse charges for submitted requests. Errors stop the batch without automatic retries.
- The model cannot set review decisions or reviewer names. Check spelling, pronunciation, meaning, usage and example quality. Keep uncertain entries pending or defer them. Only manually accepted or linked entries appear in accepted exports.
- Assisted lists include an optional aiModel CSV column so model provenance survives reimport. Earlier CSV inputs are supported. The model label describes the source of a draft, not its accuracy.

## Phase 5E · Prepare a private course

In Vocabulary review use **Export accepted** for each language. Keep the CSV, original source JSON, attribution and approval evidence together in private storage. Use trusted, independently checked exports. A CSV decision does not authenticate its author or confer distribution rights.

From the Data repository with Node 24, run the preview first. Supply one or more files. Use the same inputs in the same order for the build.

```sh
node vocabulary/import.mjs check 1.1.0 /private/ml-accepted.csv /private/fr-accepted.csv
node vocabulary/import.mjs build 1.1.0 /private/ml-accepted.csv /private/fr-accepted.csv
```

Compare the counts and index SHA-256. The build writes a new private index and core ZIP in the ignored vocabulary-work/v1.1.0 directory. It refuses to overwrite an existing version. It does not modify the checked-in content, the public Studio, stored work or recordings. Keep the private candidate off Pages. The ordinary release verifier rejects this different curriculum.

- **Accept** adds a word under Words with a category and lesson matching the chosen topic. A reviewed example, sense and part of speech accompany it. The supplied pronunciation is used as the Malayalam reading aid. Only include text intended for learners. The importer omits reviewer, notes, frequency counts, model names and audio.
- **Link** references the original word in a new lesson, preserving its gloss, recording and progress. A stale or repeated link, duplicate word and meaning, unsupported row or incomplete approval stops the import.
- Each CSV closes its own lesson sets of up to five words per topic. Word IDs depend on language, lemma, part of speech and sense. Lesson IDs depend on topic and ordered IDs. Each new word appends four recording slots after the existing selections. There are no new audio files or generated practice sets in this core.

For subsequent versions, preserve each prior CSV unchanged and supply them in original order before the new exports. Use the last verified private directory as a comparison baseline. The following command rejects lost or rewritten words, lessons and recording positions. Substitute build for check after inspection.

```sh
node vocabulary/import.mjs check 1.2.0 --previous vocabulary-work/v1.1.0 /private/ml-accepted.csv /private/fr-accepted.csv /private/ml-next.csv
```

Hand off the independently reviewed version and index digest to the private learner build. Follow docs/COURSE-PACKS.md in LanguageLearning. The standard Studio task and review keys remain unchanged. New authoring batches and media need their own review before any future supplemental release.
