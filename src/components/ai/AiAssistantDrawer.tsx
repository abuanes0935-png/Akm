import React, { useMemo, useRef, useState } from 'react';
import { Bot, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { useShopStore } from '../../context/ShopStoreContext';
import { translations } from '../../i18n/translations';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export const AiAssistantDrawer: React.FC = () => {
  const {
    language,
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
  const t = translations[language];

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const shopContext = useMemo(() => {
    const todayDate = new Date().toISOString().slice(0, 10);
    const matchesBranch = (branchId: string) =>
      activeBranchId === 'all' || branchId === activeBranchId;

    const categoryById = new Map(categories.map((c) => [c.id, c]));

    const scopedSales = sales.filter((s) => matchesBranch(s.branchId));
    const todaysSales = scopedSales.filter((s) => s.date.startsWith(todayDate));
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
        category: cat ? `${cat.nameEn} (${cat.nameAm})` : 'Uncategorized',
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
        ? 'All Branches'
        : branches.find((b) => b.id === activeBranchId)?.name ?? activeBranchId;

    return {
      shopName: settings.shopName,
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
    products,
    sales,
    settings.shopName,
    warranties,
  ]);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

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
    setErrorMsg(null);
    setIsLoading(true);

    window.setTimeout(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);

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

      if (!response.ok || !data.reply) {
        setErrorMsg(data.error || t.ai.errorFallback);
        return;
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: data.reply,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setErrorMsg(t.ai.errorFallback);
    } finally {
      setIsLoading(false);
      window.setTimeout(() => {
        listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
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
          className="fixed right-5 bottom-5 z-40 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-[#0F172A] px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-slate-800"
        >
          <Sparkles className="h-4 w-4 text-blue-400" />
          <span>{t.ai.buttonLabel}</span>
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          <aside
            aria-label={t.ai.title}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F172A] px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600">
                  <Bot className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">{t.ai.title}</h2>
                  <p className="text-[11px] text-slate-300">{t.ai.subtitle}</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setErrorMsg(null);
                    }}
                    title={t.ai.clear}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close AI Assistant"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/60 p-4">
              {messages.length === 0 && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-700">
                    {t.ai.welcome}
                  </div>
                  <div className="space-y-2">
                    {t.ai.quickPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="flex justify-start">
                  <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500">
                    {t.ai.thinking}
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  {errorMsg}
                </div>
              )}

              <div ref={listEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t.ai.placeholder}
                disabled={isLoading}
                className="min-h-[42px] flex-1 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                aria-label={t.ai.send}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{t.ai.send}</span>
              </button>
            </form>
          </aside>
        </div>
      )}
    </>
  );
};
