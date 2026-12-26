# LanguageLearningData developer handoff

## Start here in the next conversation

Continue [Bhaasa Data Studio](https://github.com/bhaashik/LanguageLearningData) in its own environment. Read this file and [README.md](README.md), check the current main branch, and run the tests. First check GitHub Pages and verify a small end-to-end sample before scheduling bulk generation.

Work only in LanguageLearningData. Treat [LanguageLearning](https://github.com/bhaashik/LanguageLearning) as a read-only reference and consumer. The MT fine-tuning repository is a separate project. Here, MT means individual translation tasks.

## Product decisions

- The developer prepares reusable datasets independently of the learner-facing app. English is the default source. Malayalam and French are the first targets.
- Give each recording, transcription, image and translation a stable task ID, editable prompt and separately saved result. Keep requests small enough to retry individually on free-tier limits.
- Manual Google AI Studio use comes first. The optional local Gemini gateway supports a temporary HTTPS endpoint. Direct Firebase AI Logic generation in all five modes is optional and uses a browser-local configuration. See README.md for setup. Live project access has not been tested.
- Web, desktop and mobile currently share one installable PWA. There are no separate native builds. The site serves static assets. Developer work lives in browser IndexedDB.

## Verified baseline

The implementation was pushed to main at [1549538](https://github.com/bhaashik/LanguageLearningData/commit/1549538d62baece7ff3a2e6f5aa33b3cf2715261). The checked-in build derives from LanguageLearning revision `1fadf4f5384a69368f0a1a5593bf7a885808aa8c`. It includes 1,328 curriculum cards, 100 Malayalam numbers, tracing guides, selected configuration defaults and 11 recording plans.

| Mode | Tasks | Input and output |
| --- | ---: | --- |
| TTS | 2,028 | Original manifest prompts and voice paths, one WAV each |
| ASR | 2,028 | Linked TTS clip or supplied WAV to transcript |
| Images | 1,428 | Supplied PNG or JPEG to OCR text |
| Translation | 1,428 | English gloss to target text |
| Practice | 182 | Up to eight cards to a validated JSON array |

**7,094 tasks are defined.** No production Gemini corpus was generated. The task count includes both languages, English voice variants and repeated content across plans. The non-TTS prompts were authored for the studio. There is no bundled collection of handwritten images.

## Run and rebuild

From a fresh workspace with Node 24, Python 3 and Git, run the following. Skip the clone if the repository is already checked out.

```sh
git clone https://github.com/bhaashik/LanguageLearningData.git
cd LanguageLearningData
node test.mjs
python3 -m http.server 8080 --directory docs
```

Open http://localhost:8080/. Use the checked-in docs build for the first test. For a rebuild, use a separate clean reference clone at the pinned revision.

```sh
git clone https://github.com/bhaashik/LanguageLearning.git ../LanguageLearning-reference
git -C ../LanguageLearning-reference switch --detach 1fadf4f5384a69368f0a1a5593bf7a885808aa8c
node build.mjs ../LanguageLearning-reference
node test.mjs
git status --short
```

Edit web/ and regenerate docs/. Bump the cache version in web/sw.js when changing assets. web/tasks.js defines IDs and prompts, web/app.js handles navigation, storage, queue and archives, and web/media.js handles WAVs and Bhaasa metadata. gateway.mjs runs separately. Follow the [gateway instructions](README.md#local-gateway) for credentials, tunneling and rate limits.

## Next steps in order

1. **Publish Pages.** The user approved publishing the app and derived curriculum. At handoff GitHub reported Pages disabled. The prior API attempt returned HTTP 403, Resource not accessible by integration. With Pages administration access, choose [Settings → Pages](https://github.com/bhaashik/LanguageLearningData/settings/pages), deploy from main and /docs, then verify [the public site](https://bhaashik.github.io/LanguageLearningData/) including offline reload and relative downloads. Source provenance and review caveats are in the README.
2. **Pilot one item per mode in each language.** Copy prompts into AI Studio and save the returned files or text. Test the temporary gateway separately with a run limit of one and check current model availability and quota. Never store a Gemini key in Pages, prompts, exports or Git. No live gateway or tunnel is carried forward.
3. **Verify portability.** Export work and restore it in a second browser profile. Check the separate bhaasa-audio-v1 ZIP against a disposable local learner instance. Practice JSON and other task outputs still need an agreed consumer format. Preserve original IDs and avoid writing to the live learner app.
4. **Scale after review.** Check pronunciation, ambiguous English glosses, script accuracy and constructed syllables with proficient speakers. Resume using Run pending. Keep the tab open. Plan for interrupted runs, storage limits, and versioned exports before processing the full queue.

## Test evidence and limits

The committed Node tests passed again at handoff. Earlier Chromium checks used a simulated microphone and mocked provider responses for recording, media inputs, rate limiting, pause/resume and backup restore. Desktop and phone widths and offline reload were checked locally. All 2,028 audio metadata mappings were compared with upstream targets. Those browser checks were ad hoc. Real Gemini responses, native devices and a live Pages deployment remain unverified.

Save edits before navigating. IndexedDB is specific to the browser and origin. Localhost data does not automatically appear on Pages or in another environment. Studio ZIP restore adds missing records for the same revision and preserves existing work. Use filtered exports below the 120 MB and 2,000 entry reader limits. Keep personal recordings, private images, learner state, credentials and unreviewed archives out of the public repository.
