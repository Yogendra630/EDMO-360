import { useState, type FormEvent } from 'react';
import { Check, Send, X } from 'lucide-react';
import { api } from '../api';
import type {
  Campaign,
  GeneratorProvider,
  PendingChatAction,
} from '../types';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  action?: PendingChatAction;
  actionResolved?: 'confirmed' | 'cancelled';
}

interface ChatPanelProps {
  open: boolean;
  activeCampaign: Campaign | null;
  provider: GeneratorProvider;
  onClose: () => void;
  onCampaignMutated: (campaign: Campaign, selectIt?: boolean) => void;
}

const EXAMPLE_PROMPTS = [
  'Plan a webinar for the Online MBA on Jan 14 with $4,000',
  'Approve the plan',
  'Generate drafts',
  'Approve all compliant assets',
  'Launch the campaign',
];

export function ChatPanel({
  open,
  activeCampaign,
  provider,
  onClose,
  onCampaignMutated,
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Describe a campaign brief in plain language or ask me to advance the active campaign. Every approval or launch will ask for your explicit confirmation first.',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function sendPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const res = await api.sendChatMessage(
        trimmed,
        activeCampaign?.id,
        provider
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          sender: 'assistant',
          text: res.reply,
          action: res.proposedAction,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          sender: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to process request.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm(msgId: string, action: PendingChatAction) {
    setBusy(true);
    try {
      const res = await api.confirmChatAction(action, provider);
      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === msgId ? { ...m, actionResolved: 'confirmed' as const } : m
        ),
        {
          id: `c_${Date.now()}`,
          sender: 'assistant',
          text: res.reply,
        },
      ]);
      if (res.campaign) {
        onCampaignMutated(
          res.campaign,
          action.kind === 'create_and_recommend'
        );
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ce_${Date.now()}`,
          sender: 'assistant',
          text: err instanceof Error ? err.message : 'Action could not be completed.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function handleCancel(msgId: string) {
    setMessages((prev) => [
      ...prev.map((m) =>
        m.id === msgId ? { ...m, actionResolved: 'cancelled' as const } : m
      ),
      {
        id: `x_${Date.now()}`,
        sender: 'assistant',
        text: 'Action cancelled. Nothing was approved or changed.',
      },
    ]);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendPrompt(input);
  }

  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[380px] flex-col border-l border-[#E2E8F0] bg-white shadow-xl animate-slide-in">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#E2E8F0] px-5">
        <div>
          <div className="font-display text-[15px] font-semibold text-[#0F172A]">
            Planner Chat
          </div>
          <div className="text-[11px] text-[#64748B]">
            Confirms before every approval or launch
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          aria-label="Close planner chat"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`space-y-2 ${msg.sender === 'user' ? 'text-right' : 'text-left'}`}
          >
            <div
              className={`inline-block max-w-[92%] rounded-lg px-3.5 py-2.5 text-[13px] leading-relaxed text-left whitespace-pre-line ${
                msg.sender === 'user'
                  ? 'bg-[#1E3A5F] text-white'
                  : 'bg-[#F1F5F9] text-[#0F172A]'
              }`}
            >
              {msg.text.replace(/\*\*/g, '')}
            </div>

            {msg.action && !msg.actionResolved && (
              <div className="rounded-lg border border-[#CBD5E1] bg-white p-3.5 text-left">
                <div className="text-[12px] font-semibold text-[#0F172A]">
                  Confirmation required
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-[#475569]">
                  {msg.action.description}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleConfirm(msg.id, msg.action!)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A5F] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#162B47] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Confirm
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCancel(msg.id)}
                    className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#475569] hover:bg-[#F7F8FA]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {msg.action && msg.actionResolved && (
              <div className="text-[11px] font-medium text-[#64748B]">
                {msg.actionResolved === 'confirmed'
                  ? 'Confirmed and applied.'
                  : 'Cancelled.'}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="border-t border-[#E2E8F0] p-4 space-y-3 bg-[#F7F8FA]">
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLE_PROMPTS.slice(0, 3).map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendPrompt(prompt)}
              disabled={busy}
              className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] text-[#334155] hover:border-[#CBD5E1] hover:text-[#0F172A] truncate max-w-full"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Plan a webinar for Online MBA…"
            className="flex-1 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#1E3A5F] text-white hover:bg-[#162B47] disabled:opacity-45"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </aside>
  );
}
