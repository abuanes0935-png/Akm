import firebaseConfig from '../../../firebase-applet-config.json';

export const WORKSPACE_PROJECT_ID = firebaseConfig.projectId;

export const CHAT_CONFIG_CONSOLE_URL = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${WORKSPACE_PROJECT_ID}`;

export const CALENDAR_REQUEST_SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events',
] as const;

export const CHAT_REQUEST_SCOPES = [
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.spaces.create',
  'https://www.googleapis.com/auth/chat.messages',
  'https://www.googleapis.com/auth/chat.messages.create',
] as const;

export const SCOPES = [...CALENDAR_REQUEST_SCOPES, ...CHAT_REQUEST_SCOPES] as const;
