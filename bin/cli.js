#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const tts = require('../src/tts');

const HELP = `VO-6 — prepare any script for text-to-speech

Usage:
  vo6 stats <file|->            Word/sentence counts, language, estimated duration
  vo6 check <file|->            Lint a script for things that sound wrong spoken
  vo6 normalize <file|->        Print the text exactly as it will be spoken
  vo6 chunks <file|->           Print speakable chunks, one per line
  vo6 ssml <file|->             Export SSML for cloud TTS engines
  vo6 srt <file|->              Export timed .srt subtitles for the narration
  vo6 profiles                  List built-in voice profiles
  vo6 serve [--port 4173]       Start the local web studio (127.0.0.1)

Options:
  --profile <name>   Voice profile (default: narrator)
  --lang <code>      Force language code, e.g. bn, en, ar

Script markup: [pause=600ms] [rate=1.2] [pitch=0.9] [voice=Name] [profile=calm]
`;

function readInput(arg) {
  if (!arg || arg === '-') return fs.readFileSync(0, 'utf8');
  return fs.readFileSync(arg, 'utf8');
}

function main(argv) {
  const args = argv.slice(2);
  const cmd = args[0];
  const opts = { profile: 'narrator', lang: undefined, port: 4173 };
  const positional = [];
  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--profile') opts.profile = args[++i];
    else if (args[i] === '--lang') opts.lang = args[++i];
    else if (args[i] === '--port') opts.port = parseInt(args[++i], 10);
    else positional.push(args[i]);
  }
  if (!cmd || cmd === '--help' || cmd === '-h') { console.log(HELP); return 0; }
  if (cmd === 'profiles') {
    for (const [name, p] of Object.entries(tts.PROFILES)) {
      console.log(`${name.padEnd(12)} rate ${p.rate}  pitch ${p.pitch}  ${p.description}`);
    }
    return 0;
  }
  if (cmd === 'serve') {
    require('../src/server').start(opts.port);
    return 0;
  }
  const text = readInput(positional[0]);
  switch (cmd) {
    case 'stats': console.log(JSON.stringify(tts.scriptStats(text, opts.profile), null, 2)); break;
    case 'check': {
      const warnings = tts.validateScript(text);
      if (!warnings.length) console.log('No issues found.');
      for (const w of warnings) console.log(`${w.level.toUpperCase()}: ${w.message}`);
      if (warnings.some(w => w.level === 'error')) return 1;
      break;
    }
    case 'normalize': console.log(tts.normalizeText(text)); break;
    case 'chunks': console.log(tts.chunkText(tts.normalizeText(text)).join('\n')); break;
    case 'ssml': process.stdout.write(tts.toSSML(text, opts)); break;
    case 'srt': process.stdout.write(tts.toSRT(text, opts)); break;
    default: console.error(`Unknown command: ${cmd}\n\n${HELP}`); return 1;
  }
  return 0;
}

if (require.main === module) {
  try { process.exitCode = main(process.argv); }
  catch (err) { console.error(`Error: ${err.message}`); process.exitCode = 1; }
}
module.exports = { main };
