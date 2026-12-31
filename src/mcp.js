#!/usr/bin/env node
'use strict';
/** Minimal MCP stdio server (JSON-RPC 2.0, newline-delimited). */
const readline = require('readline');
const tts = require('./tts');

const TOOLS = [
  { name: 'analyze_script', description: 'Stats, language, estimated duration and lint warnings for a TTS script.',
    inputSchema: { type: 'object', properties: { text: { type: 'string' }, profile: { type: 'string' } }, required: ['text'] } },
  { name: 'chunk_script', description: 'Split a script into speakable chunks with numbers/abbreviations expanded.',
    inputSchema: { type: 'object', properties: { text: { type: 'string' }, maxChars: { type: 'number' } }, required: ['text'] } },
  { name: 'to_ssml', description: 'Convert a script (with [pause]/[rate]/[pitch]/[voice]/[profile] markup) to SSML.',
    inputSchema: { type: 'object', properties: { text: { type: 'string' }, profile: { type: 'string' }, lang: { type: 'string' } }, required: ['text'] } },
  { name: 'to_srt', description: 'Timed SRT subtitles aligned to the estimated narration.',
    inputSchema: { type: 'object', properties: { text: { type: 'string' }, profile: { type: 'string' } }, required: ['text'] } },
  { name: 'list_profiles', description: 'Built-in voice profiles (rate/pitch/volume).',
    inputSchema: { type: 'object', properties: {} } },
];

function callTool(name, args = {}) {
  switch (name) {
    case 'analyze_script':
      return { stats: tts.scriptStats(args.text || '', args.profile || 'narrator'),
               warnings: tts.validateScript(args.text || '') };
    case 'chunk_script':
      return { chunks: tts.chunkText(tts.normalizeText(args.text || ''), args.maxChars || 180) };
    case 'to_ssml': return { ssml: tts.toSSML(args.text || '', args) };
    case 'to_srt': return { srt: tts.toSRT(args.text || '', args) };
    case 'list_profiles': return { profiles: tts.PROFILES };
    default: throw new Error(`Unknown tool: ${name}`);
  }
}

function handle(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return { jsonrpc: '2.0', id, result: { protocolVersion: '2024-11-05',
      capabilities: { tools: {} }, serverInfo: { name: 'vo6', version: '1.0.0' } } };
  }
  if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
  if (method === 'tools/call') {
    try {
      const result = callTool(params.name, params.arguments || {});
      return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] } };
    } catch (err) {
      return { jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: err.message }] } };
    }
  }
  if (id === undefined) return null; // notification
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}

if (require.main === module) {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', line => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    const reply = handle(msg);
    if (reply) process.stdout.write(JSON.stringify(reply) + '\n');
  });
}

module.exports = { TOOLS, callTool, handle };
