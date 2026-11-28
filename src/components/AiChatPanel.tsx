import { useEffect, useRef, useState } from 'react';
import type { ServiceFlow } from '../types';

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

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
  onPropose,
  onApply,
  onDiscard,
}: AiChatPanelProps) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastLatency, setLastLatency] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns, loading, error]);

  async function send(instruction: string) {
    const trimmed = instruction.trim();
    if (!trimmed || loading) return;

    setError(null);
    setInput('');
    setLoading(true);

    const history = turns.slice(-10);
    setTurns((prev) => [...prev, { role: 'user', content: trimmed }]);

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

      setTurns((prev) => [
        ...prev,
        { role: 'assistant', content: data.message ?? 'Here is the updated flow.' },
      ]);

      if (data.flow) onPropose(data.flow);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong.';
      setError(message);
      // Roll back the optimistic user turn so the history stays truthful.
      setTurns((prev) => prev.slice(0, -1));
      setInput(trimmed);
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

      <form
        className="ai-composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <textarea
          className="ai-input"
          rows={3}
          value={input}
          placeholder="e.g. Put a 10 minute announcement after the offering and give it to PJ"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          disabled={loading}
        />
        <button type="submit" className="btn primary" disabled={loading || !input.trim()}>
          {loading ? 'Thinking…' : 'Send'}
        </button>
      </form>

      <div className="ai-meta">
        {lastLatency !== null && <span>{(lastLatency / 1000).toFixed(1)}s last response</span>}
        <span>Changes are not saved until you apply them.</span>
      </div>
    </section>
  );
}
