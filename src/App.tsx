import { useCallback, useEffect, useState } from 'react';
import type {
  ChatTurn,
  ExportHistory,
  FlowItem,
  MobileTab,
  ServiceFlow,
  SidebarMode,
} from './types';
import { cloneTemplate, DEFAULT_TEMPLATE_KEY } from './data/templates';
import {
  loadChat,
  loadFlow,
  loadHistory,
  saveChat,
  saveFlow,
  saveToHistory,
} from './lib/storage';
import { BuilderPanel } from './components/BuilderPanel';
import { PreviewPanel } from './components/PreviewPanel';
import { AiChatPanel } from './components/AiChatPanel';

function createInitialFlow(): ServiceFlow {
  const saved = loadFlow();
  if (saved) return saved;

  const flow = cloneTemplate(DEFAULT_TEMPLATE_KEY);
  if (!flow) throw new Error('Default template is missing.');
  return { ...flow, templateKey: DEFAULT_TEMPLATE_KEY };
}

/**
 * Stacked "mobile" layout condition. MUST stay in sync with the media query
 * at the top of the responsive block in src/styles.css:
 *
 *   @media (max-width: 1024px), (max-width: 1440px) and (pointer: coarse)
 *
 * The second clause gives touch tablets the tabbed view in both orientations
 * (Xiaomi Tab 7: 800px portrait, 1333px landscape) while wide desktop
 * windows keep the side-by-side builder + preview layout.
 */
const MOBILE_QUERY = '(max-width: 1024px), (max-width: 1440px) and (pointer: coarse)';

export default function App() {
  const [flow, setFlow] = useState<ServiceFlow>(createInitialFlow);
  const [history, setHistory] = useState<ExportHistory>(loadHistory);
  const [mobileTab, setMobileTab] = useState<MobileTab>('builder');
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);
  const [mode, setMode] = useState<SidebarMode>('builder');
  /** Staged AI result. Rendered in the preview until applied or discarded. */
  const [proposal, setProposal] = useState<ServiceFlow | null>(null);
  /**
   * AI conversation. Lives here rather than inside AiChatPanel because that
   * panel unmounts on every switch to Edit mode, which would wipe it.
   */
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>(loadChat);
  /** Half-typed AI message, kept here so tab switches cannot discard it. */
  const [chatDraft, setChatDraft] = useState('');

  // Persist on every change, matching the original app's behaviour.
  useEffect(() => {
    saveFlow(flow);
  }, [flow]);

  useEffect(() => {
    saveChat(chatTurns);
  }, [chatTurns]);

  // React to breakpoint flips (rotation, window resize, docking) via the
  // media query itself rather than raw width, so CSS and JS never disagree.
  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    const onChange = () => setIsMobile(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const patchFlow = useCallback((patch: Partial<ServiceFlow>) => {
    setFlow((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleTemplateChange = useCallback((templateKey: string) => {
    const confirmed = window.confirm(
      'Changing the template will overwrite your current progress. Do you want to continue?',
    );
    if (!confirmed) return;

    const next = cloneTemplate(templateKey);
    if (!next) {
      console.error('Template not found:', templateKey);
      return;
    }
    setFlow({ ...next, templateKey });
  }, []);

  const handleItemChange = useCallback(
    (index: number, field: keyof FlowItem, value: string) => {
      setFlow((prev) => ({
        ...prev,
        items: prev.items.map((item, i) => (i === index ? { ...item, [field]: value } : item)),
      }));
    },
    [],
  );

  const handleMoveItem = useCallback((index: number, direction: -1 | 1) => {
    setFlow((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.items.length) return prev;
      const items = [...prev.items];
      [items[index], items[target]] = [items[target], items[index]];
      return { ...prev, items };
    });
  }, []);

  const handleRemoveItem = useCallback((index: number) => {
    setFlow((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }));
  }, []);

  const handleAddItem = useCallback(() => {
    setFlow((prev) => ({
      ...prev,
      items: [...prev.items, { duration: '', activity: '', owner: '' }],
    }));
  }, []);

  const handleExport = useCallback(() => {
    setHistory(saveToHistory(flow));
    window.print();
  }, [flow]);

  // The staged proposal deliberately survives a mode switch. The preview
  // banner carries its own Apply/Discard controls, so the user can hop into
  // Edit mode and still commit or throw the AI result away afterwards.
  const handleModeChange = useCallback((next: SidebarMode) => setMode(next), []);

  const handleApplyProposal = useCallback(() => {
    setProposal((staged) => {
      if (staged) setFlow(staged);
      return null;
    });
  }, []);

  const handleDiscardProposal = useCallback(() => setProposal(null), []);

  const handleLoadHistory = useCallback((title: string) => {
    const confirmed = window.confirm(
      `Load saved state for "${title}"? This will overwrite your current progress.`,
    );
    if (!confirmed) return;

    const saved = loadHistory()[title];
    if (saved) setFlow(saved);
  }, []);

  // On mobile only one panel is visible at a time.
  const builderHidden = isMobile && mobileTab !== 'builder';
  const previewHidden = isMobile && mobileTab !== 'preview';

  return (
    <div className="app-layout">
      <BuilderPanel
        hidden={builderHidden}
        mode={mode}
        onModeChange={handleModeChange}
        aiPanel={
          <AiChatPanel
            flow={flow}
            proposal={proposal}
            turns={chatTurns}
            onTurnsChange={setChatTurns}
            draft={chatDraft}
            onDraftChange={setChatDraft}
            onPropose={setProposal}
            onApply={handleApplyProposal}
            onDiscard={handleDiscardProposal}
          />
        }
        flow={flow}
        history={history}
        onPatch={patchFlow}
        onTemplateChange={handleTemplateChange}
        onItemChange={handleItemChange}
        onMoveItem={handleMoveItem}
        onRemoveItem={handleRemoveItem}
        onAddItem={handleAddItem}
        onExport={handleExport}
        onLoadHistory={handleLoadHistory}
      />

      <PreviewPanel
        hidden={previewHidden}
        flow={flow}
        proposal={proposal}
        onApply={handleApplyProposal}
        onDiscard={handleDiscardProposal}
      />

      <div className="mobile-tab-bar">
        <button
          type="button"
          className={mobileTab === 'builder' ? 'active' : ''}
          onClick={() => setMobileTab('builder')}
        >
          ✏️ Builder
        </button>
        <button
          type="button"
          className={mobileTab === 'preview' ? 'active' : ''}
          onClick={() => setMobileTab('preview')}
        >
          📄 Preview
        </button>
      </div>
    </div>
  );
}
