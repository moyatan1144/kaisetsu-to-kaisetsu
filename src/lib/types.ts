import type { SplitResult } from './ai/types';
import type { ExplainRequest } from './prompts';

export type Role = 'owner' | 'admin' | 'teacher' | 'student' | 'disabled';

export interface UserDoc {
  uid: string;
  email: string;
  displayName: string;
  role: Role;
  /** 所属している教室（管理者は空） */
  classroomId: string;
  /** 登録に使ったコード */
  joinCode?: string;
  createdAt: number;
  lastActiveAt: number;
  /** 使った回数（教室の一覧に出す）。count=解説の解説を作った回数、lastUsedAt=最後に使った時刻 */
  usage?: { sessions: number; explains: number; lastUsedAt: number };
}

export interface Classroom { id: string; name: string; createdAt: number }
export interface ClassroomCodes { admin: string; teacher: string; student: string; updatedAt: number }

export type Mode = 'semantic' | 'paragraph';

/** 解説1回分。ask は追い質問のときに AI へ送った文 */
export interface Entry { label: string; ask?: string; text: string; error?: string; at?: number }

/**
 * 1回分の「解説の解説」（写真1回分）。users/{uid}/sessions/{id} に保存する。写真は保存しない（文字だけ）。
 * request は最初に「解説の解説を作る」を押したときの内容（追い質問でもこれを使う）
 */
export interface Session {
  id: string;
  createdAt: number;
  updatedAt: number;
  photoCount: number;
  doc: SplitResult;
  mode: Mode;
  sel: number[];
  question: string;
  level: string;
  depth: string;
  request: ExplainRequest | null;
  thread: Entry[];
}
