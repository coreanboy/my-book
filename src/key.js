// AI 키를 다듬고, 다른 기기로 옮깁니다. 키는 QR 그림으로만 오가고 인터넷을 거치지 않습니다.
import jsQR from 'jsqr';
import { qrSvg } from './export.js';

const MARK = 'MYBOOK-KEY:'; // 주소가 아니어서, 다른 앱으로 찍어도 열리거나 전송되지 않습니다.
// 앞뒤에 딸려 온 글, 빈칸, 따옴표를 걷어 내고 키만 남깁니다.
export function cleanKey(raw) {
  const flat = raw.replace(/[\s\u200b-\u200f\u2060\ufeff]/g, '');
  return flat.match(/AIza[\w-]{35}|AQ\.[\w.-]{20,}/)?.[0] ?? flat.replace(/["'“”‘’]/g, '');
}
// Google에 물어보기 전에 알 수 있는 문제
export function keyProblem(key) {
  if (!key) return '키를 먼저 붙여 넣으세요.';
  if (/\.{2,}|[…•●*]/.test(key)) return '가운데가 가려진 키입니다. 목록에 보이는 글자가 아니라, 키 옆의 복사 단추로 전체를 복사하세요.';
  if (/[^\x21-\x7e]/.test(key)) return '키가 아닌 글자가 섞여 있습니다. 지우고 키만 다시 붙여 넣으세요.';
  if (key.length < 30 || (key.startsWith('AIza') && key.length < 39)) return `키가 ${key.length}자뿐이라 중간에 잘린 것 같습니다. 전체를 다시 복사하세요.`;
  return '';
}
export const keyQr = key => qrSvg(MARK + key);
export async function readKeyPhoto(file) {
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); } catch { throw new Error('이 사진을 열 수 없습니다. 다시 찍어 주세요.'); } finally { URL.revokeObjectURL(url); }
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  // 화면을 찍은 사진에는 물결무늬가 생기므로, 여러 크기로 줄여 가며 읽습니다. 뒤의 것은 가운데만 크게 봅니다.
  for (const [part, size] of [[1, 900], [1, 1400], [1, 600], [.6, 900], [.6, 600], [1, 2000], [.35, 700]]) {
    const w = img.naturalWidth * part, h = img.naturalHeight * part, k = Math.min(1, size / Math.max(w, h));
    c.width = Math.round(w * k); c.height = Math.round(h * k); g.imageSmoothingQuality = 'high';
    g.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, 0, 0, c.width, c.height);
    const hit = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data;
    if (hit) { if (hit.startsWith(MARK)) return hit.slice(MARK.length); throw new Error('My Book의 키 QR이 아닙니다. PC의 ‘아이폰으로 키 옮기기’ 화면을 찍으세요.'); }
  }
  throw new Error('사진에서 QR을 찾지 못했습니다. QR이 화면에 꽉 차고 흔들리지 않게 다시 찍어 주세요.');
}
