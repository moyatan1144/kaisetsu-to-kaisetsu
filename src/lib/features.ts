// 画面の出し分け。いったん隠した機能を、ここを true にするだけで戻せるようにしておく。

export const FEATURES = {
  /** 写真を「問題」と「解説」の2つの欄に分けて入れる。false なら写真の欄は1つだけ(2026-12-05 に隠した) */
  problemPhotos: false,
};

/** 一度に送れる写真の枚数(問題・解説あわせて) */
export const MAX_PHOTOS = 5;
