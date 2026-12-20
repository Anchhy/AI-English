# Pocket English Tutor: Technology Stack and Architecture

## 1. Big picture

Everything runs on the phone. The only network use is the one-time model download.

```
User (text or voice)
   │
   ▼
[Speech-to-text]  whisper.cpp (Base/Small)      ← voice mode only
   │  editable transcript
   ▼
[Context builder]  level + scenario + last 6-8 messages (SQLite)
   │
   ├──► [Chat call]        llama.cpp → short roleplay reply (streamed)
   │
   └──► [Correction call]  llama.cpp + JSON grammar → {original, corrected, error_type}
            │
            ▼
        [Explanation table]  bundled human-written text per error_type (English + native language)
   │
   ▼
[Text-to-speech]  Piper or Kokoro               ← voice mode only
   │
   ▼
[SQLite]  messages, mistakes, flashcards (SM-2), stats
```

## 2. Stack by layer

| Layer | Choice | Why |
| --- | --- | --- |
| **App framework** | React Native (`llama.rn`, `whisper.rn`) or Flutter (C++ FFI bindings) | Use whichever you already know. Both can call the native inference libraries |
| **LLM runtime** | llama.cpp with GGUF models, Q4_K_M quantization | Runs on CPU (and GPU/NPU where supported) on phones |
| **Output control** | GBNF / JSON-schema grammar | Makes the correction output always valid JSON |
| **Speech recognition** | whisper.cpp, Base or Small | Offline; Small is more accurate on accented speech but heavier |
| **Text to speech** | Piper (light) or Kokoro (higher quality) | Offline voices; pick by device tier |
| **Database** | SQLite | Chats, mistakes, flashcards, review schedule, local stats |
| **Spaced repetition** | SM-2 algorithm | Simple, well known, runs locally |
| **Model delivery** | Hosted on a CDN or Hugging Face, downloaded over Wi-Fi | Resumable download with checksum verification |
| **Prompt testing** | Ollama or llama.cpp on a laptop | Benchmark before writing app code |
| **Fine-tuning (only if needed)** | Unsloth QLoRA, exported to GGUF | Narrow correction-task dataset only |

## 3. Key design decisions

- **Split chat from correction.** One call plays the partner. A second, constrained call produces the correction. Small models fail when asked to do both at once.
- **The model never writes explanations.** It outputs only `error_type`, and the app shows pre-written, human-checked text. This avoids poor native-language output from small models.
- **Evaluation gates the model choice.** A labeled eval set (errors plus correct sentences) decides which model ships, and the false-positive rate matters as much as the catch rate.
- **Correct sentences are protected.** If the "fix" is near-identical to the original, or the model flags an already-correct sentence, the correction is dropped.
- **Bundled content works first.** Scenarios, CEFR word list and grammar cheat sheets are in the app, so it's useful before the model finishes downloading.

## 4. Device tiers

| Tier | RAM | Model | Voice |
| --- | --- | --- | --- |
| **Lite** | about 4 GB | 1B-2B | Text-only or Piper plus Whisper Base |
| **Standard** | 6 GB and up | 3B-4B | Piper or Kokoro plus Whisper Small |

The app detects RAM on first launch and suggests a pack.

## 5. Memory and performance strategy

- Don't assume all three models fit in memory together. The plan tests two designs: keep the LLM loaded and swap only speech recognition and TTS, or unload everything between stages.
- Set a latency target and measure it on your lowest-tier phone.
- Release model memory when the app goes to the background.
- Watch for heat and out-of-memory crashes in long voice sessions.

## 6. SQLite data model (starting point)

- `sessions`: scenario, level, start time
- `messages`: session, role, text, timestamp
- `mistakes`: message, error_type, original, corrected, count
- `flashcards`: source mistake or word, ease, interval, next review date
- `reports`: wrong-correction reports (exportable only with the user's opt-in)

## 7. Privacy and release notes

- No account and no server calls during use. Analytics stay on the device unless users opt in.
- Check each model's license before commercial release.
- Verify native library requirements for current store rules (for example Android 16 KB page alignment).

