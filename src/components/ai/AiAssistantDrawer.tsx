import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useShopStore } from '../../context/ShopStoreContext';
import { translations } from '../../i18n/translations';
import { formatETB, isSameDay } from '../../utils/formatters';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface QuickChip {
  label: string;
  query: string;
}

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const SOUND_PREF_KEY = 'ab_ai_sound';

function readSoundPreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(SOUND_PREF_KEY) !== 'false';
  } catch {
    return true;
  }
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const AiAssistantDrawer: React.FC = () => {
  const {
    language,
    isAuthenticated,
    persistenceMode,
    settings,
    branches,
    categories,
    activeBranchId,
    products,
    imeiUnits,
    sales,
    customers,
    expenses,
    warranties,
    getProductStock,
  } = useShopStore();
  const isAm = language === 'am';
  const t = translations[language];

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => readSoundPreference());
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [loadingAudioMsgId, setLoadingAudioMsgId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioAbortRef = useRef<AbortController | null>(null);
  const audioUrlCacheRef = useRef<Map<string, string>>(new Map());
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  const openRef = useRef(open);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      window.localStorage.setItem(SOUND_PREF_KEY, String(soundEnabled));
    } catch {
      // Ignore storage quota/privacy mode errors
    }
  }, [soundEnabled]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const stopSpeaking = useCallback(() => {
    if (audioAbortRef.current) {
      audioAbortRef.current.abort();
      audioAbortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
    }
    setSpeakingMsgId(null);
    setLoadingAudioMsgId(null);
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore already-stopped recognition
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const clearAudioCache = useCallback(() => {
    stopSpeaking();
    for (const url of audioUrlCacheRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    audioUrlCacheRef.current.clear();
  }, [stopSpeaking]);

  useEffect(() => {
    return () => {
      stopListening();
      clearAudioCache();
    };
  }, [clearAudioCache, stopListening]);

  const playAudioUrl = useCallback(
    async (msgId: string, url: string) => {
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.pause();
      audio.src = url;
      audio.onended = () => {
        setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
      };
      audio.onerror = () => {
        setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
        setVoiceError(
          isAm ? 'ድምጹን ማጫወት አልተቻለም። እንደገና ይሞክሩ።' : 'Could not play audio. Please try again.'
        );
      };
      setSpeakingMsgId(msgId);
      try {
        await audio.play();
      } catch (err) {
        setSpeakingMsgId(null);
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError') {
          setVoiceError(
            isAm
              ? 'ለመስማት ከመልሱ ስር ያለውን "አድምጥ" ቁልፍ ይጫኑ።'
              : 'Tap "Listen" below the reply to play audio.'
          );
        } else {
          setVoiceError(
            isAm ? 'ድምጹን ማጫወት አልተቻለም።' : 'Unable to play assistant voice.'
          );
        }
      }
    },
    [isAm]
  );

  const speakText = useCallback(
    async (msgId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      if (speakingMsgId === msgId || loadingAudioMsgId === msgId) {
        stopSpeaking();
        return;
      }

      stopSpeaking();
      setVoiceError(null);

      const cachedUrl = audioUrlCacheRef.current.get(msgId);
      if (cachedUrl) {
        await playAudioUrl(msgId, cachedUrl);
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setVoiceError(
          isAm
            ? 'ድምጽ ለማመንጨት ኢንተርኔት ያስፈልጋል።'
            : 'Internet connection is required to play new voice replies.'
        );
        return;
      }

      const controller = new AbortController();
      audioAbortRef.current = controller;
      setLoadingAudioMsgId(msgId);

      try {
        const res = await fetch('/api/ai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: trimmed, language }),
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (!res.ok) {
          const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
          const detail = errPayload.error ? ` (${res.status})` : '';
          setVoiceError(
            isAm
              ? `ድምጽ ማዘጋጀት አልተቻለም${detail}።`
              : `Could not generate voice audio${detail}.`
          );
          return;
        }

        const rawBlob = await res.blob();
        if (controller.signal.aborted) return;

        const audioBlob = rawBlob.type
          ? rawBlob
          : new Blob([rawBlob], { type: 'audio/wav' });
        const url = URL.createObjectURL(audioBlob);

        if (audioUrlCacheRef.current.size >= 20) {
          const oldestKey = audioUrlCacheRef.current.keys().next().value;
          if (oldestKey) {
            const oldestUrl = audioUrlCacheRef.current.get(oldestKey);
            if (oldestUrl) URL.revokeObjectURL(oldestUrl);
            audioUrlCacheRef.current.delete(oldestKey);
          }
        }
        audioUrlCacheRef.current.set(msgId, url);
        setLoadingAudioMsgId(null);

        if (!openRef.current) return;
        await playAudioUrl(msgId, url);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setVoiceError(
          isAm ? 'የድምጽ አገልግሎት ጊዜያዊ ችግር አጋጥሞታል።' : 'Voice service is temporarily unavailable.'
        );
      } finally {
        if (audioAbortRef.current === controller) {
          audioAbortRef.current = null;
        }
        setLoadingAudioMsgId((prev) => (prev === msgId ? null : prev));
      }
    },
    [isAm, language, loadingAudioMsgId, playAudioUrl, speakingMsgId, stopSpeaking]
  );

  const toggleSound = () => {
    setVoiceError(null);
    setSoundEnabled((prev) => {
      if (prev) {
        stopSpeaking();
      }
      return !prev;
    });
  };

  const handleCloseDrawer = () => {
    stopListening();
    stopSpeaking();
    setOpen(false);
  };

  const handleClearChat = () => {
    clearAudioCache();
    setVoiceError(null);
    setMessages([]);
  };

  const shopName = settings.shopName?.trim() || 'ab mobil.com';

  const shopContext = useMemo(() => {
    const todayDate = new Date().toISOString().slice(0, 10);
    const today = new Date();
    const matchesBranch = (branchId: string) =>
      activeBranchId === 'all' || branchId === activeBranchId;

    const categoryById = new Map(categories.map((c) => [c.id, c]));

    const scopedSales = sales.filter((s) => matchesBranch(s.branchId));
    const todaysSales = scopedSales.filter((s) => isSameDay(s.date, today));
    const todaysSalesTotal = todaysSales.reduce((sum, s) => sum + s.total, 0);
    const todaysProfit = todaysSales.reduce((sum, sale) => {
      const gross = sale.items.reduce(
        (acc, item) => acc + (item.unitPrice - item.costPrice) * item.quantity,
        0
      );
      return sum + (gross - sale.discount);
    }, 0);

    const allSalesTotal = scopedSales.reduce((sum, s) => sum + s.total, 0);

    const scopedProducts = products.filter((p) => matchesBranch(p.branchId));
    const allInventoryItems = scopedProducts.slice(0, 200).map((p) => {
      const stock = getProductStock(p.id);
      const cat = categoryById.get(p.categoryId);
      const status =
        stock <= 0 ? 'out_of_stock' : stock <= p.lowStockThreshold ? 'low_stock' : 'in_stock';
      return {
        name: p.name,
        model: p.model !== '-' ? p.model : undefined,
        category: cat ? `${cat.nameEn} (${cat.nameAm})` : isAm ? 'ምድብ የለውም' : 'Uncategorized',
        trackingType: p.trackingType,
        stock,
        lowStockThreshold: p.lowStockThreshold,
        sellingPriceEtb: p.sellingPrice,
        status,
      };
    });

    const outOfStockItems = allInventoryItems.filter((item) => item.stock <= 0);
    const lowStockItems = allInventoryItems.filter(
      (item) => item.stock > 0 && item.stock <= item.lowStockThreshold
    );
    const smartphonesByName = allInventoryItems.filter((item) => item.trackingType === 'imei');
    const accessoriesByName = allInventoryItems.filter((item) => item.trackingType === 'quantity');

    const inStockPhones = imeiUnits.filter(
      (u) => matchesBranch(u.branchId) && u.status === 'in_stock'
    ).length;

    const scopedCustomers = customers.filter((c) => matchesBranch(c.branchId));
    const totalCustomerDebt = scopedCustomers.reduce((sum, c) => sum + c.outstandingDebt, 0);
    const topDebtors = scopedCustomers
      .filter((c) => c.outstandingDebt > 0)
      .sort((a, b) => b.outstandingDebt - a.outstandingDebt)
      .slice(0, 8)
      .map((c) => ({ name: c.name, debtEtb: c.outstandingDebt }));

    const totalExpenses = expenses
      .filter((e) => matchesBranch(e.branchId))
      .reduce((sum, e) => sum + e.amount, 0);

    const openWarranties = warranties.filter(
      (w) => matchesBranch(w.branchId) && w.status !== 'resolved'
    ).length;

    const activeBranchName =
      activeBranchId === 'all'
        ? isAm
          ? 'ሁሉም ቅርንጫፎች'
          : 'All Branches'
        : branches.find((b) => b.id === activeBranchId)?.name ?? activeBranchId;

    return {
      shopName,
      phone: settings.phone || '',
      activeBranch: activeBranchName,
      currency: 'ETB',
      todayDate,
      todaysSalesCount: todaysSales.length,
      todaysSalesTotalEtb: todaysSalesTotal,
      todaysProfitEtb: todaysProfit,
      totalSalesCount: scopedSales.length,
      totalSalesEtb: allSalesTotal,
      totalProducts: scopedProducts.length,
      inStockPhonesImeiCount: inStockPhones,
      outOfStockItems,
      lowStockItems,
      smartphonesByName,
      accessoriesByName,
      allInventoryItems,
      totalCustomerDebtEtb: totalCustomerDebt,
      topDebtors,
      totalExpensesEtb: totalExpenses,
      openWarrantyClaims: openWarranties,
    };
  }, [
    activeBranchId,
    branches,
    categories,
    customers,
    expenses,
    getProductStock,
    imeiUnits,
    isAm,
    products,
    sales,
    settings.phone,
    shopName,
    warranties,
  ]);

  const buildPublicMobileShopReply = (rawText: string): string => {
    const q = rawText.trim().toLowerCase();

    if (
      q.includes('ስለ') ||
      q.includes('ሱቅ') ||
      q.includes('ሾፕ') ||
      q.includes('አገልግሎት') ||
      q.includes('about') ||
      q.includes('shop') ||
      q.includes('store') ||
      q.includes('service')
    ) {
      return isAm
        ? `${shopName} የስማርትፎን እና የተጨማሪ የሞባይል ዕቃዎች መሸጫ እና ማስተዳደሪያ ሲስተም ነው።\n\nዋና አገልግሎቶቻችን፦\n• አዲስ እና ያገለገሉ ስማርትፎኖች (በ15-አሃዝ IMEI እና ባለሁለት ሲም ክትትል)\n• ኦሪጂናል ቻርጀር፣ ፓወርባንክ፣ ስክሪን መከላከያ፣ ፍላሽ፣ ሚሞሪ እና የስልክ ባትሪዎች\n• ፈጣን የሽያጭ መስኮት (POS)፣ ደረሰኝ እና የብድር/ክፍያ ክትትል\n• የዋስትና እና የጥገና ጥያቄ አስተዳደር`
        : `${shopName} is a mobile phone and electronics retail shop and management platform.\n\nWhat we offer:\n• Brand-new and pre-owned smartphones (tracked with 15-digit single & dual-SIM IMEI)\n• Chargers, powerbanks, screens & tempered glass, flash drives, and phone batteries\n• Fast POS checkout, receipts, and customer credit tracking\n• Warranty verification and service intake tracking`;
    }

    if (
      q.includes('ምርት') ||
      q.includes('ስልክ') ||
      q.includes('ቻርጀር') ||
      q.includes('ፓወርባንክ') ||
      q.includes('ስክሪን') ||
      q.includes('ባትሪ') ||
      q.includes('ፍላሽ') ||
      q.includes('ዕቃ') ||
      q.includes('product') ||
      q.includes('phone') ||
      q.includes('charger') ||
      q.includes('accessory') ||
      q.includes('accessories')
    ) {
      return isAm
        ? `በ${shopName} የሚገኙ ዋና ዋና ምርቶች፦\n• ስማርትፎኖች (Samsung፣ Apple፣ Xiaomi፣ Tecno እና ሌሎችም)\n• ፈጣን ቻርጀሮች እና የUSB ገመዶች\n• ፓወርባንኮች\n• ስክሪኖች እና የመስታወት መከላከያዎች\n• ፍላሽ ድራይቮች እና ሚሞሪ ካርዶች\n• የስልክ ባትሪዎች እና ኢርባድስ\n\nየቀረውን ቀጥታ ብዛት እና ዋጋ ለማየት እባክዎ በGoogle ይግቡ።`
        : `Main product categories at ${shopName}:\n• Smartphones (Samsung, Apple, Xiaomi, Tecno, and more)\n• Fast chargers and USB cables\n• Powerbanks\n• Replacement screens and tempered glass\n• Flash drives and memory cards\n• Phone batteries and wireless earbuds\n\nSign in with Google to inspect live stock counts and pricing.`;
    }

    if (
      q.includes('ዋስትና') ||
      q.includes('imei') ||
      q.includes('ጥገና') ||
      q.includes('warranty') ||
      q.includes('repair')
    ) {
      return isAm
        ? `እያንዳንዱ ስማርትፎን በ15-አሃዝ IMEI ቁጥሩ ተመዝግቦ ይሸጣል፤ የተደጋገመ IMEI አይፈቀድም። ስለ ዋስትና ጊዜ ወይም የጥገና ጥያቄ ለማረጋገጥ ወደ ሲስተሙ ገብተው "ዋስትና" እና "IMEI አስተዳደር" ክፍሎችን ይጠቀሙ።`
        : `Every smartphone is tracked individually with its 15-digit IMEI (duplicate IMEIs are blocked automatically). Sign in to check warranty expiry or log a claim under Warranty and IMEI Management.`;
    }

    if (
      q.includes('መግቢያ') ||
      q.includes('ሰራተኛ') ||
      q.includes('ግብዣ') ||
      q.includes('ምዝገባ') ||
      q.includes('login') ||
      q.includes('sign in') ||
      q.includes('staff') ||
      q.includes('invite') ||
      q.includes('register')
    ) {
      return isAm
        ? `የሱቅ ባለቤት ከሆኑ "በ Google ይግቡ" የሚለውን ተጭነው መረጃዎን በቋሚነት ማስቀመጥ ይችላሉ። ሰራተኛ ከሆኑ ባለቤቱ የላከልዎትን የግብዣ ሊንክ ከፍተው በተጋበዙበት Google ኢሜይል ይግቡ። ስርዓቱን ለመሞከር ብቻ ከፈለጉ "ጊዜያዊ ሙከራ" የሚለውን መጠቀም ይችላሉ።`
        : `Shop owners can click "Sign in with Google" to save store records permanently. Staff members should open the invitation link shared by their owner and sign in using the exact invited Google email. You can also try the temporary local demo preview below.`;
    }

    if (
      q.includes('ስልክ ቁጥር') ||
      q.includes('አድራሻ') ||
      q.includes('ቅርንጫፍ') ||
      q.includes('contact') ||
      q.includes('address') ||
      q.includes('location') ||
      q.includes('branch')
    ) {
      return isAm
        ? `ለተጨማሪ መረጃ የ${shopName}ን ዋና ቅርንጫፍ ወይም የሱቁን አስተዳዳሪ በቀጥታ ያነጋግሩ። የሱቁን ስልክ ቁጥር እና ቅርንጫፎች ባለቤቱ ከገባ በኋላ በ"ቅንብሮች" ገጽ ማስተካከል ይችላል።`
        : `For inquiries, please contact the ${shopName} main branch or shop administrator directly. Once signed in, the shop owner can update phone numbers and branch locations under Settings.`;
    }

    return isAm
      ? `ሰላም! እንኳን ወደ ${shopName} ሞባይል ሱቅ በደህና መጡ። ስለ ሱቁ አገልግሎቶች፣ ስልኮች እና ተጨማሪ ዕቃዎች፣ IMEI/ዋስትና ወይም የሰራተኛ መግቢያ መጠየቅ ይችላሉ። ከታች ያሉትን ፈጣን ቁልፎች ይጫኑ።`
      : `Hello! Welcome to ${shopName} mobile shop. Ask me about our shop services, smartphones & accessories, IMEI/warranty, or how to sign in as an owner or staff member using the quick buttons below.`;
  };

  const buildLocalLiveReply = (rawText: string): string => {
    const q = rawText.trim().toLowerCase();

    if (
      q.includes('ስለ') ||
      q.includes('ሱቅ') ||
      q.includes('ሾፕ') ||
      q.includes('about') ||
      q.includes('shop') ||
      q.includes('contact') ||
      q.includes('አድራሻ') ||
      q.includes('ቅርንጫፍ') ||
      q.includes('branch')
    ) {
      const branchList =
        branches.length > 0
          ? branches.map((b) => `• ${b.name}${b.city ? ` (${b.city})` : ''}`).join('\n')
          : isAm
          ? '• ገና ቅርንጫፍ አልተመዘገበም'
          : '• No branches configured yet';
      const phoneLine =
        settings.phone && persistenceMode !== 'demo'
          ? isAm
            ? `\nስልክ፦ ${settings.phone}`
            : `\nPhone: ${settings.phone}`
          : '';
      return isAm
        ? `${shopName} — የሞባይል እና ኤሌክትሮኒክስ ሱቅ${phoneLine}\n\nቅርንጫፎች፦\n${branchList}\n\nጠቅላላ የተመዘገቡ ምርቶች፦ ${shopContext.totalProducts}\nክምችት ውስጥ ያሉ ስልኮች (IMEI)፦ ${shopContext.inStockPhonesImeiCount}\nክፍት የዋስትና ጥያቄዎች፦ ${shopContext.openWarrantyClaims}`
        : `${shopName} — Mobile Phone & Electronics Shop${phoneLine}\n\nBranches:\n${branchList}\n\nTotal registered products: ${shopContext.totalProducts}\nIn-stock smartphones (IMEI): ${shopContext.inStockPhonesImeiCount}\nOpen warranty claims: ${shopContext.openWarrantyClaims}`;
    }

    if (
      q.includes('ያለቀ') ||
      q.includes('ክምችት') ||
      q.includes('ስንት') ||
      q.includes('ቀር') ||
      q.includes('እቃ') ||
      q.includes('ዕቃ') ||
      q.includes('ስልክ') ||
      q.includes('ቻርጀር') ||
      q.includes('ፓወርባንክ') ||
      q.includes('ስክሪን') ||
      q.includes('ፍላሽ') ||
      q.includes('ባትሪ') ||
      q.includes('yaleqe') ||
      q.includes('eqa') ||
      q.includes('stock') ||
      q.includes('charger') ||
      q.includes('powerbank') ||
      q.includes('screen') ||
      q.includes('flash') ||
      q.includes('battery') ||
      q.includes('phone')
    ) {
      if (shopContext.allInventoryItems.length === 0) {
        return isAm
          ? 'በዚህ ቅርንጫፍ ገና ምንም ምርት አልተመዘገበም። በ"ምርቶች" ገጽ ስልኮችን እና ተጨማሪ ዕቃዎችን ይመዝግቡ።'
          : 'No products are registered yet in this branch. Add smartphones and accessories on the Products page.';
      }
      const outLines =
        shopContext.outOfStockItems.length > 0
          ? shopContext.outOfStockItems
              .map((i) => (isAm ? `• ${i.name} — 0 (አልቋል)` : `• ${i.name} — 0 (Out of stock)`))
              .join('\n')
          : isAm
          ? '• የለም'
          : '• None';
      const lowLines =
        shopContext.lowStockItems.length > 0
          ? shopContext.lowStockItems
              .map((i) => (isAm ? `• ${i.name} — ${i.stock} ፍሬ ቀርቷል` : `• ${i.name} — ${i.stock} left`))
              .join('\n')
          : isAm
          ? '• የለም'
          : '• None';
      const allLines = shopContext.allInventoryItems
        .slice(0, 25)
        .map((i) => (isAm ? `• ${i.name} — ${i.stock} ፍሬ` : `• ${i.name} — ${i.stock} left`))
        .join('\n');
      return isAm
        ? `ያለቁ ዕቃዎች (0)፦\n${outLines}\n\nአነስተኛ ክምችት ያላቸው፦\n${lowLines}\n\nየተመዘገቡ ምርቶች ቀሪ ብዛት (${shopContext.activeBranch})፦\n${allLines}`
        : `Out of stock (0):\n${outLines}\n\nLow stock:\n${lowLines}\n\nRemaining stock (${shopContext.activeBranch}):\n${allLines}`;
    }

    if (
      q.includes('ሽያጭ') ||
      q.includes('ትርፍ') ||
      q.includes('ዛሬ') ||
      q.includes('ገቢ') ||
      q.includes('ወጪ') ||
      q.includes('sale') ||
      q.includes('profit') ||
      q.includes('today') ||
      q.includes('revenue') ||
      q.includes('expense')
    ) {
      return isAm
        ? `የዛሬ ሽያጭ ማጠቃለያ (${shopContext.activeBranch})፦\n• የዛሬ ሽያጭ ብዛት፦ ${shopContext.todaysSalesCount}\n• የዛሬ ጠቅላላ ሽያጭ፦ ${formatETB(shopContext.todaysSalesTotalEtb, 'am')}\n• የዛሬ ትርፍ፦ ${formatETB(shopContext.todaysProfitEtb, 'am')}\n• ጠቅላላ የተመዘገበ ሽያጭ፦ ${formatETB(shopContext.totalSalesEtb, 'am')}\n• ጠቅላላ ወጪዎች፦ ${formatETB(shopContext.totalExpensesEtb, 'am')}`
        : `Today's sales summary (${shopContext.activeBranch}):\n• Sales count today: ${shopContext.todaysSalesCount}\n• Today's revenue: ${formatETB(shopContext.todaysSalesTotalEtb, 'en')}\n• Today's profit: ${formatETB(shopContext.todaysProfitEtb, 'en')}\n• All-time sales: ${formatETB(shopContext.totalSalesEtb, 'en')}\n• Total expenses: ${formatETB(shopContext.totalExpensesEtb, 'en')}`;
    }

    if (
      q.includes('ብድር') ||
      q.includes('ዕዳ') ||
      q.includes('እዳ') ||
      q.includes('ደንበኛ') ||
      q.includes('credit') ||
      q.includes('debt') ||
      q.includes('owe') ||
      q.includes('customer')
    ) {
      const debtorLines =
        shopContext.topDebtors.length > 0
          ? shopContext.topDebtors
              .map((d) => `• ${d.name} — ${formatETB(d.debtEtb, language)}`)
              .join('\n')
          : isAm
          ? '• ያልተከፈለ ዕዳ የለም'
          : '• No unpaid balances';
      return isAm
        ? `ጠቅላላ ያልተከፈለ የደንበኞች ዕዳ፦ ${formatETB(shopContext.totalCustomerDebtEtb, 'am')}\n\nቀሪ ዕዳ ያለባቸው ደንበኞች፦\n${debtorLines}`
        : `Total outstanding customer debt: ${formatETB(shopContext.totalCustomerDebtEtb, 'en')}\n\nTop balances:\n${debtorLines}`;
    }

    return buildPublicMobileShopReply(rawText);
  };

  const quickChips: QuickChip[] = isAuthenticated
    ? isAm
      ? [
          { label: 'ስለ ሱቁ', query: 'ስለ ሞባይል ሱቁ መረጃ ስጠኝ' },
          {
            label: 'ያለቀ እና ቀሪ እቃ',
            query: 'በየስልኩ ስም፣ ቻርጀር፣ ፓወርባንክ፣ ስክሪን፣ ፍላሽ፣ ባትሪ እና ያለቀ እቃ በስም ስንት እንደቀረ ንገረኝ',
          },
          { label: 'የዛሬ ሽያጭ', query: 'የዛሬውን ሽያጭ እና ትርፍ አጠቃልል' },
          { label: 'የደንበኛ ብድር', query: 'ያልተከፈለ የደንበኞች ዕዳ ስንት ነው?' },
        ]
      : [
          { label: 'About Shop', query: 'Tell me about this mobile shop' },
          {
            label: 'Stock & Low Items',
            query: 'List out-of-stock & remaining stock by phone name, charger, powerbank, screen, flash & battery',
          },
          { label: "Today's Sales", query: "Summarize today's sales & profit" },
          { label: 'Customer Credit', query: 'Total customer credit owed' },
        ]
    : isAm
    ? [
        { label: 'ስለ ሞባይል ሱቁ', query: 'ስለ ሞባይል ሱቁ መረጃ ስጠኝ' },
        { label: 'ምርቶች እና ዕቃዎች', query: 'ምን አይነት ስልክ እና ተጨማሪ ዕቃዎች አሉ?' },
        { label: 'IMEI እና ዋስትና', query: 'ስለ IMEI እና ዋስትና ንገረኝ' },
        { label: 'አገባብ / ሰራተኛ', query: 'እንዴት መግባት እችላለሁ?' },
      ]
    : [
        { label: 'About Shop', query: 'Tell me about this mobile shop' },
        { label: 'Products', query: 'What phones and accessories do you sell?' },
        { label: 'IMEI & Warranty', query: 'How does IMEI tracking and warranty work?' },
        { label: 'Sign In / Staff', query: 'How do owners and staff sign in?' },
      ];

  const scrollToBottom = () => {
    window.setTimeout(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const deliverAssistantReply = (replyText: string) => {
    const replyId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) => [...prev, { id: replyId, role: 'assistant', text: replyText }]);
    scrollToBottom();
    if (soundEnabledRef.current && openRef.current) {
      void speakText(replyId, replyText);
    }
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    stopListening();
    stopSpeaking();
    setVoiceError(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages, userMsg].slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    scrollToBottom();

    // Before login, answer immediately with public mobile shop info without sending private data
    if (!isAuthenticated) {
      const reply = buildPublicMobileShopReply(trimmed);
      window.setTimeout(() => {
        deliverAssistantReply(reply);
      }, 150);
      return;
    }

    // For simple "about shop" queries, reply immediately from live shop settings
    const lower = trimmed.toLowerCase();
    if (
      lower === 'ስለ ሞባይል ሱቁ መረጃ ስጠኝ' ||
      lower === 'tell me about this mobile shop' ||
      lower === 'ስለ ሱቁ'
    ) {
      const reply = buildLocalLiveReply(trimmed);
      window.setTimeout(() => {
        deliverAssistantReply(reply);
      }, 150);
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(0, -1),
          language,
          shopContext,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      const replyText =
        response.ok && data.reply ? data.reply : buildLocalLiveReply(trimmed);

      deliverAssistantReply(replyText);
    } catch {
      const fallbackReply = buildLocalLiveReply(trimmed);
      deliverAssistantReply(fallbackReply);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleListening = () => {
    setVoiceError(null);
    if (isListening) {
      stopListening();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError(
        isAm
          ? 'የድምጽ መጻፊያ በዚህ ብራውዘር አይደገፍም። ጥያቄዎን በጽሁፍ ይላኩ ወይም Chrome ይጠቀሙ።'
          : 'Voice input is not supported in this browser. Type your message or use Chrome.'
      );
      return;
    }
    stopSpeaking();
    try {
      const recognition = new Ctor();
      recognition.lang = isAm ? 'am-ET' : 'en-US';
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
        if (transcript) {
          setInput(transcript);
          void sendMessage(transcript);
        }
      };
      recognition.onerror = (event) => {
        const code = event.error ?? '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceError(
            isAm
              ? 'የማይክሮፎን ፍቃድ አልተሰጠም። በብራውዘሩ ቅንብር ማይክሮፎን ይፍቀዱ።'
              : 'Microphone permission denied. Allow microphone access in your browser.'
          );
        } else if (code === 'no-speech') {
          setVoiceError(
            isAm ? 'ድምጽ አልተሰማም። እንደገና ይናገሩ።' : 'No speech detected. Please try again.'
          );
        }
        setIsListening(false);
      };
      recognition.onend = () => {
        setIsListening(false);
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
      };
      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError(
        isAm ? 'ማይክሮፎኑን ማስጀመር አልተቻለም።' : 'Could not start microphone.'
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`fixed z-40 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-slate-700 bg-[#0F172A] px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-blue-700 sm:px-4 ${
            isAuthenticated
              ? 'right-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:right-5 lg:bottom-5'
              : 'right-4 bottom-4'
          }`}
        >
          <MessageCircle className="h-4 w-4 text-blue-300" />
          <span>{t.ai.buttonLabel}</span>
        </button>
      )}

      {open && (
        <aside
          aria-label={t.ai.title}
          className={`fixed z-50 flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ${
            isAuthenticated
              ? 'inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] h-[min(500px,68dvh)] sm:inset-x-auto sm:right-4 sm:w-[360px] lg:bottom-5 lg:h-[520px] lg:max-h-[calc(100dvh-2rem)]'
              : 'inset-x-3 bottom-3 h-[min(500px,78dvh)] sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[360px]'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-[#0F172A] px-4 py-3.5 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600">
                <Bot className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate font-display text-sm font-semibold text-white">
                  {t.ai.title}
                </h2>
                <p className="truncate text-[11px] text-slate-300">{shopName}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={toggleSound}
                aria-pressed={soundEnabled}
                title={
                  soundEnabled
                    ? isAm
                      ? 'ድምጽ ዝጋ'
                      : 'Mute voice replies'
                    : isAm
                    ? 'ድምጽ ክፈት'
                    : 'Enable voice replies'
                }
                aria-label={
                  soundEnabled
                    ? isAm
                      ? 'የረዳቱን ድምጽ ዝጋ'
                      : 'Mute assistant voice'
                    : isAm
                    ? 'የረዳቱን ድምጽ ክፈት'
                    : 'Unmute assistant voice'
                }
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  soundEnabled
                    ? 'bg-blue-600/25 text-blue-300 hover:bg-blue-600/40 hover:text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  title={t.ai.clear}
                  aria-label={t.ai.clear}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseDrawer}
                aria-label={isAm ? 'ረዳቱን ዝጋ' : 'Close assistant'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3.5">
            <div className="flex justify-start">
              <div className="max-w-[88%] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-800">
                <p className="whitespace-pre-line">{t.ai.welcome}</p>
                <div className="mt-2 flex items-center">
                  <button
                    type="button"
                    onClick={() => void speakText(`welcome-${language}`, t.ai.welcome)}
                    className="inline-flex min-h-[26px] items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700"
                  >
                    {loadingAudioMsgId === `welcome-${language}` ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>{isAm ? 'በመጫን ላይ...' : 'Loading...'}</span>
                      </>
                    ) : speakingMsgId === `welcome-${language}` ? (
                      <>
                        <Square className="h-2.5 w-2.5 fill-current text-blue-600" />
                        <span className="text-blue-700">{isAm ? 'አቁም' : 'Stop'}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3 w-3" />
                        <span>{isAm ? 'አድምጥ' : 'Listen'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {messages.map((msg) => {
              const isMsgLoading = loadingAudioMsgId === msg.id;
              const isMsgSpeaking = speakingMsgId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'whitespace-pre-line bg-blue-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>
                    {msg.role === 'assistant' && (
                      <div className="mt-2 flex items-center">
                        <button
                          type="button"
                          onClick={() => void speakText(msg.id, msg.text)}
                          className="inline-flex min-h-[26px] items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700"
                        >
                          {isMsgLoading ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              <span>{isAm ? 'በመጫን ላይ...' : 'Loading...'}</span>
                            </>
                          ) : isMsgSpeaking ? (
                            <>
                              <Square className="h-2.5 w-2.5 fill-current text-blue-600" />
                              <span className="text-blue-700">{isAm ? 'አቁም' : 'Stop'}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3 w-3" />
                              <span>{isAm ? 'አድምጥ' : 'Listen'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex justify-start">
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500">
                  {t.ai.thinking}
                </div>
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {voiceError && (
            <div className="flex items-center justify-between gap-2 border-t border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
              <span className="leading-snug">{voiceError}</span>
              <button
                type="button"
                onClick={() => setVoiceError(null)}
                aria-label={isAm ? 'ዝጋ' : 'Dismiss'}
                className="shrink-0 rounded p-0.5 text-amber-700 hover:bg-amber-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Quick Reply Chips */}
          <div className="flex flex-wrap gap-1.5 border-t border-slate-200 bg-white px-3 py-2.5">
            {quickChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isLoading}
                onClick={() => void sendMessage(chip.query)}
                className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-1.5 border-t border-slate-200 bg-white p-2.5"
          >
            <button
              type="button"
              disabled={isLoading}
              onClick={toggleListening}
              aria-pressed={isListening}
              title={
                isListening
                  ? isAm
                    ? 'ማዳመጥ አቁም'
                    : 'Stop listening'
                  : isAm
                  ? 'በድምጽ ይጠይቁ'
                  : 'Ask by voice'
              }
              aria-label={
                isListening
                  ? isAm
                    ? 'ማዳመጥ አቁም'
                    : 'Stop voice input'
                  : isAm
                  ? 'በድምጽ ይጠይቁ'
                  : 'Start voice input'
              }
              className={`inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border transition-colors disabled:opacity-50 ${
                isListening
                  ? 'animate-pulse border-red-300 bg-red-600 text-white'
                  : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isListening
                  ? isAm
                    ? 'እያዳመጥኩ ነው... ይናገሩ'
                    : 'Listening... speak now'
                  : t.ai.placeholder
              }
              disabled={isLoading}
              className="min-h-[42px] min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              aria-label={t.ai.send}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.ai.send}</span>
            </button>
          </form>
        </aside>
      )}
    </>
  );
};
