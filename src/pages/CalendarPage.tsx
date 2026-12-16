import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  Clock,
  ExternalLink,
  LogOut,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  CreditCard,
} from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import {
  clearWorkspaceToken,
  connectWorkspaceService,
  invalidateWorkspaceService,
  subscribeWorkspaceAuth,
  type WorkspaceAuthSnapshot,
} from '../lib/workspace/auth';
import {
  createCalendarEvent,
  deleteCalendarEvent,
  listCalendarEvents,
  listCalendars,
  WorkspaceApiError,
  type CalendarEvent,
  type CalendarListItem,
} from '../lib/workspace/api';
import { formatDateShort, formatETB, formatTimeShort } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';
import { GoogleSignInButton } from '../components/ui/GoogleSignInButton';
import { ConfirmActionModal } from '../components/ui/ConfirmActionModal';

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function getDefaultWindow(): { start: string; end: string } {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    start: toLocalDateTimeInputValue(start),
    end: toLocalDateTimeInputValue(end),
  };
}

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const CalendarPage: React.FC = () => {
  const { language, warranties, customers, products, activeBranchId } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';

  const [authSnap, setAuthSnap] = useState<WorkspaceAuthSnapshot | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [calendars, setCalendars] = useState<CalendarListItem[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState('primary');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(() => {
    const win = getDefaultWindow();
    return {
      summary: '',
      description: '',
      location: '',
      start: win.start,
      end: win.end,
    };
  });

  const [pendingCreate, setPendingCreate] = useState<typeof form | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CalendarEvent | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  useEffect(() => {
    return subscribeWorkspaceAuth((snapshot) => {
      setAuthSnap(snapshot);
    });
  }, []);

  const token = authSnap?.hasCalendar ? authSnap.accessToken : null;

  const loadCalendarData = useCallback(
    async (accessToken: string, calendarIdToLoad?: string) => {
      setIsLoading(true);
      setApiError(null);
      try {
        const list = await listCalendars(accessToken);
        setCalendars(list);
        const primary = list.find((c) => c.primary)?.id ?? list[0]?.id ?? 'primary';
        const targetId =
          calendarIdToLoad && (calendarIdToLoad === 'primary' || list.some((c) => c.id === calendarIdToLoad))
            ? calendarIdToLoad
            : primary;
        setSelectedCalendarId(targetId);
        const upcoming = await listCalendarEvents(accessToken, targetId);
        setEvents(upcoming);
      } catch (err) {
        if (err instanceof WorkspaceApiError && err.isUnauthorized) {
          invalidateWorkspaceService('calendar');
          setAuthNotice(
            isAm
              ? 'የGoogle Calendar ክፍለ ጊዜዎ አብቅቷል። እባክዎ እንደገና ያገናኙ።'
              : 'Your Google Calendar session expired. Please reconnect to continue.'
          );
          return;
        }
        if (err instanceof WorkspaceApiError && err.isForbidden) {
          setApiError(
            isAm
              ? 'የGoogle Calendar ፍቃድ አልተሰጠም ወይም ይህን ካሌንደር ለማየት አይፈቀድም። እንደገና ይገናኙ።'
              : 'Permission was denied for Google Calendar. Please reconnect and grant calendar access.'
          );
          return;
        }
        setApiError(
          err instanceof Error
            ? err.message
            : isAm
            ? 'የካሌንደር ቀጠሮዎችን መጫን አልተቻለም።'
            : 'Failed to load calendar events.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [isAm]
  );

  useEffect(() => {
    if (token) {
      void loadCalendarData(token, selectedCalendarId);
    } else {
      setCalendars([]);
      setEvents([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleCalendarSwitch = async (nextId: string) => {
    setSelectedCalendarId(nextId);
    if (!token) return;
    setIsLoading(true);
    setApiError(null);
    try {
      const upcoming = await listCalendarEvents(token, nextId);
      setEvents(upcoming);
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.isUnauthorized) {
        invalidateWorkspaceService('calendar');
        setAuthNotice(
          isAm
            ? 'የGoogle Calendar ክፍለ ጊዜዎ አብቅቷል። እባክዎ እንደገና ያገናኙ።'
            : 'Your Google Calendar session expired. Please reconnect.'
        );
        return;
      }
      setApiError(
        err instanceof Error
          ? err.message
          : isAm
          ? 'ቀጠሮዎችን ማምጣት አልተቻለም።'
          : 'Could not load events for this calendar.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleConnect = async () => {
    setIsConnecting(true);
    setAuthNotice(null);
    try {
      await connectWorkspaceService('calendar');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled')) {
        setAuthNotice(
          isAm
            ? 'መገናኛ መስኮቱ ተዘግቷል። እባክዎ ዳግም ይሞክሩ።'
            : 'Sign-in was cancelled. Please try again.'
        );
      } else {
        setAuthNotice(
          isAm
            ? 'ከGoogle Calendar ጋር መገናኘት አልተቻለም። እባክዎ ፖፕ-አፕ መፈቀዱን ያረጋግጡና ይሞክሩ።'
            : 'Could not connect to Google Calendar. Please allow pop-ups and try again.'
        );
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const openNewEventModal = (prefill?: { summary: string; description: string; location?: string }) => {
    const win = getDefaultWindow();
    setFormError(null);
    setForm({
      summary: prefill?.summary ?? '',
      description: prefill?.description ?? '',
      location: prefill?.location ?? '',
      start: win.start,
      end: win.end,
    });
    setCreateModalOpen(true);
  };

  const handleFormReview = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.summary.trim()) {
      setFormError(isAm ? 'የቀጠሮ ርዕስ ያስገቡ።' : 'Please enter an event title.');
      return;
    }
    const startMs = new Date(form.start).getTime();
    const endMs = new Date(form.end).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      setFormError(
        isAm
          ? 'የመጨረሻ ሰዓት ከመጀመሪያ ሰዓት በኋላ መሆን አለበት።'
          : 'End time must be after start time.'
      );
      return;
    }
    setPendingCreate({ ...form });
  };

  const handleConfirmCreate = async () => {
    if (!token || !pendingCreate) return;
    setIsMutating(true);
    setApiError(null);
    try {
      const created = await createCalendarEvent(token, {
        calendarId: selectedCalendarId,
        summary: pendingCreate.summary,
        description: pendingCreate.description,
        location: pendingCreate.location,
        startDateTime: pendingCreate.start,
        endDateTime: pendingCreate.end,
      });
      setEvents((prev) =>
        [...prev, created].sort((a, b) => {
          const aTime = new Date(a.start.dateTime ?? a.start.date ?? 0).getTime();
          const bTime = new Date(b.start.dateTime ?? b.start.date ?? 0).getTime();
          return aTime - bTime;
        })
      );
      setPendingCreate(null);
      setCreateModalOpen(false);
      setSuccessNotice(
        isAm
          ? `"${created.summary ?? pendingCreate.summary}" በGoogle Calendar ውስጥ ተመዝግቧል።`
          : `"${created.summary ?? pendingCreate.summary}" was added to Google Calendar.`
      );
      window.setTimeout(() => setSuccessNotice(null), 4000);
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.isUnauthorized) {
        setPendingCreate(null);
        setCreateModalOpen(false);
        invalidateWorkspaceService('calendar');
        setAuthNotice(
          isAm
            ? 'ክፍለ ጊዜዎ አብቅቷል። እባክዎ እንደገና ያገናኙ።'
            : 'Session expired. Please reconnect to Google Calendar.'
        );
        return;
      }
      setApiError(
        err instanceof Error
          ? err.message
          : isAm
          ? 'ቀጠሮውን መፍጠር አልተቻለም።'
          : 'Could not create calendar event.'
      );
      setPendingCreate(null);
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !pendingDelete) return;
    setIsMutating(true);
    setApiError(null);
    try {
      await deleteCalendarEvent(token, selectedCalendarId, pendingDelete.id);
      setEvents((prev) => prev.filter((ev) => ev.id !== pendingDelete.id));
      const deletedTitle = pendingDelete.summary ?? (isAm ? 'ቀጠሮ' : 'Event');
      setPendingDelete(null);
      setSuccessNotice(
        isAm
          ? `"${deletedTitle}" ከGoogle Calendar ተሰርዟል።`
          : `"${deletedTitle}" was deleted from Google Calendar.`
      );
      window.setTimeout(() => setSuccessNotice(null), 4000);
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.isUnauthorized) {
        setPendingDelete(null);
        invalidateWorkspaceService('calendar');
        setAuthNotice(
          isAm
            ? 'ክፍለ ጊዜዎ አብቅቷል። እባክዎ እንደገና ያገናኙ።'
            : 'Session expired. Please reconnect to Google Calendar.'
        );
        return;
      }
      setApiError(
        err instanceof Error
          ? err.message
          : isAm
          ? 'ቀጠሮውን መሰረዝ አልተቻለም።'
          : 'Could not delete calendar event.'
      );
      setPendingDelete(null);
    } finally {
      setIsMutating(false);
    }
  };

  // Real shop records for quick reminder pre-fill (zero mock items)
  const openWarranties = useMemo(
    () =>
      warranties
        .filter((w) => w.status !== 'resolved' && (activeBranchId === 'all' || w.branchId === activeBranchId))
        .slice(0, 3),
    [warranties, activeBranchId]
  );

  const topDebtors = useMemo(
    () =>
      customers
        .filter((c) => c.outstandingDebt > 0 && (activeBranchId === 'all' || c.branchId === activeBranchId))
        .sort((a, b) => b.outstandingDebt - a.outstandingDebt)
        .slice(0, 3),
    [customers, activeBranchId]
  );

  const selectedCalendarName =
    calendars.find((c) => c.id === selectedCalendarId)?.summary ??
    (isAm ? 'ዋና ካሌንደር' : 'Primary Calendar');

  const formatEventRange = (ev: CalendarEvent): string => {
    if (ev.start.date && !ev.start.dateTime) {
      return `${formatDateShort(ev.start.date, language)} · ${isAm ? 'ሙሉ ቀን' : 'All day'}`;
    }
    const startIso = ev.start.dateTime ?? '';
    const endIso = ev.end.dateTime ?? '';
    return `${formatDateShort(startIso, language)} · ${formatTimeShort(startIso)}${
      endIso ? ` – ${formatTimeShort(endIso)}` : ''
    }`;
  };

  if (authSnap === null) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        meta={isAm ? 'Google Workspace' : 'Google Workspace'}
        title={t.pages.calendar}
        subtitle={
          isAm
            ? 'የዋስትና መመለሻ፣ የደንበኛ ብድር ክትትል እና የአቅራቢ ቀጠሮዎችን ከGoogle Calendar ጋር ያስተዳድሩ።'
            : 'Manage warranty pickups, customer credit follow-ups, and supplier deliveries in Google Calendar.'
        }
        action={
          token ? (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <button
                type="button"
                onClick={() => void loadCalendarData(token, selectedCalendarId)}
                disabled={isLoading}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:flex-none"
              >
                <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                {isAm ? 'አድስ' : 'Refresh'}
              </button>
              <button
                type="button"
                onClick={() => openNewEventModal()}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 sm:flex-none"
              >
                <Plus className="h-4 w-4" />
                {isAm ? 'አዲስ ቀጠሮ' : 'New Event'}
              </button>
            </div>
          ) : undefined
        }
      />

      {!token ? (
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 text-center sm:p-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <CalendarIcon className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
            {isAm ? 'Google Calendarን ያገናኙ' : 'Connect Google Calendar'}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
            {isAm
              ? 'በፍቃድዎ መጪ የካሌንደር ቀጠሮዎችዎን ለማየት፣ የሱቅ ማስታወሻዎችን ለመመዝገብ እና ለማስተካከል በGoogle መለያዎ ይግቡ። ቀጠሮ ከመጨመርዎ ወይም ከመሰረዝዎ በፊት ሁልጊዜ ማረጋገጫ ይጠየቃሉ።'
              : 'Sign in with Google to view upcoming events, schedule shop reminders, and remove completed appointments with your permission. Every change requires your confirmation first.'}
          </p>

          {authNotice && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{authNotice}</span>
            </div>
          )}

          <div className="mt-6 flex justify-center">
            <GoogleSignInButton
              label={
                isConnecting
                  ? isAm
                    ? 'በመገናኘት ላይ...'
                    : 'Connecting...'
                  : isAm
                  ? 'ከGoogle Calendar ጋር ተገናኝ'
                  : 'Connect with Google'
              }
              onClick={() => void handleConnect()}
              loading={isConnecting}
              fullWidth
            />
          </div>

          <p className="mt-4 text-[11px] text-slate-500">
            {isAm
              ? 'የመዳረሻ ቁልፉ በጊዜያዊ ሚሞሪ ውስጥ ብቻ ይቀመጣል፤ ሲወጡ ወዲያውኑ ይጠፋል።'
              : 'Your connection stays in active memory only and clears automatically when you sign out.'}
          </p>
        </div>
      ) : (
        <>
          {successNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
              {successNotice}
            </div>
          )}

          {apiError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{apiError}</span>
            </div>
          )}

          {/* Calendar selector bar */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
              <label
                htmlFor="calendar-select"
                className="text-xs font-medium text-slate-600 whitespace-nowrap"
              >
                {isAm ? 'ንቁ ካሌንደር' : 'Active Calendar'}
              </label>
              <select
                id="calendar-select"
                value={selectedCalendarId}
                onChange={(e) => void handleCalendarSwitch(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-blue-600 focus:outline-none sm:max-w-xs sm:text-sm"
              >
                {calendars.length === 0 ? (
                  <option value="primary">{isAm ? 'ዋና ካሌንደር' : 'Primary Calendar'}</option>
                ) : (
                  calendars.map((cal) => (
                    <option key={cal.id} value={cal.id}>
                      {cal.summary} {cal.primary ? (isAm ? '(ዋና)' : '(Primary)') : ''}
                    </option>
                  ))
                )}
              </select>
            </div>
            <button
              type="button"
              onClick={() => clearWorkspaceToken()}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              {isAm ? 'ግንኙነት አቋርጥ' : 'Disconnect'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Upcoming events */}
            <div className="space-y-3 lg:col-span-8">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {isAm ? 'መጪ ቀጠሮዎች' : 'Upcoming Events'}
                </h2>
                <span className="text-xs text-slate-500">
                  {events.length} {t.common.totalCount}
                </span>
              </div>

              {isLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white"
                    />
                  ))}
                </div>
              ) : events.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
                  <CalendarIcon className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-3 text-sm font-medium text-slate-900">
                    {isAm ? 'ምንም መጪ ቀጠሮ የለም' : 'No upcoming events'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {isAm
                      ? 'ከላይ "አዲስ ቀጠሮ"ን በመጫን የሱቅ ማስታወሻ ይጨምሩ።'
                      : 'Click "New Event" above to schedule a reminder on this calendar.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="font-medium text-slate-900">
                          {ev.summary || (isAm ? '(ርዕስ የለውም)' : '(No title)')}
                        </p>
                        <p className="flex items-center gap-1.5 text-xs text-blue-700">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          <span>{formatEventRange(ev)}</span>
                        </p>
                        {ev.location && (
                          <p className="flex items-center gap-1.5 text-xs text-slate-500">
                            <MapPin className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{ev.location}</span>
                          </p>
                        )}
                        {ev.description && (
                          <p className="line-clamp-2 pt-0.5 text-xs text-slate-600">
                            {ev.description}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-100 pt-2.5 sm:border-t-0 sm:pt-0">
                        {isSafeHttpsUrl(ev.htmlLink) && (
                          <a
                            href={ev.htmlLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {isAm ? 'ክፈት' : 'Open'}
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setPendingDelete(ev)}
                          aria-label={`${t.common.delete} ${ev.summary ?? ''}`}
                          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick schedule from live shop records */}
            <div className="space-y-4 lg:col-span-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-blue-600" />
                  {isAm ? 'የዋስትና ክትትል ቀጠሮ' : 'Warranty Follow-Ups'}
                </h3>
                {openWarranties.length === 0 ? (
                  <p className="mt-2.5 text-xs text-slate-500">
                    {isAm ? 'ክፍት የዋስትና ጥያቄ የለም።' : 'No open warranty claims right now.'}
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {openWarranties.map((w) => {
                      const prodName = products.find((p) => p.id === w.productId)?.name ?? '';
                      const custName = customers.find((c) => c.id === w.customerId)?.name ?? '';
                      return (
                        <div key={w.id} className="flex items-center justify-between gap-2 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-slate-900">
                              {w.claimNumber} · {custName || prodName}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">{w.issueDescription}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              openNewEventModal({
                                summary: `${isAm ? 'የዋስትና ክትትል' : 'Warranty Follow-up'}: ${w.claimNumber}`,
                                description: `${custName ? `${custName} — ` : ''}${prodName}\n${w.issueDescription}${w.imei1 ? `\nIMEI: ${w.imei1}` : ''}`,
                              })
                            }
                            className="shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                          >
                            {isAm ? 'ቀጠሮ ያዝ' : 'Schedule'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
                  <CreditCard className="h-4 w-4 text-amber-600" />
                  {isAm ? 'የብድር ክፍያ ማስታወሻ' : 'Credit Payment Reminders'}
                </h3>
                {topDebtors.length === 0 ? (
                  <p className="mt-2.5 text-xs text-slate-500">
                    {isAm ? 'ያልተከፈለ የደንበኛ ዕዳ የለም።' : 'No unpaid customer balances.'}
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {topDebtors.map((c) => (
                      <div key={c.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-slate-900">{c.name}</p>
                          <p className="font-mono text-[11px] text-red-700">
                            {formatETB(c.outstandingDebt, language)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openNewEventModal({
                              summary: `${isAm ? 'የብድር ክፍያ ክትትል' : 'Credit Follow-up'}: ${c.name}`,
                              description: `${isAm ? 'ስልክ' : 'Phone'}: ${c.phone}\n${
                                isAm ? 'ቀሪ ዕዳ' : 'Outstanding balance'
                              }: ${formatETB(c.outstandingDebt, language)}`,
                            })
                          }
                          className="shrink-0 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                        >
                          {isAm ? 'ቀጠሮ ያዝ' : 'Schedule'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Create Event Form Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title={isAm ? 'አዲስ የካሌንደር ቀጠሮ' : 'New Calendar Event'}
        subtitle={selectedCalendarName}
      >
        <form onSubmit={handleFormReview} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'የቀጠሮ ርዕስ' : 'Event Title'}
            </label>
            <input
              required
              type="text"
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              placeholder={isAm ? 'ምሳሌ፦ የዋስትና ስልክ መመለስ' : 'e.g. Warranty phone pickup'}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-base focus:border-blue-600 focus:outline-none sm:text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'መጀመሪያ ቀን እና ሰዓት' : 'Start Date & Time'}
              </label>
              <input
                required
                type="datetime-local"
                value={form.start}
                onChange={(e) => setForm({ ...form, start: e.target.value })}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-base focus:border-blue-600 focus:outline-none sm:text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'መጨረሻ ቀን እና ሰዓት' : 'End Date & Time'}
              </label>
              <input
                required
                type="datetime-local"
                value={form.end}
                onChange={(e) => setForm({ ...form, end: e.target.value })}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-base focus:border-blue-600 focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'ቦታ (አማራጭ)' : 'Location (Optional)'}
            </label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder={isAm ? 'ዋና ሱቅ / ቅርንጫፍ' : 'Main shop / branch'}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-base focus:border-blue-600 focus:outline-none sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'ዝርዝር ማስታወሻ (አማራጭ)' : 'Notes (Optional)'}
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base focus:border-blue-600 focus:outline-none sm:text-sm"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700"
            >
              {isAm ? 'ገምግምና አረጋግጥ' : 'Review & Confirm'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Mandatory Confirmation Before Creating Event */}
      <ConfirmActionModal
        open={Boolean(pendingCreate)}
        title={isAm ? 'ቀጠሮ መጨመርን ያረጋግጡ' : 'Confirm New Calendar Event'}
        description={
          isAm
            ? 'ይህን ቀጠሮ ወደ Google Calendar መለያዎ ለመጨመር እርግጠኛ ነዎት?'
            : 'Add this event to your Google Calendar?'
        }
        details={
          pendingCreate
            ? [
                { label: isAm ? 'ካሌንደር' : 'Calendar', value: selectedCalendarName },
                { label: isAm ? 'ርዕስ' : 'Title', value: pendingCreate.summary.trim() },
                {
                  label: isAm ? 'መጀመሪያ' : 'Start',
                  value: `${formatDateShort(pendingCreate.start, language)} · ${formatTimeShort(
                    pendingCreate.start
                  )}`,
                },
                {
                  label: isAm ? 'መጨረሻ' : 'End',
                  value: `${formatDateShort(pendingCreate.end, language)} · ${formatTimeShort(
                    pendingCreate.end
                  )}`,
                },
              ]
            : undefined
        }
        confirmLabel={
          isMutating
            ? isAm
              ? 'በማስቀመጥ ላይ...'
              : 'Saving...'
            : isAm
            ? 'አዎ፣ ቀጠሮ ጨምር'
            : 'Yes, Add Event'
        }
        cancelLabel={t.common.cancel}
        loading={isMutating}
        onCancel={() => setPendingCreate(null)}
        onConfirm={() => void handleConfirmCreate()}
      />

      {/* Mandatory Confirmation Before Deleting Event */}
      <ConfirmActionModal
        open={Boolean(pendingDelete)}
        variant="danger"
        title={isAm ? 'ቀጠሮ መሰረዝን ያረጋግጡ' : 'Confirm Delete Event'}
        description={
          isAm
            ? 'ይህን ቀጠሮ ከGoogle Calendar እስከመጨረሻው መሰረዝ ይፈልጋሉ?'
            : 'Permanently delete this event from your Google Calendar?'
        }
        details={
          pendingDelete
            ? [
                { label: isAm ? 'ካሌንደር' : 'Calendar', value: selectedCalendarName },
                {
                  label: isAm ? 'ርዕስ' : 'Title',
                  value: pendingDelete.summary || (isAm ? '(ርዕስ የለውም)' : '(No title)'),
                },
                { label: isAm ? 'ጊዜ' : 'Time', value: formatEventRange(pendingDelete) },
              ]
            : undefined
        }
        confirmLabel={
          isMutating
            ? isAm
              ? 'በመሰረዝ ላይ...'
              : 'Deleting...'
            : isAm
            ? 'አዎ፣ ቀጠሮ ሰርዝ'
            : 'Yes, Delete Event'
        }
        cancelLabel={t.common.cancel}
        loading={isMutating}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
