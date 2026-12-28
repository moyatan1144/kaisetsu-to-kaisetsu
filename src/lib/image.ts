// 写真の下ごしらえ。AI に送る前に小さくする(送る量を減らす)。写真はどこにも保存しない。

/** 写真を長い辺 1800px の JPEG に縮める */
export function shrink(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1800 / Math.max(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = Math.round(im.width * k);
      c.height = Math.round(im.height * k);
      c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('写真を読み込めませんでした'))), 'image/jpeg', 0.85);
    };
    im.onerror = () => reject(new Error('写真を読み込めませんでした'));
    im.src = url;
  });
}

/** AI に渡す形(base64)にする */
export function toBase64(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(new Error('写真を読み込めませんでした'));
    r.readAsDataURL(b);
  });
}
