---
name: vo-6
description: Prepare a script for text-to-speech — normalise numbers/abbreviations, add pause/rate/pitch/profile direction markup, estimate duration, lint for things that sound wrong spoken, and export SSML or timed SRT. Use when a user wants narration, a voiceover script checked, or TTS-ready text without a paid API.
---

# VO-6

Zero-dependency Node.js toolkit. Entry points:

- CLI: `node bin/cli.js <stats|check|normalize|chunks|ssml|srt|profiles|serve> [file|-] [--profile name] [--lang code]`
- MCP stdio server: `node src/mcp.js` — tools `analyze_script`, `chunk_script`, `to_ssml`, `to_srt`, `list_profiles`
- Library: `require('./src/tts')`

## Script markup

`[pause=600ms]` `[pause=2s]` `[rate=1.2]` `[pitch=0.9]` `[voice=Name]` `[profile=calm]`
Profiles: narrator, news, storyteller, teacher, calm, energetic, announcer.

## Workflow

1. Draft the script in plain language; write numbers naturally — VO-6 expands them.
2. Run `check` and fix warnings (ALL-CAPS, over-long sentences, mixed scripts).
3. Run `stats` to confirm the estimated duration fits the slot.
4. Export `ssml` for a cloud engine, `srt` for subtitles, or open the studio (`serve`) to hear it with device voices.

## Limits

No voice cloning, no audio-file rendering, no model download. Voices come from the user's browser/OS, or from whichever engine consumes the SSML. Number expansion is English-rules only.
