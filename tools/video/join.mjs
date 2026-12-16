// 완성된 장면을 대본 순서로 이어 붙인다: node tools/video/join.mjs → video-out/전체.mp4 · 전체_720p.mp4 · 전체.srt
import fs from 'node:fs';
import { spawnSync, execFileSync } from 'node:child_process';
import { findFfmpeg } from './studio.mjs';
const ff = findFfmpeg(), O = 'video-out/';
const key = n => n.split('-').map(Number);
const list = fs.readdirSync(O).map(f => (f.match(/^(\d+-\d+)\.mp4$/) || [])[1]).filter(Boolean).sort((a, b) => key(a)[0] - key(b)[0] || key(a)[1] - key(b)[1]);
const sec = t => { const [h, m, s] = t.replace(',', '.').split(':').map(Number); return h * 3600 + m * 60 + s; };
const str = t => new Date(Math.round(t * 1000)).toISOString().slice(11, 23).replace('.', ',');
let at = 0, no = 0, srt = ''; const toc = [];
for (const n of list) {
    const d = sec(spawnSync(ff, ['-i', `${O}${n}.mp4`], { encoding: 'utf8' }).stderr.match(/Duration: ([\d:.]+)/)[1]);
    toc.push(`${str(at).slice(0, 8)} ${n}`);
    if (fs.existsSync(`${O}${n}.srt`)) for (const b of fs.readFileSync(`${O}${n}.srt`, 'utf8').replace(/\r/g, '').trim().split(/\n\n+/)) {
        const [, t, ...txt] = b.split('\n'); const [a, z] = t.split(' --> ');
        srt += `${++no}\n${str(at + sec(a))} --> ${str(at + sec(z))}\n${txt.join('\n')}\n\n`;
    }
    at += d;
}
fs.writeFileSync(`${O}work/join.txt`, list.map(n => `file '../${n}.mp4'`).join('\n'));
fs.writeFileSync(`${O}전체.srt`, srt);
const join = (...a) => execFileSync(ff, ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', `${O}work/join.txt`, ...a]);
join('-c', 'copy', '-movflags', '+faststart', `${O}전체.mp4`);
join('-vf', 'scale=1280:720', '-c:v', 'libx264', '-preset', 'slow', '-crf', '32', '-c:a', 'aac', '-b:a', '56k', '-movflags', '+faststart', `${O}전체_720p.mp4`);
console.log(toc.join('\n') + `\n길이 ${str(at).slice(0, 8)}`);
