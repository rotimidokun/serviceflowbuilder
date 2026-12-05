import { useEffect, useRef, useState } from 'react';
import type { ChatTurn, ServiceFlow } from '../types';

interface AiApiResponse {
  flow?: ServiceFlow;
  message?: string;
  model?: string;
  latencyMs?: number;
  error?: string;
}

interface AiChatPanelProps {
  /** The flow the proposal should be based on. */
  flow: ServiceFlow;
  /** Non-null when an unapplied AI proposal is showing in the preview. */
  proposal: ServiceFlow | null;
  /**
   * Conversation history. Owned by App, not this component — the panel is
   * unmounted whenever the user switches to Edit mode, so local state would
   * be destroyed and the history lost on every tab switch.
   */
  turns: ChatTurn[];
  onTurnsChange: (turns: ChatTurn[]) => void;
  /** Half-typed message. Also owned by App so it survives a mode switch. */
  draft: string;
  onDraftChange: (draft: string) => void;
  /** Stage an AI-returned flow for review in the preview panel. */
  onPropose: (flow: ServiceFlow) => void;
  /** Commit the staged proposal into the real flow. */
  onApply: () => void;
  /** Throw the staged proposal away. */
  onDiscard: () => void;
}

const SUGGESTIONS = [
  'Add a 10 minute announcement after the offering',
  'Build a thanksgiving service that ends by 12:00',
  'Trim this to fit 2 hours and tell me what you cut',
];

/** Today's date in the browser's timezone, as YYYY-MM-DD. */
function localDate(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

/**
 * Natural-language flow editing.
 *
 * Sends the current flow plus an instruction to /api/ai, then stages the
 * returned flow as a proposal. Nothing changes until the user applies it —
 * the proposal is rendered in the preview panel so it can be reviewed first.
 */
export function AiChatPanel({
  flow,
  proposal,
  turns,
  onTurnsChange,
  draft,
  onDraftChange,
  onPropose,
  onApply,
  onDiscard,
}: AiChatPanelProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastLatency, setLastLatency] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // The whole sidebar (.scroll-area-fixed) is the scroll container now,
    // so follow the conversation by scrolling that, not the message list.
    const scroller = el.closest('.scroll-area-fixed') ?? el;
    scroller.scrollTop = scroller.scrollHeight;
  }, [turns, loading, error]);

  async function send(instruction: string) {
    const trimmed = instruction.trim();
    if (!trimmed || loading) return;

    setError(null);
    onDraftChange('');
    setLoading(true);

    const history = turns.slice(-10);
    const withUser: ChatTurn[] = [...turns, { role: 'user', content: trimmed }];
    onTurnsChange(withUser);

    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // Base the next edit on the proposal if one is pending, so
          // follow-up instructions stack instead of discarding work.
          flow: proposal ?? flow,
          instruction: trimmed,
          history,
          // The server runs UTC; the volunteer's "tomorrow" means their
          // tomorrow, so send the browser's local calendar date.
          clientDate: localDate(),
        }),
      });

      const data = (await response.json()) as AiApiResponse;

      if (!response.ok || data.error) {
        throw new Error(data.error || `Request failed (${response.status}).`);
      }

      if (data.latencyMs) setLastLatency(data.latencyMs);

      onTurnsChange([
        ...withUser,
        { role: 'assistant', content: data.message ?? 'Here is the updated flow.' },
      ]);

      if (data.flow) onPropose(data.flow);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong.';
      setError(message);
      // Roll back the optimistic user turn so the history stays truthful.
      onTurnsChange(turns);
      onDraftChange(trimmed);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="ai-panel">
      <div className="ai-intro">
        <h3>Ask AI</h3>
        <p>
          Describe the service flow in plain English. You'll see the result in the preview
          before anything is saved.
        </p>
      </div>

      <div className="ai-messages" ref={scrollRef}>
        {turns.length === 0 && !error && (
          <div className="ai-empty">
            <p className="ai-empty-title">Try one of these:</p>
            <div className="ai-suggestions">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className="ai-chip"
                  onClick={() => send(suggestion)}
                  disabled={loading}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((turn, index) => (
          <div key={index} className={`ai-turn ai-turn-${turn.role}`}>
            <div className="ai-turn-label">{turn.role === 'user' ? 'You' : 'AI'}</div>
            <div className="ai-turn-body">{turn.content}</div>
          </div>
        ))}

        {loading && (
          <div className="ai-turn ai-turn-assistant">
            <div className="ai-turn-label">AI</div>
            <div className="ai-turn-body ai-thinking">Working on it…</div>
          </div>
        )}

        {error && <div className="ai-error">{error}</div>}
      </div>

      {proposal && (
        <div className="ai-proposal-bar">
          <span>Proposal ready — review it in the preview.</span>
          <div className="ai-proposal-actions">
            <button type="button" className="btn" onClick={onDiscard}>
              Discard
            </button>
            <button type="button" className="btn primary" onClick={onApply}>
              Apply
            </button>
          </div>
        </div>
      )}

      {/* Docked so Send stays on screen while the sidebar scrolls. */}
      <div className="ai-composer-dock">
        <form
          className="ai-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
        >
          <textarea
            className="ai-input"
            rows={3}
            value={draft}
            placeholder="e.g. Put a 10 minute announcement after the offering and give it to PJ"
            onChange={(e) => onDraftChange(e.target.value)}
            disabled={loading}
          />
          <button type="submit" className="btn primary" disabled={loading || !draft.trim()}>
            {loading ? 'Thinking…' : 'Send'}
          </button>
        </form>

        <div className="ai-meta">
          {lastLatency !== null && <span>{(lastLatency / 1000).toFixed(1)}s last response</span>}
          <span>Changes are not saved until you apply them.</span>
        </div>
      </div>
    </section>
  );
}
