// 画面から届いたフォームの写真を、AI に渡す形にする
import type { Image } from "./ai";
import { MAX_PHOTOS } from "./features";
const MAX_BYTES = 6 * 1024 * 1024; // 1枚あたり(画面側で 1800px の JPEG に縮めてから送る)

export async function photosFrom(form: FormData): Promise<Image[]> {
  const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > MAX_PHOTOS) throw new Error(`写真は${MAX_PHOTOS}枚までにしてください。`);
  return Promise.all(
    files.map(async (f) => {
      if (!f.type.startsWith("image/")) throw new Error("写真以外のファイルは送れません。");
      if (f.size > MAX_BYTES) throw new Error("写真が大きすぎます。");
      return { type: f.type, data: Buffer.from(await f.arrayBuffer()) };
    }),
  );
}
