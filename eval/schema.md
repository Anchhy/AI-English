# Evaluation Dataset Schema (`eval/eval.jsonl`)

Each line in `eval/eval.jsonl` is a standalone UTF-8 JSON object representing one single-sentence evaluation item for the grammar correction benchmark.

## Record Format

```json
{
  "id": "syn-err-001",
  "text": "Yesterday I go to the market with my sister.",
  "has_error": true,
  "corrected": "Yesterday I went to the market with my sister.",
  "error_types": ["verb_tense"],
  "level": "A1",
  "source": "synthetic",
  "license": "CC0-1.0"
}
```

## Field Definitions

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `string` | Yes | Unique stable identifier (e.g., `syn-err-001`, `syn-ok-001`, `wi-0042`, `jfleg-0108`, `khmer-pilot-001`). |
| `text` | `string` | Yes | Input learner sentence passed verbatim to the correction model. |
| `has_error` | `boolean` | Yes | `true` if `text` requires grammatical/lexical/orthographic correction; `false` if already acceptable natural English. |
| `corrected` | `string` | Yes | Gold reference correction. Must equal `text` verbatim when `has_error` is `false`. |
| `error_types` | `string[]` | Yes | List of error category IDs from `explanations/error_types.json`. Must be `[]` when `has_error` is `false`, and contain 1+ valid IDs (primary error listed first) when `has_error` is `true`. |
| `level` | `string` | Yes | Estimated CEFR level of the utterance: `"A1"`, `"A2"`, `"B1"`, `"B2"`, or `"C1"`. |
| `source` | `string` | Yes | Provenance tag. Must be `"synthetic"` for any project/AI-authored item, or an explicit dataset/collection identifier (e.g., `"wi_locness_bea2019"`, `"jfleg"`, `"pilot_khmer_optin_2027"`). **Never label invented sentences as real learner data.** |
| `license` | `string` | Yes | License or usage permission governing the item (e.g., `"CC0-1.0"`, `"CC-BY-NC-SA-4.0"`, `"BEA-2019 Research Terms"`, `"Learner Written Consent"`). |

## Allowed `error_types` Values

Must match `explanations/error_types.json`:
- `missing_article`
- `wrong_article`
- `verb_tense`
- `subject_verb_agreement`
- `preposition`
- `word_order`
- `plural_noun`
- `missing_verb_be`
- `missing_auxiliary`
- `modal_verb`
- `pronoun_form`
- `word_choice`
- `spelling`
- `capitalization_punctuation`
- `other`

*(Note: In model predictions from `prompts/correction.md`, `"none"` is returned when no error is detected. In `eval.jsonl`, clean items use `"has_error": false` and `"error_types": []`.)*
