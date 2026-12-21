# Pocket English Tutor — Mobile App (`mobile/`, Completed Through Week 8)

Offline-first **React Native (Expo SDK 52 + TypeScript + `expo-sqlite` + `llama.rn`)** mobile application for **Pocket English Tutor**, completing both:
- **Weeks 4–5 Milestone:** App shell, navigation, SQLite v2 database + migrations, Core 12 MVP vs. All 20 roleplays, session history & resumption, 100 CEFR words, 15 Khmer-tailored grammar cheat sheets, SM-2 spaced repetition, and local wrong-correction reports.
- **Weeks 6–8 Milestone:** Hardware RAM detection (`Lite` ~4 GB vs. `Standard` 6+ GB), Wi-Fi-only resumable GGUF downloader (`expo-file-system` + `expo-network` + SQLite pause state), non-OOM 3 MB chunked SHA-256 checksum verification, and native **`llama.rn`** on-device inference with **streamed Roleplay Chat** + **GBNF-constrained Grammar Correction** (`prompts/correction.gbnf`).

---

## Architecture Highlights

- **Single Source of Truth Prompts (`scripts/sync-bundled-content.mjs`):** Syncs `scenarios/scenarios.json`, `explanations/error_types.json`, `content/*.json`, `prompts/chat.md`, `prompts/correction.md`, and `prompts/correction.gbnf` into `src/bundled/`.
- **Sliding-Window Context Builder (`src/services/contextBuilder.ts`):** Injects CEFR level + scenario persona + **last 8 SQLite messages** + `/no_think` into Chat, and enforces GBNF JSON grammar on Correction.
- **Crash-Safe Native Guard (`src/services/inferenceAdapter.ts`):**
  - **Custom Dev Client / Release APK (`npx expo run:android`):** Links native C++ `RNLlama` (`llama.rn`), loads SHA-256-verified GGUF packs on-device, serializes Chat → Correction calls via `AsyncMutex`, and releases `LlamaContext` RAM automatically when backgrounded.
  - **Expo Go Fallback:** Safely detects that `RNLlama` C++ isn't bundled in Play Store Expo Go (zero startup crash), allowing instant testing of SQLite v2, Wi-Fi downloader + SHA-256 verifier, bundled content, AND an optional **LAN Ollama Dev Bridge** (`http://<PC-IP>:11434`).

---

## How to Test

### 1. Automated Unit Tests & TypeScript Check
```powershell
cd mobile
npm test
npm run typecheck
```

### 2. Fast Phone Testing in Expo Go (No Android Studio Build Wait)
```powershell
cd mobile
npx expo start
```
1. Open the **Models** tab:
   - Check detected physical RAM, free storage, and recommended tier (`LITE` vs. `STANDARD`).
   - Tap **Run 2s Wi-Fi + SHA-256 Self-Test** on the *Diagnostic Self-Test Probe (7.5 KB)* card to test live Wi-Fi gating, `DownloadResumable`, SQLite state persistence, and 3 MB chunked SHA-256 verification in 2 seconds.
   - *(Optional live AI in Expo Go)*: Run `$env:OLLAMA_HOST="0.0.0.0:11434"; ollama serve` on your PC, toggle **Developer LAN Ollama Bridge** on in the Models tab (`http://<YOUR-PC-LAN-IP>:11434`), and chat in any Roleplay!

### 3. Real On-Device `llama.rn` GGUF Build (Android Physical Phone)
Requires Android SDK / NDK installed and USB debugging enabled on an `arm64-v8a` Android phone:
```powershell
cd mobile
# 1. Fetch prebuilt llama.rn native C++ binaries once
npm run download-llama-binaries

# 2. Build & install Custom Dev Client APK onto your connected Android phone
npx expo run:android
```
Once installed on the phone:
1. Open the **Models** tab over Wi-Fi.
2. Download the recommended GGUF pack (`Qwen3-1.7B-Q4_K_M.gguf` `1.03 GiB` for 4 GB phones, or `Qwen3-4B-Q4_K_M.gguf` `2.33 GiB` for 6+ GB phones) — pause/resume works across app restarts, and SHA-256 is verified automatically before activation.
3. Tap **Load in llama.rn**, turn off Wi-Fi / enable Airplane Mode, and run full 100% offline roleplay + GBNF grammar correction!
