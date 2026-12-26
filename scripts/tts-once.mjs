// ONE-SHOT Gemini TTS request (voice: Puck) using GEMINI_API_KEY from SlayHacks\.env.local.
// Never prints, copies, or commits the key. No retries.
// Usage: node scripts/tts-once.mjs

import fs from 'node:fs';
import path from 'node:path';

const ENV_PATH = 'C:\\Users\\AryanSachin\\Desktop\\SlayHacks\\.env.local';
const envText = fs.readFileSync(ENV_PATH, 'utf8');
const keyMatch = envText.match(/^GEMINI_API_KEY=(.+)$/m);
if (!keyMatch) {
  console.error('GEMINI_API_KEY not found in SlayHacks .env.local');
  process.exit(1);
}
const apiKey = keyMatch[1].trim().replace(/^["']|["']$/g, '');

const scriptLines = fs
  .readFileSync(path.join(process.cwd(), 'deliverables', 'demo-script.md'), 'utf8')
  .split(/\r?\n/)
  .map((l) => l.match(/^\d+\.\s+`(.+)`$/)?.[1])
  .filter(Boolean);

if (scriptLines.length === 0) {
  console.error('No caption lines found in deliverables/demo-script.md');
  process.exit(1);
}

const fullText = scriptLines.join(' ');
console.log(`Sending 1 TTS request (${scriptLines.length} lines, ${fullText.length} chars, voice=Puck)...`);

const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`;
const body = {
  contents: [{ parts: [{ text: fullText }] }],
  generationConfig: {
    responseModalities: ['AUDIO'],
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: { voiceName: 'Puck' },
      },
    },
  },
};

const res = await fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

if (!res.ok) {
  const errText = await res.text();
  console.error(`TTS failed with HTTP ${res.status}: ${errText.slice(0, 400)}`);
  process.exit(1);
}

const json = await res.json();
const part = json?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
if (!part) {
  console.error('No audio inlineData returned in Gemini response.');
  process.exit(1);
}

const mime = part.inlineData.mimeType || 'audio/L16;rate=24000';
const audioBuf = Buffer.from(part.inlineData.data, 'base64');
const outDir = path.join(process.cwd(), 'deliverables', 'video-raw');
fs.mkdirSync(outDir, { recursive: true });
const wavPath = path.join(outDir, 'narration.wav');

if (mime.includes('wav')) {
  fs.writeFileSync(wavPath, audioBuf);
} else {
  // Wrap 24kHz 16-bit mono PCM in a standard WAV header
  const rateMatch = mime.match(/rate=(\d+)/);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + audioBuf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM
  header.writeUInt16LE(1, 20);  // linear PCM
  header.writeUInt16LE(1, 22);  // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(audioBuf.length, 40);
  fs.writeFileSync(wavPath, Buffer.concat([header, audioBuf]));
}

console.log(`Saved ${wavPath} (${(fs.statSync(wavPath).size / 1024).toFixed(1)} KB, mime=${mime})`);
