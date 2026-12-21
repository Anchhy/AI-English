# Week 24 Store Release QA & 3-Tier Device Verification Guide

Final verification protocol before submitting `kh.pocketenglishtutor.app` (AAB / IPA) to Google Play and Apple App Store.

---

## 1. Build Release Candidate & Verify Android 16 KB Page-Size Alignment

Google Play mandates that all native `.so` libraries targeting Android 15+ (`arm64-v8a`) support **16 KB (`0x4000`) ELF LOAD segment alignment** and uncompressed `jniLibs`. Our config plugin [`mobile/plugins/withAndroid16KbAlignment.js`](../mobile/plugins/withAndroid16KbAlignment.js) configures both automatically.

### Build & Inspect Commands
```powershell
cd mobile
npm run download-llama-binaries
npx expo prebuild --platform android
cd android
.\gradlew bundleRelease
```

Verify every bundled `.so` (`libllama.so`, `libwhisper.so`, `librnllama.so`, `librnwhisper.so`) has `align 2**14` (`0x4000`) using Android NDK `llvm-objdump`:
```powershell
# Expect every LOAD segment to show `align 2**14` (16384 bytes) or higher:
llvm-objdump -p app/build/intermediates/merged_native_libs/release/out/lib/arm64-v8a/*.so | Select-String "LOAD"
```

---

## 2. Three-Tier Physical Device QA Matrix

| Test Case | Tier 1: Budget 4 GB Android (Lite Pack + Sequential Unload) | Tier 2: Mid-Range 6 GB Android (Standard Pack + Resident LLM) | Tier 3: 8 GB+ Android / iPhone (Standard Pack + Resident LLM) |
| --- | :---: | :---: | :---: |
| First-launch onboarding shows accurate RAM & upfront download sizes | `[ ]` | `[ ]` | `[ ]` |
| Bundled scenarios, 100 words, 15 cheat sheets & quizzes work in Airplane Mode before download | `[ ]` | `[ ]` | `[ ]` |
| Cellular download blocked when Wi-Fi-Only Guard is ON; resumes cleanly after Wi-Fi toggle | `[ ]` | `[ ]` | `[ ]` |
| 3 MB chunked SHA-256 verification completes without memory spike | `[ ]` | `[ ]` | `[ ]` |
| Streamed chat reply + non-blocking background `correction.gbnf` card works in Airplane Mode | `[ ]` | `[ ]` | `[ ]` |
| 20+ minute voice session (Whisper STT → editable transcript → LLM → `1.0x`/`0.75x`/tap-word TTS) has 0 OOM crashes & acceptable thermals | `[ ]` | `[ ]` | `[ ]` |
| Backgrounding the app releases native LLM/Whisper RAM (`AppState === 'background'`) | `[ ]` | `[ ]` | `[ ]` |
| Daily offline SM-2 notification fires & opt-in Share Sheet exports valid JSON | `[ ]` | `[ ]` | `[ ]` |

---

## 3. Pre-Submission Content & Legal Gate

- [ ] All Khmer strings in `explanations/error_types.json`, `content/grammar_cheatsheets.json`, and `content/cefr_wordlist.json` reviewed by a native Khmer speaker (`"review_status": "approved"`).
- [ ] `docs/privacy-policy.md` hosted at a public HTTPS URL and linked in Play Console -> App Content -> Privacy Policy.
- [ ] `docs/third-party-licenses.md` accessible inside the app's Credits view.
- [ ] Zero `.gguf`, `.bin`, `.env`, or non-commercial academic corpus files (`W&I+LOCNESS`, `JFLEG`) committed or bundled inside the APK/AAB.
