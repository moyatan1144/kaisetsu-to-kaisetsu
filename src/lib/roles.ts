import type { Entry } from '../firebase';
import type { UserDoc } from './types';

/** 実際の立場 */
export const roleOf = (u: Pick<UserDoc, 'role'> | null | undefined) => u?.role ?? null;

/** その入口で使える立場 */
export const ENTRY_ROLES: Record<Entry, string[]> = {
  student: ['student'],
  classroom: ['admin', 'teacher'],
  owner: ['owner'],
};

export const ROLE_LABEL: Record<string, string> = {
  owner: '管理者', admin: '教室', teacher: '講師（見るだけ）', student: '生徒', disabled: '停止中',
};

export const ENTRY_LABEL: Record<Entry, { title: string; path: string }> = {
  student: { title: '生徒用のページ', path: '/' },
  classroom: { title: '教室用のページ', path: '/classroom' },
  owner: { title: '管理者用のページ', path: '/owner' },
};

/** その立場の人が使う入口 */
export function entryOfRole(role: string | null): Entry | null {
  if (role === 'student') return 'student';
  if (role === 'admin' || role === 'teacher') return 'classroom';
  if (role === 'owner') return 'owner';
  return null;
}
