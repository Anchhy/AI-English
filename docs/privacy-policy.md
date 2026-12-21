# Privacy Policy — Pocket English Tutor

**Effective Date:** December 21, 2026  
**Application:** Pocket English Tutor (`kh.pocketenglishtutor.app`)

## 1. Core Privacy Promise: 100% On-Device Processing

Pocket English Tutor is built so you can practice English **offline on your phone** without creating an account or sending your conversations to any server:
- **No User Accounts:** We do not collect your name, email address, phone number, or location inside the app.
- **On-Device AI Text & Voice:** Roleplay chat (`llama.cpp`), grammar checking, speech recognition (`whisper.cpp`), and text-to-speech run **locally on your device**. Voice recordings are transcribed in temporary local memory/storage and deleted immediately after transcription.
- **Local-Only Database:** Your chat history, saved grammar mistakes, SM-2 flashcards, and daily streaks are stored exclusively in an on-device SQLite database (`pocket_english_tutor.db`). Uninstalling the app or clearing app storage permanently deletes this data.

## 2. When Network Access Is Used

The app connects to the internet **only** when you explicitly choose to:
1. **Download Offline AI Model Packs:** One-time HTTPS downloads of open-weight AI model files (`.gguf` / `.bin`) from Hugging Face or our model CDN over Wi-Fi, verified locally via SHA-256 checksums.
2. **In-App Purchases (Optional Pro Pack):** Processed directly by Google Play Billing or Apple App Store; we never see or store your payment card details.
3. **Explicit Opt-In Feedback Sharing:** If you flag a wrong grammar correction and tap **"Share Opt-In Feedback Bundle"**, your phone opens the system Share Sheet with a transparent JSON file containing only the flagged sentence pair, device RAM tier, and anonymized aggregate counts—never your private chat transcripts.

## 3. Third-Party Trackers & Analytics

Pocket English Tutor bundles **zero** third-party advertising SDKs, behavioral trackers, or cloud crash-analytics beacons.

## 4. Contact

For privacy questions or data inquiries, contact the developer via the support email listed on the Google Play / App Store store page (`https://github.com/Anchhy/AI-English`).
