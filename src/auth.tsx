// ログイン状態。一ア当九(photo-quiz-app)の src/auth.tsx を、このアプリに要るところだけにしたもの。
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from './firebase';
import { ensureUser, getClassroom } from './lib/db';
import { roleOf } from './lib/roles';
import type { UserDoc } from './lib/types';
import { clearPendingJoin } from './lib/pendingJoin';

interface Ctx {
  fbUser: User | null;
  user: UserDoc | null;
  loading: boolean;
  /** ログインしたがまだ登録していない（コードの入力が必要） */
  needsJoin: boolean;
  /** ログイン後のユーザー情報の読み込みに失敗した（エラーの内容） */
  loadError: string;
  role: string | null;
  /** 管理者（全部の教室） */
  isOwner: boolean;
  /** 教室を操作できる（管理者・教室） */
  isAdmin: boolean;
  /** 講師（見るだけ） */
  readOnly: boolean;
  /** 所属している教室の名前 */
  classroomName: string;
  reload: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthCtx = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [user, setUser] = useState<UserDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsJoin, setNeedsJoin] = useState(false);
  const [classroomName, setClassroomName] = useState('');
  const [loadError, setLoadError] = useState('');

  async function load(u: User) {
    setLoadError('');
    const d = await ensureUser(u.uid);
    setUser(d);
    setNeedsJoin(!d);
    if (!d) return;
    clearPendingJoin(); // すでに登録済みの人が「はじめての人」から入ったとき
    if (d.classroomId) getClassroom(d.classroomId).then((c) => setClassroomName(c?.name ?? '')).catch(() => {});
    else setClassroomName('');
  }

  useEffect(
    () =>
      onAuthStateChanged(auth, async (u) => {
        setFbUser(u);
        if (u) {
          try {
            await load(u);
          } catch (e: any) {
            console.error(e);
            setLoadError(e?.code ?? e?.message ?? String(e));
          }
        } else {
          setUser(null);
          setNeedsJoin(false);
        }
        setLoading(false);
      }),
    [],
  );

  const role = roleOf(user);
  const value: Ctx = {
    fbUser, user, loading, needsJoin, loadError, role, classroomName,
    isOwner: role === 'owner',
    isAdmin: role === 'owner' || role === 'admin',
    readOnly: role === 'teacher',
    reload: async () => { if (auth.currentUser) await load(auth.currentUser); },
    logout: () => signOut(auth),
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
