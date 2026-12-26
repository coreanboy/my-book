import { unflow } from './paginate.js';
// 200자 원고지(20칸 × 10줄) 기준으로 줄 수를 셉니다. 문단 첫 칸은 비우고, 숫자와 영문은 한 칸에 두 자씩 넣습니다.
export function linesOf(text) {
  if (!text.trim()) return 0;
  let n = 0;
  for (const part of text.split('\n')) {
    let cells = 1;
    for (const run of part.match(/[A-Za-z0-9]+|[^A-Za-z0-9]/gu) || []) cells += /^[A-Za-z0-9]/.test(run) ? Math.ceil(run.length / 2) : 1;
    n += Math.ceil(cells / 20);
  }
  return n;
}
export function blocksOfJson(node, out = []) {
  if (!node) return out;
  if (['paragraph', 'heading', 'codeBlock'].includes(node.type))
    out.push((node.content || []).map(c => c.type === 'hardBreak' ? '\n' : c.text || '').join(''));
  else (node.content || []).forEach(c => blocksOfJson(c, out));
  return out;
}
export function measure(doc) {
  const b = blocksOfJson(unflow(doc));
  return { lines: b.reduce((n, t) => n + linesOf(t), 0), chars: b.reduce((n, t) => n + [...t.replace(/\s/g, '')].length, 0) };
}
