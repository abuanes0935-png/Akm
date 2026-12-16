import {
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase/client';
import { CALENDAR_REQUEST_SCOPES, CHAT_REQUEST_SCOPES } from './config';

export type WorkspaceService = 'calendar' | 'chat';

export interface WorkspaceAuthSnapshot {
  user: User | null;
  accessToken: string | null;
  hasCalendar: boolean;
  hasChat: boolean;
}

// Strictly in-memory token cache — never persisted to localStorage or sessionStorage.
let cachedAccessToken: string | null = null;
let grantedCalendar = false;
let grantedChat = false;
let cachedUid: string | null = null;
let isConnecting = false;
let listenerInitialized = false;

const listeners = new Set<(snapshot: WorkspaceAuthSnapshot) => void>();

function emit(): void {
  const snapshot = getWorkspaceAuthSnapshot();
  listeners.forEach((cb) => cb(snapshot));
}

function ensureAuthListener(): void {
  if (listenerInitialized || typeof window === 'undefined') return;
  listenerInitialized = true;
  onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      grantedCalendar = false;
      grantedChat = false;
      cachedUid = null;
      emit();
      return;
    }
    if (cachedUid && cachedUid !== user.uid && !isConnecting) {
      cachedAccessToken = null;
      grantedCalendar = false;
      grantedChat = false;
      cachedUid = user.uid;
      emit();
      return;
    }
    if (!cachedUid) {
      cachedUid = user.uid;
    }
    emit();
  });
}

export function getWorkspaceAuthSnapshot(): WorkspaceAuthSnapshot {
  return {
    user: auth.currentUser,
    accessToken: cachedAccessToken,
    hasCalendar: Boolean(cachedAccessToken && grantedCalendar),
    hasChat: Boolean(cachedAccessToken && grantedChat),
  };
}

export function subscribeWorkspaceAuth(
  callback: (snapshot: WorkspaceAuthSnapshot) => void
): () => void {
  ensureAuthListener();
  listeners.add(callback);
  callback(getWorkspaceAuthSnapshot());
  return () => {
    listeners.delete(callback);
  };
}

export function getWorkspaceToken(): string | null {
  return cachedAccessToken;
}

export function clearWorkspaceToken(): void {
  cachedAccessToken = null;
  grantedCalendar = false;
  grantedChat = false;
  emit();
}

export function invalidateWorkspaceService(service: WorkspaceService): void {
  if (service === 'calendar') grantedCalendar = false;
  if (service === 'chat') grantedChat = false;
  if (!grantedCalendar && !grantedChat) {
    cachedAccessToken = null;
  }
  emit();
}

export async function connectWorkspaceService(
  service: WorkspaceService
): Promise<{ user: User; accessToken: string }> {
  ensureAuthListener();
  const provider = new GoogleAuthProvider();

  // Preserve previously granted Workspace scopes in this session when requesting incrementally.
  const requestCalendar = service === 'calendar' || grantedCalendar;
  const requestChat = service === 'chat' || grantedChat;

  if (requestCalendar) {
    CALENDAR_REQUEST_SCOPES.forEach((scope) => provider.addScope(scope));
  }
  if (requestChat) {
    CHAT_REQUEST_SCOPES.forEach((scope) => provider.addScope(scope));
  }

  const customParams: Record<string, string> = {
    include_granted_scopes: 'true',
  };

  if (service === 'calendar' && auth.currentUser?.email) {
    customParams.login_hint = auth.currentUser.email;
  } else if (service === 'chat') {
    const currentEmail = auth.currentUser?.email?.toLowerCase() ?? '';
    if (currentEmail && !currentEmail.endsWith('@gmail.com') && !currentEmail.endsWith('@googlemail.com')) {
      customParams.login_hint = auth.currentUser?.email ?? '';
    } else {
      customParams.prompt = 'select_account';
    }
  }

  provider.setCustomParameters(customParams);

  isConnecting = true;
  try {
    const result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain a Google access token. Please try again.');
    }
    const previousUid = cachedUid;
    cachedUid = result.user.uid;
    cachedAccessToken = credential.accessToken;
    if (previousUid && previousUid !== result.user.uid) {
      grantedCalendar = service === 'calendar';
      grantedChat = service === 'chat';
    } else {
      if (requestCalendar) grantedCalendar = true;
      if (requestChat) grantedChat = true;
    }
    emit();
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isConnecting = false;
  }
}
