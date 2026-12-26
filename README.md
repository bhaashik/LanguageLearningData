# Bhaasa Data Studio

An installable web app for preparing English → Malayalam and English → French data with Gemini in Google AI Studio. The mobile and desktop versions use the browser's Install app or Add to Home Screen option. Use HTTPS or localhost. After the first complete load the studio works offline. Gemini still needs a connection.

Serve the checked-in build with `python3 -m http.server 8080 --directory docs`. For GitHub Pages, select main and /docs in LanguageLearningData. All URLs are relative to the app. Review redistribution rights before public deployment. The source project's [provenance notes](https://github.com/bhaashik/LanguageLearning/blob/1fadf4f5384a69368f0a1a5593bf7a885808aa8c/docs/CONTENT.md) describe the two Malayalam guides and uncertainty around rights. No PDFs are included.

## Production workflow

1. Select a language and collection. Collections count batches or clips. Use Next pending to resume.
2. For practice, copy a prompt into a Gemini text chat in AI Studio. Paste the resulting array back and validate. The studio checks IDs, order, exact targets, required text, and four distinct options. All 182 prompts are also in docs/practice.zip.
3. For speech, download the selected recording plan. Use AI Studio speech generation with the indicated language and voice gender. Copy the exact upstream prompt and attach the resulting WAV. Listen before marking reviewed. A decoded file can still be silent or mispronounced.
4. Have a proficient speaker check glosses, ambiguity, script, sounds, and distractors. Saving again replaces that task and clears its review flag. Save before switching tasks. Unsaved edits are discarded.
5. Export work regularly. IndexedDB is local to this browser and origin. The ZIP contains all saved drafts and reviews for this revision. Keep work.json with the files for revision, timestamps, and review status. Extract into a separate version-controlled data folder after review. WAV paths follow the recording plans. JSON under language/collection/batch.json is a new practice format. Bhaasa would need an adapter to consume it. This archive is not a Bhaasa learner backup. There is no cloud sync or archive restore yet.

## Source inventory

| Data | Handling |
| --- | --- |
| catalog.js, content.js, french.js, course-content.js, sounds, phonetics, linguistics | data.json preserves 1,328 cards, lesson references, topics, units, original IDs, glosses and teaching notes. The ml field holds target text in both languages. |
| numbers.js and tracing | 100 Malayalam numbers, digit forms, glosses, English, playback defaults and a separate tracing-guides.json with suggested paths. French has no upstream numbers plan. |
| recording-plan.js | 11 ZIPs with original scripts, CSV, JSON, JSONL, prompts and review sheets. Repeated items across plans retain separate file paths. |
| Configuration | data.json includes provider lists, Firebase model and voice defaults, playback and review defaults. No API calls or Firebase initialization. |
| learning.js, repetition.js, merge.js | Empty progress templates only. Real attempts, stages, due dates, lessons, sessions, writing paths, OCR results and speaking scores arise from use. |
| backup.js, audio-store.js, feedback and settings | Personal recordings, device voices, saved ranges, gateway access, Firebase keys, model profiles, endpoints, feedback and save times stay with the learner. No access to Bhaasa browser storage or synthetic learner identities. |

The speech prompts come directly from Bhaasa. Written practice prompts are authored here. A future Firebase AI Logic client can consume the same tasks and pass responses through the same checks. Never put provider secrets into the static build.

## Rebuild and verify

Use Node 24 with a clean trusted checkout of bhaashik/LanguageLearning at 1fadf4f5384a69368f0a1a5593bf7a885808aa8c. The build imports that checkout's modules and copies its ZIP utility. Edit web/, bump the cache name in web/sw.js when assets change, then run

```sh
node build.mjs ../LanguageLearning
node test.mjs
```

The builder writes only to docs/. Tests check card coverage, validation and path uniqueness. They do not establish linguistic accuracy.
