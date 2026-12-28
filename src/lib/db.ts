// Firestore の読み書き。教室・コード・登録まわりは一ア当九(photo-quiz-app)の src/lib/db.ts と同じ作り。
import {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc, query, where, writeBatch,
  onSnapshot, orderBy, limit, increment,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { Role, Classroom, ClassroomCodes, UserDoc, Session } from './types';

/** ログインした人のユーザー情報。まだなければ null（コードを入れて登録する） */
export async function ensureUser(uid: string): Promise<UserDoc | null> {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  updateDoc(ref, { lastActiveAt: Date.now() }).catch(() => {});
  return { ...(snap.data() as UserDoc), uid };
}

/** コードは大文字・空白なしで扱う */
export const normalizeClassCode = (s: string) => s.normalize('NFKC').replace(/\s/g, '').toUpperCase();

/** コードを見間違えにくい文字だけで作る（0/O・1/I は使わない） */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function randomCode(n = 6) {
  const a = new Uint32Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
}

/** コードから教室と立場を調べる（無ければ null） */
export async function lookupCode(code: string): Promise<{ classroomId: string; role: Role } | null> {
  const c = normalizeClassCode(code);
  if (!c) return null;
  const snap = await getDoc(doc(db, 'joinCodes', c));
  return snap.exists() ? (snap.data() as { classroomId: string; role: Role }) : null;
}

/**
 * コードを入れて登録する（生徒用・教室用・講師用）。
 * allowed：その入口で登録できる立場。コードが正しいかは最後にセキュリティルールでも確かめる
 */
export async function joinWithCode(
  uid: string, email: string, displayName: string, code: string, allowed: string[],
): Promise<UserDoc> {
  const c = normalizeClassCode(code);
  const found = await lookupCode(c);
  if (!found || !allowed.includes(found.role)) throw new Error('code');
  const u: UserDoc = {
    uid, email, displayName: displayName.trim() || email.split('@')[0], role: found.role,
    classroomId: found.classroomId, joinCode: c,
    createdAt: Date.now(), lastActiveAt: Date.now(),
  };
  // コードは正しいが保存できないとき（古い画面のまま・電波など）はコード違いと区別する
  const timeout = new Promise<never>((_, ng) => setTimeout(() => ng(Object.assign(new Error('timeout'), { code: 'timeout' })), 15000));
  try {
    await Promise.race([setDoc(doc(db, 'users', uid), u), timeout]);
  } catch (e: any) {
    throw Object.assign(new Error('save'), { code: e?.code ?? 'unknown', detail: e?.message });
  }
  return u;
}

// ---- 教室 ----
export async function getClassroom(cid: string): Promise<Classroom | null> {
  const snap = await getDoc(doc(db, 'classrooms', cid));
  return snap.exists() ? { ...(snap.data() as Classroom), id: snap.id } : null;
}
export async function listClassrooms(): Promise<Classroom[]> {
  const snap = await getDocs(query(collection(db, 'classrooms'), orderBy('createdAt')));
  return snap.docs.map((d) => ({ ...(d.data() as Classroom), id: d.id }));
}
export const renameClassroom = (cid: string, name: string) => updateDoc(doc(db, 'classrooms', cid), { name });

/** 管理者：教室を作る（教室用・講師用・生徒用のコードも作る） */
export async function createClassroom(name: string): Promise<string> {
  const ref = doc(collection(db, 'classrooms'));
  for (let tries = 0; tries < 3; tries++) {
    const codes: ClassroomCodes = { admin: randomCode(), teacher: randomCode(), student: randomCode(), updatedAt: Date.now() };
    const batch = writeBatch(db);
    batch.set(ref, { name: name.trim() || '教室', createdAt: Date.now() });
    batch.set(doc(db, 'classroomCodes', ref.id), codes);
    for (const role of ['admin', 'teacher', 'student'] as const)
      batch.set(doc(db, 'joinCodes', codes[role]), { classroomId: ref.id, role, createdAt: Date.now() });
    try {
      await batch.commit();
      return ref.id;
    } catch (e) {
      if (tries === 2) throw e; // まれにコードがほかと重なったら作り直す
    }
  }
  return ref.id;
}

export async function getClassroomCodes(cid: string): Promise<ClassroomCodes | null> {
  const snap = await getDoc(doc(db, 'classroomCodes', cid));
  return snap.exists() ? (snap.data() as ClassroomCodes) : null;
}

/** コードを作り直す（前のコードでは登録できなくなる。登録済みの人はそのまま） */
export async function regenerateCode(cid: string, role: 'admin' | 'teacher' | 'student'): Promise<string> {
  const cur = await getClassroomCodes(cid);
  const next = randomCode();
  const batch = writeBatch(db);
  batch.set(doc(db, 'joinCodes', next), { classroomId: cid, role, createdAt: Date.now() });
  batch.update(doc(db, 'classroomCodes', cid), { [role]: next, updatedAt: Date.now() });
  if (cur?.[role]) batch.delete(doc(db, 'joinCodes', cur[role]));
  await batch.commit();
  return next;
}

export const updateUser = (uid: string, data: Partial<UserDoc>) => updateDoc(doc(db, 'users', uid), data as any);

/** 教室の生徒（名前順） */
export function watchStudents(cid: string, cb: (u: UserDoc[]) => void) {
  return onSnapshot(query(collection(db, 'users'), where('classroomId', '==', cid)), (s) =>
    cb(s.docs.map((d) => ({ ...(d.data() as UserDoc), uid: d.id })).filter((u) => u.role === 'student')
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'ja'))));
}
/** 教室・講師のアカウント */
export function watchStaff(cid: string, cb: (u: UserDoc[]) => void) {
  return onSnapshot(query(collection(db, 'users'), where('classroomId', '==', cid)), (s) =>
    cb(s.docs.map((d) => ({ ...(d.data() as UserDoc), uid: d.id })).filter((u) => ['admin', 'teacher', 'disabled'].includes(u.role))));
}
/** 管理者：全員（教室ごとの人数を出す） */
export function watchAllUsers(cb: (u: UserDoc[]) => void) {
  return onSnapshot(collection(db, 'users'), (s) => cb(s.docs.map((d) => ({ ...(d.data() as UserDoc), uid: d.id }))));
}
export const setRole = (uid: string, role: 'teacher' | 'disabled') => updateDoc(doc(db, 'users', uid), { role });

// ---- 解説の解説の記録（users/{uid}/sessions）----
const sesCol = (uid: string) => collection(db, 'users', uid, 'sessions');

/** 写真をブロックに分けたら、新しい記録を作る */
export async function createSession(uid: string, s: Omit<Session, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const now = Date.now();
  const ref = await addDoc(sesCol(uid), { ...s, createdAt: now, updatedAt: now });
  updateDoc(doc(db, 'users', uid), { 'usage.sessions': increment(1), 'usage.lastUsedAt': now }).catch(() => {});
  return ref.id;
}
/** 選んだブロック・解説・追い質問を書き足す */
export async function saveSession(uid: string, id: string, patch: Partial<Omit<Session, 'id' | 'createdAt'>>, explained = false) {
  const now = Date.now();
  await updateDoc(doc(sesCol(uid), id), { ...patch, updatedAt: now } as any);
  if (explained) updateDoc(doc(db, 'users', uid), { 'usage.explains': increment(1), 'usage.lastUsedAt': now }).catch(() => {});
}
export async function getSession(uid: string, id: string): Promise<Session | null> {
  const snap = await getDoc(doc(sesCol(uid), id));
  return snap.exists() ? { ...(snap.data() as Session), id: snap.id } : null;
}
/** 新しい順 */
export async function listSessions(uid: string, n = 50): Promise<Session[]> {
  const snap = await getDocs(query(sesCol(uid), orderBy('updatedAt', 'desc'), limit(n)));
  return snap.docs.map((d) => ({ ...(d.data() as Session), id: d.id }));
}
export async function deleteSession(uid: string, id: string) {
  await deleteDoc(doc(sesCol(uid), id));
  updateDoc(doc(db, 'users', uid), { 'usage.sessions': increment(-1) }).catch(() => {});
}
