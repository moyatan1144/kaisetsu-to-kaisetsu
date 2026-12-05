// 合言葉の確認。.env(公開版は Render の画面)に CLASS_CODE があるときだけ確かめる。
export const needCode = () => !!process.env.CLASS_CODE;
export const codeOk = (code: string | null | undefined) => !process.env.CLASS_CODE || code === process.env.CLASS_CODE;
