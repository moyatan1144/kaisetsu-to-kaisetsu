import { describe, expect, it } from 'vitest';
import { normalizeDoc } from './split';
import { dropPreamble, readable } from './text';

describe('normalizeDoc', () => {
  it('中身のないブロックを落とし、足りない項目を空にする', () => {
    const d = normalizeDoc({ subject: '数学', semantic: [{ label: 'a', role: '解説', text: 'x' }, { label: 'b', role: '', text: '' }] as any });
    expect(d.semantic).toEqual([{ part: '', label: 'a', role: '解説', text: 'x' }]);
    expect(d.paragraph).toEqual([]);
    expect(d.problem).toBe('');
  });
});

describe('dropPreamble', () => {
  async function run(chunks: string[]) {
    async function* s() { for (const c of chunks) yield c; }
    let out = '';
    for await (const t of dropPreamble(s())) out += t;
    return out;
  }
  it('最初の見出しより前の挨拶を落とす', async () => {
    expect(await run(['いい質問ですね！', '\n\n### この解説', 'が飛ばしていること\n本文'])).toBe('### この解説が飛ばしていること\n本文');
  });
  it('見出しがなければそのまま', async () => {
    expect(await run(['本文だけ'])).toBe('本文だけ');
  });
});

describe('readable', () => {
  it('紙面の折り返しをつなぎ、分数を縦にする', () => {
    expect(readable('かけて $6$ になる2数は\n$-2$ と $-3$。\n$1/3$')).toBe('かけて $6$ になる2数は$-2$ と $-3$。\n$\\dfrac{1}{3}$');
  });
});
