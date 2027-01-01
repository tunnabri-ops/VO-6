# VO-6

**Turn any script into speech with the voices already on your device — no account, no API key, no model download.**

Modern TTS models are impressive, but they need a GPU, a multi-gigabyte download, or a paid API. Meanwhile every browser and phone already ships with speech voices in dozens of languages. VO-6 is the missing layer between your text and those voices: it prepares the script so it *sounds* right, then speaks it, or exports it for a cloud engine.

## What it does

- **Speaks your script in the browser** using `speechSynthesis`, with a live utterance queue that highlights the line being read, plus play / pause / resume / stop.
- **Normalises text the way a person reads it** — `42` → "forty-two", `$19.99` → "nineteen point nine nine dollars", `50%` → "fifty percent", `1st` → "first", `3:30 pm` → "three thirty p m", `Dr.` → "Doctor", URLs shortened to their host, emoji dropped.
- **Inline direction markup** anywhere in the script:
  - `[pause=600ms]` / `[pause=2s]` — silence between lines
  - `[rate=1.2]`, `[pitch=0.9]` — speed and pitch from that point on
  - `[voice=Aria]` — prefer a named voice
  - `[profile=calm]` — switch voice profile mid-script
- **7 voice profiles** — narrator, news, storyteller, teacher, calm, energetic, announcer (rate/pitch/volume presets you can still fine-tune with sliders).
- **Language detection by script** — Bengali, Hindi, Arabic, Chinese, Japanese, Korean, Russian, Greek, Hebrew, Thai, Tamil, Telugu, English — used to auto-pick a matching device voice.
- **Smart chunking** — long scripts are split into speakable utterances at sentence and clause boundaries (including the Bengali danda `।`), because engines stall or cut off on very long input.
- **Script lint** — warns about ALL-CAPS words that get spelled out, sentences too long to breathe through, mixed scripts one voice will mispronounce, and unknown markup that would be read aloud.
- **Duration estimate** per profile before you press play, and **timed `.srt` subtitles** aligned to the estimated narration.
- **SSML export** for cloud TTS engines (Azure, Google, Amazon Polly style prosody/break/voice tags).
- **CLI + MCP server** so scripts and AI agents can prepare narration programmatically.

## Quick start

Requires Node.js 18+. Zero dependencies.

```bash
git clone https://github.com/tunnabri-ops/VO-6.git
cd VO-6

# Web studio (voices come from your browser/OS)
node bin/cli.js serve            # http://127.0.0.1:4173

# CLI
node bin/cli.js stats examples/demo-script.txt
node bin/cli.js check examples/demo-script.txt
node bin/cli.js normalize examples/demo-script.txt
node bin/cli.js ssml examples/demo-script.txt > script.ssml
node bin/cli.js srt  examples/demo-script.txt > script.srt
node bin/cli.js profiles
```

Scripts can also be piped: `echo "Hello 42." | node bin/cli.js normalize -`

## MCP server

For AI agents that need to prepare narration:

```bash
node src/mcp.js
```

Tools: `analyze_script`, `chunk_script`, `to_ssml`, `to_srt`, `list_profiles`.

## Honest limits

- VO-6 does **not** clone voices, train models, or render MP3/WAV files. It prepares scripts and drives the voices your device already has, or exports SSML/SRT for an engine that does render audio.
- Voice quality, available languages, and whether a voice works offline depend entirely on your browser/OS. If no voice matches the script's language, the default voice is used and pronunciation will suffer — the lint warns about mixed scripts, but it cannot invent a voice.
- Number/abbreviation expansion follows English rules; other languages' digits are passed through for the voice to handle.
- Duration and SRT timings are estimates from words-per-minute models, not measured audio.

## Tests

```bash
node test/tts.test.js   # 19 tests, zero dependencies
```

## Licence

MIT — see [LICENSE](LICENSE).

*Inspired by [OpenBMB/VoxCPM](https://github.com/OpenBMB/VoxCPM) — multilingual TTS is having a moment; VO-6 takes the opposite route and makes the voices you already own sound good.*
