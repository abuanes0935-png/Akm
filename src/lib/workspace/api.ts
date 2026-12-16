export class WorkspaceApiError extends Error {
  status: number;
  isUnauthorized: boolean;
  isForbidden: boolean;
  isChatAppNotFound: boolean;
  rawMessage: string;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
    this.isUnauthorized = status === 401;
    this.isForbidden = status === 403;
    this.rawMessage = message;
    this.isChatAppNotFound =
      status === 404 &&
      (message.toLowerCase().includes('google chat app not found') ||
        message.toLowerCase().includes('chat app'));
  }
}

async function workspaceFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errObj = parsed as { error?: { message?: string } | string; message?: string } | null;
    const message =
      (typeof errObj?.error === 'object' && errObj?.error?.message) ||
      (typeof errObj?.error === 'string' && errObj.error) ||
      errObj?.message ||
      `Request failed (${response.status})`;
    throw new WorkspaceApiError(response.status, message);
  }

  return (parsed ?? {}) as T;
}

// --- Google Calendar API ---

export interface CalendarListItem {
  id: string;
  summary: string;
  primary?: boolean;
  accessRole?: string;
  backgroundColor?: string;
}

export interface CalendarEventDateTime {
  dateTime?: string;
  date?: string;
  timeZone?: string;
}

export interface CalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  status?: string;
  start: CalendarEventDateTime;
  end: CalendarEventDateTime;
}

export interface CreateCalendarEventInput {
  calendarId: string;
  summary: string;
  description?: string;
  location?: string;
  startDateTime: string;
  endDateTime: string;
}

export async function listCalendars(token: string): Promise<CalendarListItem[]> {
  const data = await workspaceFetch<{ items?: CalendarListItem[] }>(
    'https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader',
    token
  );
  return data.items ?? [];
}

export async function listCalendarEvents(
  token: string,
  calendarId = 'primary',
  maxResults = 25
): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    maxResults: String(maxResults),
  });
  const encodedId = encodeURIComponent(calendarId);
  const data = await workspaceFetch<{ items?: CalendarEvent[] }>(
    `https://www.googleapis.com/calendar/v3/calendars/${encodedId}/events?${params.toString()}`,
    token
  );
  return (data.items ?? []).filter((ev) => ev.status !== 'cancelled');
}

export async function createCalendarEvent(
  token: string,
  input: CreateCalendarEventInput
): Promise<CalendarEvent> {
  const encodedId = encodeURIComponent(input.calendarId || 'primary');
  const timeZone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Addis_Ababa'
      : 'Africa/Addis_Ababa';

  return workspaceFetch<CalendarEvent>(
    `https://www.googleapis.com/calendar/v3/calendars/${encodedId}/events`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        summary: input.summary.trim(),
        description: input.description?.trim() || undefined,
        location: input.location?.trim() || undefined,
        start: {
          dateTime: new Date(input.startDateTime).toISOString(),
          timeZone,
        },
        end: {
          dateTime: new Date(input.endDateTime).toISOString(),
          timeZone,
        },
      }),
    }
  );
}

export async function deleteCalendarEvent(
  token: string,
  calendarId: string,
  eventId: string
): Promise<void> {
  const encodedCal = encodeURIComponent(calendarId || 'primary');
  const encodedEv = encodeURIComponent(eventId);
  await workspaceFetch<void>(
    `https://www.googleapis.com/calendar/v3/calendars/${encodedCal}/events/${encodedEv}`,
    token,
    { method: 'DELETE' }
  );
}

// --- Google Chat API ---

export interface ChatSpace {
  name: string; // e.g. "spaces/AAAA..."
  type?: string;
  spaceType?: 'SPACE' | 'GROUP_CHAT' | 'DIRECT_MESSAGE' | string;
  displayName?: string;
  spaceDetails?: {
    description?: string;
  };
}

export interface ChatMessageItem {
  name: string;
  text?: string;
  createTime?: string;
  sender?: {
    name?: string;
    displayName?: string;
    type?: string;
  };
}

function isValidSpaceResource(name: string): boolean {
  return /^spaces\/[a-zA-Z0-9_-]+$/.test(name);
}

export async function listChatSpaces(token: string): Promise<ChatSpace[]> {
  const data = await workspaceFetch<{ spaces?: ChatSpace[] }>(
    'https://chat.googleapis.com/v1/spaces?pageSize=50',
    token
  );
  return data.spaces ?? [];
}

export async function createChatSpace(
  token: string,
  displayName: string,
  description?: string
): Promise<ChatSpace> {
  return workspaceFetch<ChatSpace>('https://chat.googleapis.com/v1/spaces', token, {
    method: 'POST',
    body: JSON.stringify({
      spaceType: 'SPACE',
      displayName: displayName.trim().slice(0, 128),
      ...(description?.trim()
        ? { spaceDetails: { description: description.trim().slice(0, 150) } }
        : {}),
    }),
  });
}

export async function listChatMessages(
  token: string,
  spaceName: string,
  pageSize = 40
): Promise<ChatMessageItem[]> {
  if (!isValidSpaceResource(spaceName)) {
    throw new WorkspaceApiError(400, 'Invalid Google Chat space identifier.');
  }
  const data = await workspaceFetch<{ messages?: ChatMessageItem[] }>(
    `https://chat.googleapis.com/v1/${spaceName}/messages?pageSize=${pageSize}&orderBy=createTime%20desc`,
    token
  );
  return (data.messages ?? []).slice().reverse();
}

export async function sendChatMessage(
  token: string,
  spaceName: string,
  text: string
): Promise<ChatMessageItem> {
  if (!isValidSpaceResource(spaceName)) {
    throw new WorkspaceApiError(400, 'Invalid Google Chat space identifier.');
  }
  return workspaceFetch<ChatMessageItem>(
    `https://chat.googleapis.com/v1/${spaceName}/messages`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        text: text.trim(),
      }),
    }
  );
}
