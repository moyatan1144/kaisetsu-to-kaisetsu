// AI の答え(ブロック分け)を、決まった形にそろえる(以前はサーバーでしていた)
import type { Block, SplitResult } from './ai/types';

const fix = (a: unknown): Block[] =>
  (Array.isArray(a) ? a : [])
    .filter((b) => b && b.text)
    .map((b) => ({ part: String(b.part ?? '').trim(), label: String(b.label ?? ''), role: String(b.role ?? ''), text: String(b.text) }));

export const normalizeDoc = (r: Partial<SplitResult> | null | undefined): SplitResult => ({
  subject: String(r?.subject ?? ''),
  summary: String(r?.summary ?? ''),
  problem: String(r?.problem ?? ''),
  semantic: fix(r?.semantic),
  paragraph: fix(r?.paragraph),
});
