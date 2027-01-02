# Bhaasa Data Studio

Use [Vocabulary review](vocabulary/README.md) to check locally imported frequency lists and export editorial decisions.

[Download the standalone studio preview](https://raw.githubusercontent.com/bhaashik/LanguageLearningData/main/downloads/Bhaasa-Studio.zip). Extract the ZIP and open Bhaasa-Studio.html in desktop Chrome. Allow microphone access when asked. If local files are restricted, serve the extracted folder on localhost. Export work before switching browsers or moving to Pages. Use the [live Studio](https://bhaashik.github.io/LanguageLearningData/) for direct Firebase generation. The standalone preview primarily supports offline recording. The ZIP includes the gateway script.

An installable web app for preparing English → Malayalam and English → French data with Gemini in Google AI Studio. The mobile and desktop versions use the browser's Install app or Add to Home Screen option. Use HTTPS or localhost. After the first complete load the studio works offline. Gemini still needs a connection.

Serve the checked-in build with `python3 -m http.server 8080 --directory docs`. The Pages workflow deploys docs from main and verifies the live site. All URLs are relative to the app. Review redistribution rights before public deployment. The source project's [provenance notes](https://github.com/bhaashik/LanguageLearning/blob/1fadf4f5384a69368f0a1a5593bf7a885808aa8c/docs/CONTENT.md) describe the two Malayalam guides and uncertainty around rights. No PDFs are included.

## Editing and reviewing

**Practice** opens one card at a time. Edit the gloss, question, hint and four choices. Keep the displayed target among four distinct answers. The valid count covers the entire batch. Use **Edit JSON** to paste a model response or fix a malformed batch, then **Edit cards** to return. **Validate & save** commits the batch. Drafts stay local until saved.

- **ASR** plays the linked take or an attached WAV. Use **Back 3 s & play** to repeat a phrase, or adjust the listening speed while transcribing.
- **OCR** shows a scrollable image with zoom and contrast controls. Type the text with its original spelling and line breaks. Preview adjustments leave the uploaded file intact.
- **Translate** pairs an English gloss with a Malayalam or French response. Start from scratch or use **Start from reference** to make an editable draft.

Each editor shows a reference and the previously saved answer when available. Use **Hide reference** to collapse the reference panel. Differences are a prompt for human review. **Next to review** moves through saved, unreviewed items in the filtered list, skipping outstanding edits and takes.

While recording, watch the peak meter. After recording or loading audio, drag the waveform to seek, step by one second or loop the clip. These controls only affect playback. The native player remains available.

After recording over a saved clip, use **A · Saved** and **B · New take** to audition both from the start. **Discard take** returns to the saved audio. **Save take** replaces it. Under saved versions, use **A · Current** and **B · Selected version** to compare before choosing a version. Listening alone never commits a change.

Press **?** for keyboard help. Outside editable fields and native controls, use **R** to start or stop recording, **P** for playback, **S** to save, **← / →** to navigate, **N** for the next pending task and **/** to search. Disable them under **Settings → Keyboard shortcuts**.

## Recording studio

Choose a collection and a voice, then use **Record**, **Stop**, the playback bar and **Save & next**. The arrows move between clips. Drag the position slider to jump through a list. **Unsaved takes** returns to unfinished recordings. Studio recovers takes and prompt, input and response edits in this browser after navigation or reload. **Discard edits** restores the saved version. Recovery copies are separate from reviewed work and excluded from ZIP backups. Save work before exporting.

Use **Settings** for provider setup, playback, queue shortcuts and **Recording & display** preferences. On smaller screens use the collection selector beside **Files & backups**. Active recording, playback and generation controls stay available at the bottom of the screen. **Mark reviewed** applies to the saved take.

- **Playlist & voice settings** plays an entry or range using the voice filter. Search and status filters apply to the task list, while playback uses the numbered range. Save speed, repeats, timing, source and device voice preferences per collection. Device speech depends on installed voices and cannot be exported. Test recordings are unreviewed eSpeak NG examples from the original learner snapshot. They stay separate from your work.
- **Load WAV** previews a single file. For multiple files choose a single voice and a range, then select files in playlist settings. For one long file use **Split a continuous recording**. Verify assignments before replacing any saved clips. Switching collections or modes clears unsaved split edits.
- **Import ZIP** accepts Studio work and Bhaasa audio archives. Matching clips fill empty slots. When several profiles match a slot, only the first is imported. **Files & backups** includes the recording plan and learner-compatible audio ZIP. Export work separately to preserve prompts and reviews.
- **Settings & generation** is below the editor. Run pending uses the filtered list and audio range. Review the request limits before starting. Local recording needs no key.

Run `python3 tests/browser.py` with the server above running, Python Playwright and system Chromium. The test uses isolated browser profiles and a simulated microphone.

## Generate speech while editing

1. In **Audio**, choose **Connect Gemini**. Choose [Firebase AI Logic](#firebase-ai-logic) for direct speech from Pages, or start the [local gateway](#local-gateway) and enter its URL and temporary session token. **Check connection** verifies App Check or gateway configuration without generating audio. Model access and quota still depend on the provider.
2. Choose a collection, language and voice. Edit the Gemini prompt if needed. **Generate** previews the current prompt and asks for confirmation before sending. Charon and Kore are the male and female tracks. Recorded audio is never included in speech generation.
3. **Generate missing** respects search, voice, status, playlist bounds and the run limit. It skips active clips, saved versions and unsaved takes in this tab. Each job captures the prompt at confirmation. Start with one voice and a small range. Both providers use the learner’s request pacing. The gateway retries one short rate limit. For Firebase quota errors, check the quota before an explicit retry. Long quota waits and errors pause the queue.
4. Keep this tab open. Browse, record and play while speech runs. **Pause** finishes the current request. **Cancel pending** aborts it and cancels remaining work. After reload, reconnect and **Resume** queued work. A request interrupted in flight may already have been billed. Check the provider before choosing **Retry failed** or dismissing the failure. Only one tab per course revision can run speech at a time.
5. **Queue history** opens a task. Compare **Saved takes** with the active player. Pause a running queue before changing versions. **Use this take** preserves the previous clip and makes the selected version active for playback and learner export. Listen and mark reviewed separately. Collection counts track active clips. Studio backups include completed versions and their prompts. Credentials and unfinished requests stay out of exports.

Run `node test.mjs` and `python3 tests/generation.py` for gateway and browser tests. The browser fixture simulates the service without paid requests. Close older Studio tabs and reopen the site if an earlier offline version is still active.

## Production workflow

1. Select a language and collection. Collections count batches or clips. Use Next pending to resume.
2. For practice, copy a prompt into a Gemini text chat in AI Studio. Paste the resulting array back and validate. The studio checks IDs, order, exact targets, required text, and four distinct options. All 182 prompts are also in docs/practice.zip.
3. For speech, download the selected recording plan. Use AI Studio speech generation with the indicated language and voice gender. Copy the exact upstream prompt and attach the resulting WAV. Listen before marking reviewed. A decoded file can still be silent or mispronounced.
4. Have a proficient speaker check glosses, ambiguity, script, sounds, and distractors. Saving again replaces that task and clears its review flag. Save before switching tasks. Unsaved text edits are discarded.
5. Export work regularly. IndexedDB is local to this browser and origin. The ZIP contains all saved drafts and reviews for this revision. Keep work.json with the files for revision, timestamps, and review status. Extract into a separate version-controlled data folder after review. WAV paths follow the recording plans. JSON under language/collection/batch.json is a new practice format. Bhaasa would need an adapter to consume it. This archive is not a Bhaasa learner backup. Import ZIP restores a Studio ZIP from the same revision, preserving existing records. There is no cloud sync. Use filtered exports for large collections. The ZIP reader supports up to 120 MB and 2,000 entries.

## Developer tasks

Choose a language, collection and mode. Search by text or ID, filter by status and download the task manifest. Save prompt edits and input changes before switching tasks. Export task or Export current list includes saved prompts, attached inputs, outputs and review history flags. Clear saved removes the output so it can be regenerated. The source catalog stays unchanged.

| Mode | Unit |
| --- | --- |
| TTS | One manifest clip. Record up to two minutes or attach a WAV. Bhaasa audio ZIP exports the current list in bhaasa-audio-v1 format for the corresponding learning language. |
| ASR | One linked TTS recording or attached WAV. The transcription prompt omits the expected answer. |
| Images | One PNG or JPEG for OCR. |
| Translation | One English gloss for translation into the target language. Sound units and ambiguous glosses need developer review. |
| Practice | Up to eight related cards per structured JSON request. |

ASR and OCR requests accept up to 4 MB per input. Manual collection and editing work without a gateway. Import work accepts Studio archives. A Bhaasa audio ZIP is intended for the learning app.

## Firebase AI Logic

Direct generation is optional. It uses the learning app’s Firebase project `bhaashik-apps` and web app `1:1017562072235:web:e1ce9a61407ed034a263ee`. The gateway remains the default. One provider selection applies to speech, practice, ASR, OCR and translation. No gateway is needed in Firebase mode.

**One-time project setup when access is available**

- In Firebase Console, enable AI Logic with the Gemini Developer API backend. Confirm the project can access the speech and multimodal models, review quota and billing, and keep the provider key in the Firebase-managed backend.
- Register this web app for App Check using reCAPTCHA Enterprise. Allow `bhaashik.github.io` on the website key. Restrict the Firebase web API key to intended referrers including `https://bhaashik.github.io/*` and required Firebase APIs. Check App Check metrics and enforcement before wider use. See the [learner setup guide](https://github.com/bhaashik/LanguageLearning/blob/1fadf4f5384a69368f0a1a5593bf7a885808aa8c/docs/FIREBASE.html).
- The build and deployment do not change Firebase services, permissions, restrictions or billing.

**In the Studio browser**

1. Open **Model connection & generation queue → Generation provider → Firebase AI Logic · direct** in any mode.
2. Enter the **Firebase web API key** from the web app configuration and **public reCAPTCHA Enterprise website Key ID**. Never enter a Gemini API key, service account or reCAPTCHA secret. Keep the speech preset for TTS. The other four tasks share a separate model, initially `gemini-2.5-flash` from the learner. Choose an available model supporting audio, images and structured output. Existing Studio Firebase settings work without re-entry.
3. Choose **Save on this browser**. This stores the public configuration in a Studio-specific local storage entry. No request runs on save or reload. **Clear settings** removes Studio configuration. Backups exclude it.
4. Choose **Check connection** to request an App Check token. Then try **Generate** on one clip or **Generate selected** on one pending task when ready for a potentially billable request. No gateway, tunnel or Cloud Function is required. Reconnect to the original provider and model to resume a batch.

**Practice, ASR, OCR and translation**

Choose a mode and collection. Open the generation controls below the response editor. Use **Generate selected** for one pending task or **Run pending** for the filtered list up to the run limit. Review the confirmation before sending. No automatic fallback sends data to another provider. These four modes use a foreground queue. Keep the tab open. Each valid response saves locally for review. **Pause** stops the browser request. The provider may still bill it. Use **Run pending** to skip saved results and resume. Firebase errors and quota limits stop the run for explicit retry.

- Practice sends the card prompt and validates the returned JSON against the original batch, including order, IDs, targets and answer choices.
- ASR sends the prompt and one linked or attached WAV. Images sends a prompt and one PNG or JPEG. Save inputs before navigating between tasks. The default prompts omit reference answers. Only send files you have permission to process. Missing media, silence and unclear images require attention before resuming.
- Translation sends the editable English gloss prompt and saves the target text. Check linguistic accuracy before approval.

Studio owns a local Firebase client with a distinct storage key and vendors the SDK bundle and license under web/. The browser loads the SDK on demand. Run `python3 tests/firebase.py` against the local Studio on port 8080. The test intercepts Google requests and verifies the real SDK without project access.

## Local gateway

With Node 24, set GEMINI_API_KEY in the local environment or an untracked .env file. Run `node --env-file=.env gateway.mjs` for the file option or `node gateway.mjs` for an existing environment variable. Optional variables are TEXT_MODEL, TTS_MODEL and RPM (default 2). The server listens only on 127.0.0.1 port 8787 and prints a fresh temporary token at startup.

For a local Studio running on port 8080 use http://127.0.0.1:8787. For Pages, use a trusted temporary HTTPS tunnel pointing only to this gateway. For example, with cloudflared installed, run `cloudflared tunnel --url http://127.0.0.1:8787`. Enter the temporary base URL and session token under Model connection. Never enter the Gemini API key in the page. Keep the URL and token private. Stop the tunnel and server when done. The tunnel provider handles request traffic. Only send material you have permission to process.

For non-speech gateway requests, Generate selected processes one pending task. Run pending processes the filtered list up to the run limit. Leave the tab active. Each success is saved immediately. HTTP 429 triggers up to two retries. Pause cancels the browser request, though a provider may already have received it. Resume with Run pending. Check provider quotas and billing independently.

Speech also requires authenticated POST /status returning JSON with model and numeric rpm. Reject a changed expectedModel before calling the provider. A replacement gateway must support bearer-authenticated POST /generate with kind, prompt and optional voice or media (mimeType and base64 data). Return JSON with model and text or base64 wav. Allow the Studio origin through CORS. The default gateway uses Gemini and does not implement Firebase.

## Course ownership

See [Versioned course packages](publishing/README.md) for local builds, verification and release clearance.

Studio builds from its own [course sources and contract](content/README.md). The learner still has its original catalog until a future package integration. The following inventory describes where the initial snapshot came from.

## Source inventory

| Data | Handling |
| --- | --- |
| catalog.js, content.js, french.js, course-content.js, sounds, phonetics, linguistics | data.json preserves 1,328 cards, lesson references, topics, units, original IDs, glosses and teaching notes. The ml field holds target text in both languages. |
| numbers.js and tracing | 100 Malayalam numbers, digit forms, glosses, English, playback defaults and a separate tracing-guides.json with suggested paths. French has no upstream numbers plan. |
| recording-plan.js | 11 ZIPs with original scripts, CSV, JSON, JSONL, prompts and review sheets. Repeated items across plans retain separate file paths. |
| Configuration | data.json includes provider lists, Firebase model and voice defaults, playback and review defaults. No Firebase initialization on page load. |
| learning.js, repetition.js, merge.js | Empty progress templates only. Real attempts, stages, due dates, lessons, sessions, writing paths, OCR results and speaking scores arise from use. |
| backup.js, audio-store.js, feedback and settings | Personal recordings, device voices, saved ranges, gateway access, Firebase keys, model profiles, endpoints, feedback and save times stay with the learner. No access to Bhaasa browser storage or synthetic learner identities. |

The local recording plan builder retains the original Bhaasa prompts. Written practice prompts are authored here. Direct Firebase generation uses Studio prompts and the same task validation as the gateway. Never put provider secrets into the static build.

## Rebuild and verify

Use Node 24 from this checkout alone. Edit content/ for course data and web/ for client code. Bump the cache name in web/sw.js when deployed assets change.

```sh
node build.mjs
node test.mjs
```

The builder writes only to docs/. Tests check card coverage, validation and path uniqueness. They do not establish linguistic accuracy.

Run `bash tests/standalone.sh` after committing to compare a clean build of HEAD with docs/. See [the compatibility checks](content/README.md) for browser upgrade testing.
## Phase 4C · Approved audio

In Audio, choose a language and collection, save a take, then follow the review link below the recording controls. Select **Load Studio takes**. The reviewer uses the entire collection regardless of search or voice filters. It loads active saved recordings only. Uncommitted recordings and alternate versions stay in Studio.

Listen, choose **Approve**, **Reject** or **Mark pending**, then **Export approved ZIP**. Only approve audio you have permission to distribute. Replacing the audio requires fresh approval. Reload the reviewer after editing. Decisions live in this browser. Keep approved ZIPs separately from work backups.

All 11 collections support local review and export. Each ZIP uses `bhaasa-audio-v1` with a collection-specific approval marker, e.g. `fr-words-v1`. Reopen it in the same collection to review elsewhere. The 90 MB approved-pack limit applies. The ordinary **Bhaasa audio ZIP** remains a separate interchange format and may include unreviewed audio.

### Malayalam Sounds · learner Phase 7

Use [Review & publish](docs/sounds.html) after saving takes. Studio review flags do not grant permission to publish. Listen and approve individual takes, or explicitly accept approvals from the learner. Same-browser sharing uses IndexedDB on a common origin. Export an approved ZIP when the devices, origins or browser profiles differ. Decisions are local to the browser and bound to the audio bytes and slot. Load Studio takes again after editing.

Publication uses a separate fine-grained GitHub token with Contents read and write limited to private bhaashik/BhaasaAudio. Confirm the replacements in the preview. Unselected published entries are preserved. Rejection does not remove previously published clips. Each learner uses read-only access and chooses when to refresh its offline copy.

The independent build generates all 52 pilot jobs. Run `node tests/sounds.mjs` for approval tests. Optionally run `node sync-sounds.mjs /path/to/current/LanguageLearning` for a read-only interoperability check.

### Private vocabulary practice and audio

Use an unused version and a dedicated loopback port. Keep the same CSVs, order and version throughout. Studio refuses to overwrite an existing build.

    node vocabulary/import.mjs studio 1.1.0 ml.csv fr.csv
    python3 -m http.server 8791 --bind 127.0.0.1 --directory vocabulary-work/studio-v1.1.0

Open http://127.0.0.1:8791/ and choose a language, Practice or Audio, then **New vocabulary**. This filters new IDs, excluding links to existing words. A practice batch can also contain older words. Review the whole batch. Use manual entry or configure a provider on this origin only if the material may be sent to it. Export work for reviewed practice. For speech, generate or record WAV, then review and export approved clips. Keep work backups private, as they can contain recordings. Only include audio ZIPs intended for the course.

    node vocabulary/import.mjs build 1.1.0 ml.csv fr.csv --supplements work.zip ml-words-approved.zip

Practice must match the Studio fingerprint. Audio must match the collection, text, item and voice slots. Pin the final index digest in the learner as for a private core. The earlier Studio command prints the core-only digest. Keep vocabulary-work local and never serve the parent directory.

### Continuous lesson timelines

Select Malayalam or French, then **Files & backups → Lesson timeline**. The ZIP contains only `timeline.json`. Treat private course text as private. Each `bhaasa-timeline-v1` index includes the catalog fingerprint, ordered entries keyed by lesson and item, optional comparisons keyed by language or script, and cue descriptions. Insert matching comparisons after the lesson title. Cue durations are determined at playback except for explicit pauses. This export contains neither recordings nor rendered video.

Keep `web/timeline.js` synchronized with the standalone learner copy. Test both catalogs and appended lessons before changing the contract.

### Course production

Open **Course production** in Studio or load `production.html` on the same origin. On short phone screens the link is under **Files & backups**.

1. Choose Malayalam or French and a lesson. Set target and English voices, recall pause and optional comparisons. **Edit** changes English narration in this production only. Restore the supplied line with **Reset to original**.
2. Choose a collection and load its approved ZIP. Imported clips stay in the tab and take precedence over generated drafts. Reload the ZIP after reopening the workspace. **Record or generate** opens the matching recording slot when available. Review new recordings there and bring them back using the approved ZIP.
3. Preview individual lines, the selected lesson or the entire course. Missing audio appears as timed text. **Missing audio only** filters the list. The scope selector controls preview, generation and export.
4. To generate missing lines, save Firebase AI Logic settings in Studio first. Review the line and character counts before confirming. Each unique missing line for that voice is sent to Firebase. Use only authorized material. Generation runs sequentially while the tab is open. Stop or close the tab to interrupt it. Requests already sent may still incur charges. Select **Generate missing audio** again to continue. Use one generation tab at a time.
5. Preview drafts and mark them reviewed. The original and repeat share a take. Changing the text or voice selects a different take. Settings and generated audio are local to this browser, course fingerprint and language. Existing Studio recordings and work backups remain separate.
6. **Download production script** saves the ordered `bhaasa-production-v1` JSON, including text, voice settings, pauses, recording references and status. It contains no audio bytes or credentials. Keep private scripts local. This is a production handoff, not a backup, a learner installation package or a rendered audio file.

Run `node build.mjs`, `node test.mjs` and `python3 tests/production.py` with Chromium and Playwright. The browser test uses simulated speech and a temporary local server.

### Export audio for listening

In **Course production**, use **Add WAV** for any missing line if you have a local recording. This saves a separate draft under the selected voice slot. Preview and review the draft before export. Only include recordings you have permission to distribute. The exported files contain the audible speech and the script text, including edits.

Select one lesson or the entire course and choose **Prepare audio export**. Every spoken cue in scope must have a reviewed draft or matching approved clip. The preview's silent placeholders cannot be exported. Rendering happens on this device. Stop cancels the operation without discarding takes. The renderer mixes channels to mono, converts to 24 kHz 16-bit PCM and includes the configured recall pauses. It copies no input file headers.

- For a lesson, play the rendered WAV, download it or use **Share / open with…** on devices that support sharing WAV files.
- For a course, download the ZIP. In Bhaasa, use **Listen & Watch → Open recorded course ZIP**. For another player, extract all files together and open **course.m3u8**. The relative file names must stay unchanged.
- Each WAV includes RIFF cue points and labels. A companion CUE sheet provides item navigation in compatible players. The **chapters.json** index records chapter and cue offsets in sample frames relative to each lesson. The format is **bhaasa-listening-v1**. The script-only download remains separate.
- A ZIP is limited to 120 MiB to fit the learner's offline reader. Allow about 2.9 MB per minute of WAV audio and additional working memory. For larger courses or memory-constrained devices, export individual lessons.

Run `python3 tests/production.py` after building. Set `EXPORT_TEST_ZIP` to a temporary file path to keep the synthetic lesson for testing in the learner.

### Listening variations

**Course production → Learning style** provides Listen and repeat, Recall the target, Recall the meaning, Two-way review, Dictation, Immersion and Quick revision. The sequence summary follows your settings. Target plays count the original plus repetitions. Choose 1, 2, 3 or 5. Place a 2, 4, 6 or 10 second pause before the answer or after the pair, or switch it off. Target only omits all English speech, including comparisons. Two-way review alternates the translation direction in course item order.

With alternating voices the first and third plays use the selected target voice, the second and fourth use the other voice. The English voice remains independent. Each distinct voice needs a matching approved or reviewed take for WAV export. Changing a style leaves existing recordings and edits in local storage. A rendered WAV has fixed timing and voices. Select another style and render again for a different edition.

### Captions and visual guides

The audio ZIP includes one UTF-8 WebVTT file per WAV, with the same base name. Choose it as a subtitle track in a compatible player. Caption times use the actual decoded sample offsets, rounded to milliseconds. Pauses include their recall prompt. The text follows the edited production script, so verify that recorded speech matches the script before distribution. The chapter index also carries available pronunciation fields for offline presentation. No extra speech requests are made.

### Lesson videos

In **Course production**, choose **Selected lesson**, review every spoken line and select **Prepare audio export → Render lesson video**. Keep the tab visible until the preview appears. Rendering runs locally in real time and takes about as long as listening to the lesson. **Stop** cancels rendering and keeps the prepared audio available. Preview and download before changing settings.

Videos contain the reviewed audio mix, 1280 × 720 slides, visible cue text, available pronunciation guides and recall pauses. A translation appears alongside its prompt once both have been heard. Companion VTT files remain in the audio ZIP. Studio uses WebM with VP8 and Opus when supported and otherwise tries MP4. Browser support and seeking vary. A busy device can stretch real-time capture. Check timing before sharing, especially if Studio reports a discrepancy. No screen or microphone capture, uploads or extra AI calls are required. Treat each exported video as a copy of the included recordings.

Run `node tests/video.mjs` and `python3 tests/production.py` after building. Set `EXPORT_TEST_VIDEO` to keep the test video.

### Full-course video export

Select **Entire course** in Course production. Once every spoken line is reviewed or approved, choose **Render course videos to folder** in desktop Chrome or Edge on HTTPS or localhost. Select a trusted local destination. Studio creates a unique subfolder containing numbered videos and a UTF-8 `course.m3u8` playlist for compatible players. The files include any private narration used in those lessons. Avoid shared or cloud-synced folders for private material.

Keep the tab visible and allow the full listening time. Studio renders one lesson at a time, independent of the combined audio ZIP limit. The individual lesson limit still applies. Stop retains finished files and their playlist. A new run starts from lesson one in another folder. Browsers without folder access can still offer individual lesson downloads.

Run `python3 tests/video-batch.py` after building to test two short lessons and interruption in Chromium's temporary storage.

### Resume a batch

For batches started with Phase 7J or later, choose **Entire course → Resume from batch folder**. Restore the original course settings and reimport any approved ZIPs used in the original session. Select the generated subfolder containing `bhaasa-batch.json`. Keep the tab visible. Studio checks the inputs and finished videos, skips verified lessons and restarts the interrupted lesson from its beginning. Selecting a finished batch skips all lessons.

The local checkpoint contains a course and narration checksum, video filenames, lesson titles, file checksums and timing flags. It contains no audio, credentials or folder permissions. Keep it with the playlist and videos. Changed inputs, conflicting files or an older folder without a checkpoint require restoring the originals or starting a new export in a separate folder. If capture finished before a playlist update, Studio can rebuild the missing playlist entry from the verified video.
