// Assemble final <=2 min demo video from raw screen recording, verified TTS audio clips,
// and burned-in captions in a dedicated bottom strip (covering nothing).
// Usage: node scripts/assemble-demo.mjs <raw-video.webm> <captions.srt> <audio.wav>

import { execFileSync } from 'node:child_process';
import path from 'node:path';

const [, , rawVideo, srtFile, audioFile] = process.argv;
if (!rawVideo || !srtFile || !audioFile) {
  console.error('Usage: node scripts/assemble-demo.mjs <raw-video.webm> <captions.srt> <audio.wav>');
  process.exit(1);
}

const outMp4 = path.join(process.cwd(), 'deliverables', 'SafeCross-Demo.mp4');
const srtEscaped = srtFile.replace(/\\/g, '/').replace(/:/g, '\\:');

// Pad bottom by 72 px so burned-in captions sit in a clean strip below the app UI
const vf = `pad=iw:ih+72:0:0:color=#141517,subtitles='${srtEscaped}':force_style='Alignment=2,MarginV=18,Fontsize=18,PrimaryColour=&HFFFFFF&,OutlineColour=&H141517&,BorderStyle=1'`;

execFileSync(
  'ffmpeg',
  [
    '-y',
    '-i',
    rawVideo,
    '-i',
    audioFile,
    '-vf',
    vf,
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '22',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-shortest',
    outMp4,
  ],
  { stdio: 'inherit' }
);

console.log('Assembled', outMp4);
