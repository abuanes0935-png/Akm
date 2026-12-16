import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ExternalLink,
  Hash,
  Info,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import { CHAT_CONFIG_CONSOLE_URL } from '../lib/workspace/config';
import {
  clearWorkspaceToken,
  connectWorkspaceService,
  invalidateWorkspaceService,
  subscribeWorkspaceAuth,
  type WorkspaceAuthSnapshot,
} from '../lib/workspace/auth';
import {
  createChatSpace,
  listChatMessages,
  listChatSpaces,
  sendChatMessage,
  WorkspaceApiError,
  type ChatMessageItem,
  type ChatSpace,
} from '../lib/workspace/api';
import { formatDateShort, formatETB, formatTimeShort, isSameDay } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';
import { GoogleSignInButton } from '../components/ui/GoogleSignInButton';
import { ConfirmActionModal } from '../components/ui/ConfirmActionModal';

export const ChatPage: React.FC = () => {
  const { language, activeUser, settings, sales, products, getProductStock, activeBranchId } =
    useShopStore();
  const t = translations[language];
  const isAm = language === 'am';

  const [authSnap, setAuthSnap] = useState<WorkspaceAuthSnapshot | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [spaces, setSpaces] = useState<ChatSpace[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<ChatSpace | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [isLoadingSpaces, setIsLoadingSpaces] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);

  const [chatAppNotFoundMsg, setChatAppNotFoundMsg] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const [draftMessage, setDraftMessage] = useState('');
  const [pendingSendText, setPendingSendText] = useState<string | null>(null);

  const [createSpaceOpen, setCreateSpaceOpen] = useState(false);
  const [spaceNameInput, setSpaceNameInput] = useState('');
  const [spaceDescInput, setSpaceDescInput] = useState('');
  const [pendingCreateSpace, setPendingCreateSpace] = useState<{
    displayName: string;
    description: string;
  } | null>(null);

  const [isMutating, setIsMutating] = useState(false);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeWorkspaceAuth((snapshot) => {
      setAuthSnap(snapshot);
    });
  }, []);

  const token = authSnap?.hasChat ? authSnap.accessToken : null;
  const activeEmail = (authSnap?.user?.email || activeUser.email || '').toLowerCase();
  const isConsumerGmail =
    activeEmail.endsWith('@gmail.com') || activeEmail.endsWith('@googlemail.com');

  const scrollThreadToBottom = () => {
    window.setTimeout(() => {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const handleApiFailure = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof WorkspaceApiError) {
        if (err.isUnauthorized) {
          invalidateWorkspaceService('chat');
          setAuthNotice(
            isAm
              ? 'የGoogle Chat ክፍለ ጊዜዎ አብቅቷል። እባክዎ በBusiness/Enterprise Google Workspace መለያ እንደገና ያገናኙ።'
              : 'Your Google Chat session expired. Please reconnect with a Google Workspace account.'
          );
          return;
        }
        if (err.isChatAppNotFound) {
          setChatAppNotFoundMsg(err.rawMessage);
          return;
        }
        if (err.isForbidden) {
          setApiError(
            isAm
              ? 'Google Chat መዳረሻ ተከልክሏል። የGoogle Workspace (Business/Enterprise) መለያ እየተጠቀሙ መሆንዎን እና ፍቃድ መስጠትዎን ያረጋግጡ።'
              : 'Google Chat access was denied. Make sure you are signed in with a Business or Enterprise Google Workspace account and granted Chat permissions.'
          );
          return;
        }
        setApiError(err.rawMessage || fallback);
        return;
      }
      setApiError(err instanceof Error ? err.message : fallback);
    },
    [isAm]
  );

  const loadSpaces = useCallback(
    async (accessToken: string) => {
      setIsLoadingSpaces(true);
      setApiError(null);
      setChatAppNotFoundMsg(null);
      try {
        const list = await listChatSpaces(accessToken);
        setSpaces(list);
      } catch (err) {
        handleApiFailure(
          err,
          isAm ? 'የGoogle Chat ክፍሎችን መጫን አልተቻለም።' : 'Failed to load Google Chat spaces.'
        );
      } finally {
        setIsLoadingSpaces(false);
      }
    },
    [handleApiFailure, isAm]
  );

  const loadMessages = useCallback(
    async (accessToken: string, space: ChatSpace) => {
      setIsLoadingMessages(true);
      setApiError(null);
      try {
        const items = await listChatMessages(accessToken, space.name);
        setMessages(items);
        scrollThreadToBottom();
      } catch (err) {
        handleApiFailure(
          err,
          isAm ? 'መልዕክቶችን መጫን አልተቻለም።' : 'Failed to load messages in this space.'
        );
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [handleApiFailure, isAm]
  );

  useEffect(() => {
    if (token) {
      void loadSpaces(token);
    } else {
      setSpaces([]);
      setSelectedSpace(null);
      setMessages([]);
      setChatAppNotFoundMsg(null);
    }
  }, [token, loadSpaces]);

  const handleSelectSpace = (space: ChatSpace) => {
    setSelectedSpace(space);
    setMessages([]);
    if (token) {
      void loadMessages(token, space);
    }
  };

  const handleConnect = async () => {
    setIsConnecting(true);
    setAuthNotice(null);
    setChatAppNotFoundMsg(null);
    try {
      await connectWorkspaceService('chat');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled')) {
        setAuthNotice(
          isAm ? 'መገናኛ መስኮቱ ተዘግቷል። እባክዎ ዳግም ይሞክሩ።' : 'Sign-in was cancelled. Please try again.'
        );
      } else {
        setAuthNotice(
          isAm
            ? 'ከGoogle Chat ጋር መገናኘት አልተቻለም። የBusiness/Enterprise Google Workspace መለያ ይጠቀሙና ፖፕ-አፕ መፈቀዱን ያረጋግጡ።'
            : 'Could not connect to Google Chat. Please use a Business/Enterprise Google Workspace account and allow pop-ups.'
        );
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const todaySummaryText = useMemo(() => {
    const today = new Date();
    const scopedSales = sales.filter(
      (s) => (activeBranchId === 'all' || s.branchId === activeBranchId) && isSameDay(s.date, today)
    );
    const totalRev = scopedSales.reduce((sum, s) => sum + s.total, 0);
    const lowStockCount = products.filter(
      (p) =>
        (activeBranchId === 'all' || p.branchId === activeBranchId) &&
        getProductStock(p.id) <= p.lowStockThreshold
    ).length;
    const shop = settings.shopName || 'ab mobil.com';
    return isAm
      ? `${shop} — የዛሬ ማጠቃለያ:\n• ሽያጭ ብዛት: ${scopedSales.length}\n• ጠቅላላ ገቢ: ${formatETB(totalRev, 'am')}\n• ዝቅተኛ ክምችት ያላቸው ምርቶች: ${lowStockCount}`
      : `${shop} — Today's Summary:\n• Sales count: ${scopedSales.length}\n• Revenue: ${formatETB(totalRev, 'en')}\n• Low-stock products: ${lowStockCount}`;
  }, [sales, products, activeBranchId, getProductStock, settings.shopName, isAm]);

  const handleReviewSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftMessage.trim();
    if (!trimmed || !selectedSpace) return;
    setPendingSendText(trimmed);
  };

  const handleConfirmSend = async () => {
    if (!token || !selectedSpace || !pendingSendText) return;
    setIsMutating(true);
    setApiError(null);
    try {
      const sent = await sendChatMessage(token, selectedSpace.name, pendingSendText);
      setMessages((prev) => [...prev, sent]);
      setDraftMessage('');
      setPendingSendText(null);
      scrollThreadToBottom();
    } catch (err) {
      setPendingSendText(null);
      handleApiFailure(err, isAm ? 'መልዕክቱን መላክ አልተቻለም።' : 'Could not send message.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleReviewCreateSpace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!spaceNameInput.trim()) return;
    setPendingCreateSpace({
      displayName: spaceNameInput.trim(),
      description: spaceDescInput.trim(),
    });
  };

  const handleConfirmCreateSpace = async () => {
    if (!token || !pendingCreateSpace) return;
    setIsMutating(true);
    setApiError(null);
    try {
      const created = await createChatSpace(
        token,
        pendingCreateSpace.displayName,
        pendingCreateSpace.description
      );
      setSpaces((prev) => [created, ...prev]);
      setSelectedSpace(created);
      setMessages([]);
      setSpaceNameInput('');
      setSpaceDescInput('');
      setPendingCreateSpace(null);
      setCreateSpaceOpen(false);
      setSuccessNotice(
        isAm
          ? `"${created.displayName ?? pendingCreateSpace.displayName}" የውይይት ክፍል ተፈጥሯል።`
          : `Space "${created.displayName ?? pendingCreateSpace.displayName}" was created.`
      );
      window.setTimeout(() => setSuccessNotice(null), 4000);
    } catch (err) {
      setPendingCreateSpace(null);
      handleApiFailure(err, isAm ? 'የውይይት ክፍሉን መፍጠር አልተቻለም።' : 'Could not create space.');
    } finally {
      setIsMutating(false);
    }
  };

  const getSpaceTitle = (space: ChatSpace): string => {
    if (space.displayName?.trim()) return space.displayName.trim();
    if (space.spaceType === 'DIRECT_MESSAGE' || space.type === 'DM') {
      return isAm ? 'ቀጥታ መልዕክት' : 'Direct Message';
    }
    return space.name.replace('spaces/', '');
  };

  const prerequisitesCard = (
    <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950">
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div className="space-y-2">
          <p className="font-semibold text-amber-950">
            {isAm
              ? 'Google Chatን ከመጠቀምዎ በፊት የሚያስፈልጉ 2 ቅድመ-ሁኔታዎች'
              : 'Two prerequisites required for Google Chat'}
          </p>
          <ol className="list-decimal space-y-1.5 pl-4 leading-relaxed text-amber-900">
            <li>
              {isAm
                ? 'Google Chat API የBusiness ወይም Enterprise Google Workspace መለያ ይፈልጋል። መደበኛ የግል @gmail.com መለያዎች አይደገፉም።'
                : 'A Business or Enterprise Google Workspace account is required. Consumer @gmail.com accounts are not supported.'}
              {isConsumerGmail && (
                <span className="mt-0.5 block font-medium text-amber-950">
                  {isAm
                    ? `አሁን የገቡበት መለያ (${activeEmail}) የግል Gmail ነው፤ Chatን ለመጠቀም በWorkspace መለያ መግባት ያስፈልጋል።`
                    : `Your current email (${activeEmail}) is a consumer Gmail account. Sign in with a Google Workspace account to use Chat.`}
                </span>
              )}
            </li>
            <li>
              {isAm
                ? 'አንድ ጊዜ ብቻ በGoogle Cloud Console ውስጥ የGoogle Chat መተግበሪያ መረጃ (App name፣ Avatar URL እና Description) ማስቀመጥ ያስፈልጋል።'
                : 'Complete the one-time Google Chat app setup (App name, Avatar URL, and Description) in Google Cloud Console.'}{' '}
              <a
                href={CHAT_CONFIG_CONSOLE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-blue-800 underline hover:text-blue-950"
              >
                {isAm ? 'Google Chat ማዋቀሪያ ክፈት' : 'Open Chat API Configuration'}
                <ExternalLink className="h-3 w-3" />
              </a>
            </li>
          </ol>
        </div>
      </div>
    </div>
  );

  if (authSnap === null) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Google Workspace"
        title={t.pages.chat}
        subtitle={
          isAm
            ? 'ከሰራተኞች እና ከቅርንጫፍ ቡድኖች ጋር በGoogle Chat ይወያዩ እና የዕለቱን ሽያጭ ማጠቃለያ ያጋሩ።'
            : 'Coordinate with staff and branch teams in Google Chat and share daily shop summaries.'
        }
        action={
          token ? (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <button
                type="button"
                onClick={() => void loadSpaces(token)}
                disabled={isLoadingSpaces}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:flex-none"
              >
                <RefreshCw className={`h-4 w-4 ${isLoadingSpaces ? 'animate-spin' : ''}`} />
                {isAm ? 'አድስ' : 'Refresh'}
              </button>
              <button
                type="button"
                onClick={() => setCreateSpaceOpen(true)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 sm:flex-none"
              >
                <Plus className="h-4 w-4" />
                {isAm ? 'አዲስ ክፍል' : 'New Space'}
              </button>
            </div>
          ) : undefined
        }
      />

      {prerequisitesCard}

      {chatAppNotFoundMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <div className="space-y-2">
              <p className="font-semibold">
                {isAm ? 'የGoogle Chat መተግበሪያ ገና አልተዋቀረም (404)' : 'Google Chat app not configured yet (404)'}
              </p>
              <p className="rounded border border-red-200 bg-white px-2.5 py-2 font-mono text-[11px] text-slate-800">
                {chatAppNotFoundMsg}
              </p>
              <a
                href={CHAT_CONFIG_CONSOLE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-red-700 px-3 text-xs font-medium text-white hover:bg-red-800"
              >
                {isAm ? 'Google Cloud Console ላይ አዋቅር' : 'Configure Chat App in Console'}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {!token ? (
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 text-center sm:p-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <MessageSquare className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
            {isAm ? 'Google Chatን ያገናኙ' : 'Connect Google Chat'}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
            {isAm
              ? 'የውይይት ክፍሎችን ለማየት፣ አዲስ ክፍል ለመፍጠር እና መልዕክት ለመላክ በBusiness ወይም Enterprise Google Workspace መለያዎ ይግቡ። ማንኛውንም መልዕክት ከመላክዎ በፊት ማረጋገጫ ይጠየቃሉ።'
              : 'Sign in with a Business or Enterprise Google Workspace account to browse spaces, create a team room, and send messages with your permission. Every send action asks for confirmation first.'}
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
                  ? 'ከGoogle Chat ጋር ተገናኝ'
                  : 'Connect with Google'
              }
              onClick={() => void handleConnect()}
              loading={isConnecting}
              fullWidth
            />
          </div>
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

          <div className="grid min-h-[480px] grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-12">
            {/* Spaces list */}
            <div
              className={`flex flex-col border-b border-slate-200 lg:col-span-4 lg:border-r lg:border-b-0 ${
                selectedSpace ? 'hidden lg:flex' : 'flex'
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <h2 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                  {isAm ? 'የውይይት ክፍሎች' : 'Spaces'}
                </h2>
                <button
                  type="button"
                  onClick={() => clearWorkspaceToken()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                >
                  <LogOut className="h-3 w-3" />
                  {isAm ? 'አቋርጥ' : 'Disconnect'}
                </button>
              </div>

              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
                {isLoadingSpaces ? (
                  <div className="space-y-2 p-4">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
                    ))}
                  </div>
                ) : spaces.length === 0 ? (
                  <p className="px-4 py-10 text-center text-xs text-slate-500">
                    {isAm
                      ? 'ምንም የGoogle Chat ክፍል አልተገኘም። ከላይ "አዲስ ክፍል" ይፍጠሩ።'
                      : 'No Google Chat spaces found yet. Create one above to get started.'}
                  </p>
                ) : (
                  spaces.map((space) => {
                    const active = selectedSpace?.name === space.name;
                    return (
                      <button
                        key={space.name}
                        type="button"
                        onClick={() => handleSelectSpace(space)}
                        className={`flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                          active ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <Hash className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{getSpaceTitle(space)}</p>
                          {space.spaceDetails?.description && (
                            <p className="truncate text-[11px] text-slate-500">
                              {space.spaceDetails.description}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Message thread */}
            <div
              className={`flex flex-col lg:col-span-8 ${
                selectedSpace ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {!selectedSpace ? (
                <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
                  <MessageSquare className="h-9 w-9 text-slate-300" />
                  <p className="mt-3 text-sm font-medium text-slate-800">
                    {isAm ? 'የውይይት ክፍል ይምረጡ' : 'Select a space to read messages'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {isAm
                      ? 'ከግራ ዝርዝር ውስጥ ክፍል ይምረጡ ወይም አዲስ ይፍጠሩ።'
                      : 'Pick a room from the list or create a new one.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedSpace(null)}
                        aria-label={isAm ? 'ወደ ክፍሎች ተመለስ' : 'Back to spaces'}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {getSpaceTitle(selectedSpace)}
                        </p>
                        {selectedSpace.spaceDetails?.description && (
                          <p className="truncate text-[11px] text-slate-500">
                            {selectedSpace.spaceDetails.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => token && void loadMessages(token, selectedSpace)}
                      disabled={isLoadingMessages}
                      aria-label={isAm ? 'መልዕክቶችን አድስ' : 'Refresh messages'}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                    >
                      <RefreshCw className={`h-4 w-4 ${isLoadingMessages ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4 max-h-[52dvh] lg:max-h-[420px]">
                    {isLoadingMessages ? (
                      <div className="space-y-2.5">
                        {[1, 2, 3].map((i) => (
                          <div key={i} className="h-14 w-3/4 animate-pulse rounded-xl bg-white" />
                        ))}
                      </div>
                    ) : messages.length === 0 ? (
                      <p className="py-12 text-center text-xs text-slate-500">
                        {isAm
                          ? 'በዚህ ክፍል ውስጥ ገና ምንም መልዕክት የለም። የመጀመሪያውን መልዕክት ይላኩ።'
                          : 'No messages in this space yet. Send the first message below.'}
                      </p>
                    ) : (
                      messages.map((msg) => (
                        <div
                          key={msg.name}
                          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-slate-800">
                              {msg.sender?.displayName ||
                                msg.sender?.name ||
                                (isAm ? 'ተጠቃሚ' : 'Member')}
                            </span>
                            {msg.createTime && (
                              <span className="text-slate-400">
                                {formatDateShort(msg.createTime, language)} ·{' '}
                                {formatTimeShort(msg.createTime)}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 whitespace-pre-line break-words text-xs leading-relaxed text-slate-800 sm:text-sm">
                            {msg.text || ''}
                          </p>
                        </div>
                      ))
                    )}
                    <div ref={threadEndRef} />
                  </div>

                  <div className="border-t border-slate-200 bg-white px-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setDraftMessage(todaySummaryText)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                    >
                      <Sparkles className="h-3 w-3" />
                      {isAm ? 'የዛሬን ሽያጭ ማጠቃለያ አስገባ' : "Insert today's sales summary"}
                    </button>
                  </div>

                  <form
                    onSubmit={handleReviewSend}
                    className="flex items-end gap-2 bg-white p-3"
                  >
                    <textarea
                      rows={2}
                      value={draftMessage}
                      onChange={(e) => setDraftMessage(e.target.value)}
                      placeholder={
                        isAm ? 'መልዕክትዎን እዚህ ይጻፉ...' : 'Write a message to this space...'
                      }
                      className="min-h-[44px] flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-blue-600 focus:outline-none sm:text-sm"
                    />
                    <button
                      type="submit"
                      disabled={!draftMessage.trim() || isMutating}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      <span className="hidden sm:inline">{isAm ? 'ላክ' : 'Send'}</span>
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {/* Create Space Modal */}
      <Modal
        open={createSpaceOpen}
        onClose={() => setCreateSpaceOpen(false)}
        title={isAm ? 'አዲስ Google Chat ክፍል ፍጠር' : 'Create Google Chat Space'}
      >
        <form onSubmit={handleReviewCreateSpace} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'የክፍሉ ስም' : 'Space Name'}
            </label>
            <input
              required
              type="text"
              maxLength={128}
              value={spaceNameInput}
              onChange={(e) => setSpaceNameInput(e.target.value)}
              placeholder={isAm ? 'ምሳሌ፦ ቦሌ ቅርንጫፍ ቡድን' : 'e.g. Bole Branch Team'}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-base focus:border-blue-600 focus:outline-none sm:text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'መግለጫ (አማራጭ)' : 'Description (Optional)'}
            </label>
            <input
              type="text"
              maxLength={150}
              value={spaceDescInput}
              onChange={(e) => setSpaceDescInput(e.target.value)}
              placeholder={
                isAm ? 'ዕለታዊ ሽያጭ እና የክምችት መረጃ መለዋወጫ' : 'Daily sales & inventory updates'
              }
              className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-base focus:border-blue-600 focus:outline-none sm:text-sm"
            />
          </div>
          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setCreateSpaceOpen(false)}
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

      {/* Mandatory Confirmation Before Sending Message */}
      <ConfirmActionModal
        open={Boolean(pendingSendText && selectedSpace)}
        title={isAm ? 'መልዕክት መላክን ያረጋግጡ' : 'Confirm Send Message'}
        description={
          isAm
            ? 'ይህን መልዕክት ወደ Google Chat ክፍል ለመላክ እርግጠኛ ነዎት?'
            : 'Send this message to the selected Google Chat space?'
        }
        details={
          pendingSendText && selectedSpace
            ? [
                { label: isAm ? 'ክፍል' : 'Space', value: getSpaceTitle(selectedSpace) },
                { label: isAm ? 'መልዕክት' : 'Message', value: pendingSendText },
              ]
            : undefined
        }
        confirmLabel={
          isMutating
            ? isAm
              ? 'በመላክ ላይ...'
              : 'Sending...'
            : isAm
            ? 'አዎ፣ ላክ'
            : 'Yes, Send Message'
        }
        cancelLabel={t.common.cancel}
        loading={isMutating}
        onCancel={() => setPendingSendText(null)}
        onConfirm={() => void handleConfirmSend()}
      />

      {/* Mandatory Confirmation Before Creating Space */}
      <ConfirmActionModal
        open={Boolean(pendingCreateSpace)}
        title={isAm ? 'አዲስ ክፍል መፍጠርን ያረጋግጡ' : 'Confirm Create Space'}
        description={
          isAm
            ? 'ይህን አዲስ የውይይት ክፍል በGoogle Chat መለያዎ ውስጥ ለመፍጠር እርግጠኛ ነዎት?'
            : 'Create this new space in your Google Chat workspace?'
        }
        details={
          pendingCreateSpace
            ? [
                { label: isAm ? 'ስም' : 'Name', value: pendingCreateSpace.displayName },
                ...(pendingCreateSpace.description
                  ? [{ label: isAm ? 'መግለጫ' : 'Description', value: pendingCreateSpace.description }]
                  : []),
              ]
            : undefined
        }
        confirmLabel={
          isMutating
            ? isAm
              ? 'በመፍጠር ላይ...'
              : 'Creating...'
            : isAm
            ? 'አዎ፣ ክፍል ፍጠር'
            : 'Yes, Create Space'
        }
        cancelLabel={t.common.cancel}
        loading={isMutating}
        onCancel={() => setPendingCreateSpace(null)}
        onConfirm={() => void handleConfirmCreateSpace()}
      />
    </div>
  );
};
