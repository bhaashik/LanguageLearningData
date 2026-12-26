# Changelog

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
