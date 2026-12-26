import { scene } from './sample-scene.js';
import { scoreFor } from './music.js';
import { COVER, TOC, END, year } from './matter.js';
const p = t => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
// 앱의 기능을 보여 주려고 새로 쓴 짧은 이야기입니다.
export function sample(uid) {
  const a = uid(), b = uid(), c = uid(), m1 = uid(), m2 = uid();
  const sk = (asset, size, align, caption) => ({ type: 'sketch', attrs: { asset, size, align, caption } });
  const page = (music, ...content) => ({ type: 'page', attrs: { music, flow: null }, content });
  return {
    book: { id: uid(), rev: 0, title: '등대가 쉬는 밤', author: '예시 책', memo: '작은 섬의 등대지기 해수와 할머니의 이야기. 담담하고 조용한 말투.', goal: 200, url: '', log: [], cover: { ...COVER, subtitle: '섬에 남은 두 개의 불빛', bg: '#2d4357', pic: b }, toc: { ...TOC }, end: { ...END, date: year(), text: '불을 켜는 이야기보다 불이 꺼진 동안의 이야기를 쓰고 싶었습니다. 오래 기다려 본 사람이라면 해수의 걸음 수를 함께 세어 주리라 믿습니다.\n\n이 책은 앱을 살펴보기 위한 예시입니다. 자유롭게 고쳐 써도 좋습니다.', rights: '이 예시 책은 누구나 자유롭게 쓸 수 있습니다.' }, chapters: [
      { id: uid(), title: '불이 꺼진 자리', doc: { type: 'doc', content: [
        page(m1, sk(a, 'medium', 'right', '섬의 저녁'), p('섬의 겨울은 언제나 바람보다 소리가 먼저 왔다. 해수는 빈 부두에 홀로 서서 마지막 배가 떠난 물길을 오래 바라보았다. 물결은 이미 배의 흔적을 지운 뒤였다.'), p('마을에는 이제 불 켜진 집이 두 채뿐이었다. 하나는 할머니의 집이고, 하나는 등대였다. 해수는 두 불빛 사이를 매일 걸었다. 걸음 수를 세다가 잊고, 잊은 자리에서 다시 세었다.'), p('“오늘은 네가 먼저 켜 보렴.”'), p('할머니는 등대의 문을 열며 말했다. 문은 오래된 배처럼 삐걱거렸다. 해수는 대답 대신 외투의 단추를 하나 더 채웠다.')),
        page(null, p('계단은 백스물두 개였다. 할머니는 열여덟 번째 계단에서 늘 쉬었고, 해수는 그 자리에 방석을 놓아두었다. 창으로 들어온 저녁 빛이 방석 위에 먼저 앉아 있었다.'), p('“불을 켜는 건 어렵지 않아. 꺼진 동안을 견디는 게 어렵지.”'), p('해수는 그 말을 못 들은 척했다. 외로운 말은 대답하지 않으면 스스로 문을 닫고 나간다고 믿었기 때문이다.')),
      ] } },
      { id: uid(), title: '안개 속의 배', doc: { type: 'doc', content: [
        page(m2, sk(b, 'large', 'center', '안개가 걷히던 순간'), p('안개는 자정 무렵에 섬을 덮었다. 달빛은 물 위에서 길을 잃었고, 별은 하나씩 이름을 지웠다. 해수는 꿈을 꾸는 것 같다고 생각했다.'), p('그때 아주 먼 곳에서 노래가 들렸다. 사람의 목소리 같기도 하고, 바다가 숨을 고르는 소리 같기도 했다.')),
        page(null, sk(c, 'small', 'left', ''), p('해수는 등대의 불을 켰다. 빛이 안개를 천천히 밀어내자 작은 배 한 척이 모습을 드러냈다. 배에는 아무도 없었다. 노 하나와, 오래전 할머니가 잃어버렸다던 등불 하나가 놓여 있을 뿐이었다.'), p('등불은 아직 따뜻했다.')),
      ] } },
    ] },
    assets: [[a, { kind: 'sketch', style: '수묵화', seed: 3, strokes: scene('수묵화') }], [b, { kind: 'sketch', style: '채색화', seed: 5, strokes: scene('채색화') }], [c, { kind: 'sketch', style: '크로키', seed: 8, strokes: scene('크로키') }],
      [m1, { ...scoreFor('쓸쓸함', 7), title: '빈 부두' }], [m2, { ...scoreFor('신비', 21), title: '안개의 노래' }]],
  };
}
