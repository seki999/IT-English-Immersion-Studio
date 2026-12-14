# Known issues and limitations

Honest list as of the first release (v0.1.0). Items marked 🔜 are on the roadmap.

## Content
- **Interview bank has 50 questions** (target 500) and **10 workplace scenarios** (target 50). The engine and validator are ready; content needs to be generated and imported. 🔜
- **Meeting episodes are short.** Each of the 5 “Project Skyline” episodes runs about 2–3 minutes (14–26 lines); durations are computed from word count, not padded. Long-format meetings are not written yet. 🔜
- **No images are generated yet.** All 50 requested images show labelled placeholders until Codex generates them (see IMAGE_GENERATION_GUIDE.md). 🔜
- No pre-recorded audio: everything is spoken by the device's TTS voices, so quality and accents depend on the OS and browser.

## Speech
- **Voices differ per device.** Character accents (en-GB, en-AU, en-IN …) are used only if such a voice is installed; otherwise the closest English voice is used. Settings → Voice lists installed voices.
- **Avatar mouth movement is simulated.** Web Speech gives no audio stream, so the mouth follows a loudness envelope. It is not phoneme-accurate lip sync, and the UI says so.
- **Android Chrome** may stop speech synthesis when the screen locks; keep the screen on for TV mode.
- **Speech recognition**:
  - Chrome and Edge send audio to the vendor's cloud service. That is why it is off until you consent in Settings.
  - Firefox has no Web Speech recognition. Type the transcript instead.
  - Local Whisper downloads a model (tens of MB) from jsDelivr/Hugging Face on first use. It is experimental and **not covered by automated tests**.
- **No pronunciation scoring.** By design, no fake phoneme, stress or intonation scores are shown. Analysis covers wording, keywords and fluency (pauses, fillers, WPM) based on the transcript only.

## Optional services
- **UniversalCloudBackend sync** is implemented against the backend's documented endpoints, but has **not been tested against a live server** (no public URL exists yet). It is disabled by default.
- **OpenAI-compatible API**:
  - The key is stored unencrypted in this browser's IndexedDB. Use a restricted key.
  - Some providers block browser (CORS) requests.
  - The adapter is unit-tested only for the prompt-only default; live calls are not covered by tests.

## Technical
- 3D models fall back to 2D on devices without WebGL. The automated e2e tests run in headless Chromium and accept either mode, so 3D rendering quality is verified manually, not in CI.
- The `three` chunk is about 570 KB (gzip about 140 KB) and the bundled content chunk is about 535 KB (gzip about 160 KB). Both are cached by the service worker after the first load.
- `npm install` prints a warning that esbuild's install script was not approved. The esbuild binary is shipped via its optional platform package and works; no action needed.
- Prettier formatting is available (`npm run format`) but not enforced in CI.
