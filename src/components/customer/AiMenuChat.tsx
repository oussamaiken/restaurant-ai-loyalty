'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Send, Bot, User, Sparkles, Loader2 } from 'lucide-react';
import { formatPrice } from '@/lib/currency';
import { DishThumbnail } from '@/components/DishThumbnail';
import { getIndustryPreset } from '@/lib/industryPresets';
import { useLanguage } from '@/lib/i18n';
import type { MenuItem } from '@/types/database';

interface ChatMessage {
  role: 'user' | 'assistant';
  message: string;
}

interface AiMenuChatProps {
  restaurantSlug: string;
  restaurantName: string;
  businessCategory?: string | null;
  menuItems: MenuItem[];
  currency: string;
  primaryColor: string;
  customerToken: string | null;
  pendingPrompt: string | null;
  onPendingPromptConsumed: () => void;
}

export function AiMenuChat({
  restaurantSlug,
  restaurantName,
  businessCategory,
  menuItems,
  currency,
  primaryColor,
  customerToken,
  pendingPrompt,
  onPendingPromptConsumed,
}: AiMenuChatProps) {
  const { lang, t } = useLanguage();
  const preset = getIndustryPreset(businessCategory);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      message: preset.conciergeGreeting(restaurantName),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sessionId] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sess-${Date.now()}`
  );
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const searchableItems = useMemo(
    () =>
      [...menuItems]
        .filter((m) => m.name.trim().length >= 3)
        .sort((a, b) => b.name.length - a.name.length),
    [menuItems]
  );

  function getMentionedDishes(text: string): MenuItem[] {
    const lower = text.toLowerCase();
    const matched: MenuItem[] = [];
    for (const item of searchableItems) {
      if (lower.includes(item.name.toLowerCase())) {
        matched.push(item);
        if (matched.length >= 3) break;
      }
    }
    return matched;
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    if (pendingPrompt) {
      void sendMessage(pendingPrompt);
      onPendingPromptConsumed();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const historySnapshot = [...messages];
    setMessages((prev) => [...prev, { role: 'user', message: trimmed }]);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug,
          message: trimmed,
          customerToken,
          sessionId,
          history: historySnapshot.slice(-10),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            message:
              data.error || 'Sorry, I had trouble checking the menu right now. Please try again.',
          },
        ]);
        return;
      }

      setMessages((prev) => [...prev, { role: 'assistant', message: data.reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          message: 'Connection error — please check your signal and try again.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  return (
    <div className="flex flex-col rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden h-[540px]">
      {/* Chat Header */}
      <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: primaryColor }}
          >
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              {lang === 'hu' ? t('guest.askAiAssistant') : preset.conciergeTitle}
            </h3>
            <p className="text-[11px] text-stone-500">
              {lang === 'hu'
                ? 'Élő étlap és itallap alapján'
                : `Grounded in live ${preset.catalogLabel.toLowerCase()}`}
            </p>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF8F5]">
        {messages.map((msg, idx) => {
          const isUser = msg.role === 'user';
          const recommendedDishes =
            !isUser && idx > 0 ? getMentionedDishes(msg.message) : [];

          return (
            <div key={idx} className="space-y-2">
              <div className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}>
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    isUser ? 'bg-stone-800 text-white' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {isUser ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
                </div>
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? 'bg-stone-900 text-white rounded-tr-xs'
                      : 'bg-white text-stone-800 border border-stone-200 rounded-tl-xs shadow-2xs'
                  }`}
                >
                  {msg.message}
                </div>
              </div>

              {recommendedDishes.length > 0 && (
                <div className="ml-9 flex gap-2 overflow-x-auto pb-1">
                  {recommendedDishes.map((dish) => (
                    <div
                      key={dish.id}
                      className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white p-2 shadow-2xs shrink-0 max-w-[220px]"
                    >
                      <DishThumbnail
                        name={dish.name}
                        imageUrl={dish.image_url}
                        sizeClass="h-11 w-11"
                        roundedClass="rounded-lg"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-stone-900">{dish.name}</p>
                        <p className="font-mono text-[11px] font-bold text-orange-700">
                          {formatPrice(dish.price, currency)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {loading && (
          <div className="flex items-start gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
              <Bot className="h-3.5 w-3.5" />
            </div>
            <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-xs border border-stone-200 bg-white px-3.5 py-2.5 text-xs text-stone-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Checking ingredients &amp; pairings...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-stone-100 bg-white px-3 py-2">
        {preset.conciergeSuggestedQuestions.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => void sendMessage(prompt)}
            className="shrink-0 rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 transition disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-stone-200 bg-white p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            lang === 'hu'
              ? 'Kérdezz allergénekről, vegán fogásokról, párosításokról...'
              : 'Ask about allergies, vegan options, pairings...'
          }
          className="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition hover:opacity-90 disabled:opacity-40"
          style={{ backgroundColor: primaryColor }}
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
