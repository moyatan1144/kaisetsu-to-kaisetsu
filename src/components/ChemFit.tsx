"use client";
// 化学反応式を枠に収めて表示する(MathText から使う)。
// 式は「左辺」「→ 右辺」のかたまりに分けてあり、かたまりの中では改行しない(矢印の前でだけ改行できる)。
// 1つのかたまりが枠より広いときは、横に動かさずに文字を小さくして収める。
import { useLayoutEffect, useRef } from "react";

/** 画面上の幅を持ついちばん近い親(文の中の式では、その段落) */
function blockParent(el: HTMLElement) {
  let p = el.parentElement;
  while (p && getComputedStyle(p).display === "inline") p = p.parentElement;
  return p;
}

export function ChemFit({ pieces, display }: { pieces: string[]; display: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el && blockParent(el);
    if (!el || !box) return;
    const fit = () => {
      el.style.fontSize = "";
      const style = getComputedStyle(box);
      const avail = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const widest = Math.max(...Array.from(el.querySelectorAll<HTMLElement>(".chem-piece"), (c) => c.scrollWidth));
      if (avail > 0 && widest > avail) el.style.fontSize = `${Math.max(0.5, (avail / widest) * 0.97)}em`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [pieces]);
  return (
    <span ref={ref} className={display ? "chem-eq my-1 block text-center" : "chem-eq"}>
      {pieces.map((html, i) => (
        <span key={i}>
          {i > 0 && " "}
          <span className="chem-piece" dangerouslySetInnerHTML={{ __html: html }} />
        </span>
      ))}
    </span>
  );
}
