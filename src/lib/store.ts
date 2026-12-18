/** Local demo only. Contacts, posts and actions stay in this browser. */
import { useSyncExternalStore } from 'react';
import {
  submissionKey,
  hasValidResultYear,
  RESULTS,
  type Achievement,
} from './hcore';
import { peopleByHandle, seedPosts, type Post } from '../data/people';
import { byId } from '../data';

export type Lang = 'vi' | 'en';
export type FriendState = 'pending' | 'friends' | 'incoming';
export interface MyAchievement extends Achievement {
  id: string;
  proofName?: string;
}
export interface MyProfile {
  name: string;
  headline: string;
  school: string;
  location: string;
  skills: string[];
  lookingFor: string;
  email: string;
  linkedin: string;
  github: string;
  openToRecruiters: boolean;
  achievements: MyAchievement[];
}

export interface State {
  lang: Lang;
  me: MyProfile;
  following: string[];
  friends: Record<string, FriendState>;
  posts: Post[];
  liked: string[];
  completedLessons: string[];
  quizAnswers: Partial<Record<string, number[]>>;
}

const KEY = 'hustly-react-demo-v1';
const initial: State = {
  lang: 'vi',
  me: {
    name: 'Bạn (tài khoản demo)',
    headline: 'Sinh viên · đang tìm cuộc thi',
    school: '',
    location: 'Hà Nội',
    skills: [],
    lookingFor: '',
    email: '',
    linkedin: '',
    github: '',
    openToRecruiters: false,
    achievements: [],
  },
  following: ['my.design'],
  friends: { 'an.newbie': 'incoming' },
  posts: seedPosts,
  liked: [],
  completedLessons: [],
  quizAnswers: {},
};

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : [];
const knownUser = (handle: string) => peopleByHandle.has(handle);
// randomUUID is unavailable in some local previews outside a secure context.
const localId = () =>
  crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-');

function hydrate(raw: string): State {
  const saved = JSON.parse(raw);
  if (!saved || typeof saved !== 'object' || Array.isArray(saved))
    throw new Error('Invalid saved profile');
  const profile = saved.me ?? {};
  const me = { ...initial.me };
  for (const field of [
    'name',
    'headline',
    'school',
    'location',
    'lookingFor',
    'email',
    'linkedin',
    'github',
  ] as const) {
    if (typeof profile[field] === 'string') me[field] = profile[field].trim();
  }
  me.name ||= initial.me.name;
  me.skills = strings(profile.skills);
  me.openToRecruiters = profile.openToRecruiters === true;
  if (Array.isArray(profile.achievements)) {
    // Reserve saved IDs before assigning any missing or repeated row IDs.
    const reserved = new Set(
      profile.achievements.map((a: MyAchievement) => a?.id),
    );
    const used = new Set<string>();
    let next = 0;
    function rowId(id: string) {
      if (typeof id !== 'string' || !id.trim() || used.has(id)) {
        do {
          id = 'legacy-' + next++;
        } while (reserved.has(id));
      }
      used.add(id);
      return id;
    }
    me.achievements = profile.achievements
      .filter(
        (a: MyAchievement) =>
          a &&
          (a.title == null || typeof a.title === 'string') &&
          (a.competitionId == null || typeof a.competitionId === 'string') &&
          ['A', 'B', 'C'].includes(a.tier) &&
          RESULTS.includes(a.result),
      )
      .map((a: MyAchievement) => ({
        ...a,
        title: a.title ?? '',
        competitionId: a.competitionId?.trim() || null,
        id: rowId(a.id),
        verified: a.verified === true,
        proofName: typeof a.proofName === 'string' ? a.proofName : undefined,
      }));
  }
  const posts = Array.isArray(saved.posts)
    ? saved.posts.filter(
        (p: Post) =>
          p &&
          typeof p.id === 'string' &&
          (p.author === 'me' || knownUser(p.author)) &&
          typeof p.text === 'string' &&
          typeof p.createdAt === 'string' &&
          Number.isFinite(Date.parse(p.createdAt)) &&
          Number.isInteger(p.likes) &&
          p.likes >= 0,
      )
    : initial.posts;
  const friends: State['friends'] = {};
  for (const [handle, value] of Object.entries(
    saved.friends ?? initial.friends,
  )) {
    if (
      knownUser(handle) &&
      (value === 'friends' || value === 'pending' || value === 'incoming')
    )
      friends[handle] = value;
  }
  const quizAnswers: State['quizAnswers'] = Object.fromEntries(
    Object.entries(saved.quizAnswers ?? {}).filter(
      (entry): entry is [string, number[]] =>
        Array.isArray(entry[1]) && entry[1].every(Number.isInteger),
    ),
  );
  return {
    lang: saved.lang === 'en' ? 'en' : 'vi',
    me,
    posts,
    friends,
    following: strings(saved.following ?? initial.following).filter(knownUser),
    liked: strings(saved.liked).filter((id) =>
      posts.some((p: Post) => p.id === id),
    ),
    completedLessons: strings(saved.completedLessons),
    quizAnswers,
  };
}

let memoryOnly = false;
let lastSaved: string | null = null;
function load(current: State): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === lastSaved) return current;
    const next = raw ? hydrate(raw) : initial;
    lastSaved = raw;
    return next;
  } catch {
    // Do not overwrite a damaged or inaccessible record with the defaults.
    memoryOnly = true;
    return current;
  }
}

let state = typeof window === 'undefined' ? initial : load(initial);
const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((l) => l());
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (!memoryOnly && (e.key === KEY || e.key === null)) {
      state = load(state);
      notify();
    }
  });
}
export function getState() {
  return state;
}

function setState(update: (s: State) => State) {
  // A background tab can be stale before its storage event is delivered.
  const latest = memoryOnly ? state : load(state);
  state = update(latest);
  if (!memoryOnly && state !== latest) {
    try {
      const serialized = JSON.stringify(state);
      localStorage.setItem(KEY, serialized);
      lastSaved = serialized;
    } catch {
      memoryOnly = true;
    }
  }
  notify();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(initial),
  );
}
export function useMemoryOnly() {
  return useSyncExternalStore(
    subscribe,
    () => memoryOnly,
    () => false,
  );
}

function editResults(change: (list: MyAchievement[]) => MyAchievement[]) {
  setState((s) => {
    const previous = s.me.achievements;
    const achievements = change(previous);
    if (
      achievements.length === previous.length &&
      achievements.every((a, i) => a === previous[i])
    )
      return s;
    return { ...s, me: { ...s.me, achievements } };
  });
}

export const actions = {
  setLang: (lang: Lang) => setState((s) => ({ ...s, lang })),
  saveQuizAnswers: (id: string, answers: number[]) =>
    setState((s) => ({
      ...s,
      quizAnswers: { ...s.quizAnswers, [id]: answers },
    })),
  setLessonComplete: (id: string, complete: boolean) =>
    setState((s) => ({
      ...s,
      completedLessons: complete
        ? [...new Set([...s.completedLessons, id])]
        : s.completedLessons.filter((lesson) => lesson !== id),
    })),
  toggleFollow: (handle: string) =>
    setState((s) => ({
      ...s,
      following: s.following.includes(handle)
        ? s.following.filter((h) => h !== handle)
        : [...s.following, handle],
    })),
  addFriend: (handle: string) =>
    setState((s) =>
      s.friends[handle]
        ? s
        : { ...s, friends: { ...s.friends, [handle]: 'pending' } },
    ),
  acceptFriend: (handle: string) =>
    setState((s) =>
      s.friends[handle] !== 'incoming'
        ? s
        : { ...s, friends: { ...s.friends, [handle]: 'friends' } },
    ),
  removeFriend: (handle: string) =>
    setState((s) => {
      const friends = { ...s.friends };
      delete friends[handle];
      return { ...s, friends };
    }),
  addPost: (text: string, competitionId?: string) =>
    setState((s) =>
      !text.trim()
        ? s
        : {
            ...s,
            posts: [
              {
                id: localId(),
                author: 'me',
                text: text.trim().slice(0, 1000),
                createdAt: new Date().toISOString(),
                likes: 0,
                competitionId,
              },
              ...s.posts,
            ],
          },
    ),
  deletePost: (id: string) =>
    setState((s) =>
      !s.posts.some((p) => p.id === id && p.author === 'me')
        ? s
        : {
            ...s,
            posts: s.posts.filter((p) => p.id !== id),
            liked: s.liked.filter((x) => x !== id),
          },
    ),
  toggleLike: (id: string) =>
    setState((s) => {
      if (!s.posts.some((p) => p.id === id)) return s;
      const liked = s.liked.includes(id);
      return {
        ...s,
        liked: liked ? s.liked.filter((x) => x !== id) : [...s.liked, id],
        posts: s.posts.map((p) =>
          p.id === id
            ? { ...p, likes: Math.max(0, p.likes + (liked ? -1 : 1)) }
            : p,
        ),
      };
    }),
  updateMe: (patch: Partial<Omit<MyProfile, 'achievements'>>) =>
    setState((s) => ({ ...s, me: { ...s.me, ...patch } })),
  addResult: (
    result: Omit<MyAchievement, 'id' | 'verified'> & { year: number },
  ) => {
    const row = { ...result, id: localId(), verified: false };
    editResults((list) => {
      if (!row.title.trim() || !hasValidResultYear(row)) return list;
      const key = submissionKey(row, list);
      return list.some((a) => submissionKey(a, list) === key)
        ? list
        : [...list, row];
    });
    return state.me.achievements.includes(row);
  },
  attachProof: (id: string, proofName: string) =>
    editResults((list) =>
      list.map((a) => (a.id === id && !a.verified ? { ...a, proofName } : a)),
    ),
  approveDemo: (id: string) =>
    editResults((list) =>
      list.map((a) =>
        a.id === id &&
        a.proofName &&
        hasValidResultYear(a) &&
        (!a.competitionId || byId.has(a.competitionId))
          ? { ...a, verified: true }
          : a,
      ),
    ),
  removeResult: (id: string) =>
    editResults((list) => list.filter((a) => a.id !== id)),
};
