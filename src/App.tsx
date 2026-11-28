import { useCallback, useEffect, useState } from 'react';
import type { ExportHistory, FlowItem, MobileTab, ServiceFlow, SidebarMode } from './types';
import { cloneTemplate, DEFAULT_TEMPLATE_KEY } from './data/templates';
import { loadFlow, loadHistory, saveFlow, saveToHistory } from './lib/storage';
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

export default function App() {
  const [flow, setFlow] = useState<ServiceFlow>(createInitialFlow);
  const [history, setHistory] = useState<ExportHistory>(loadHistory);
  const [mobileTab, setMobileTab] = useState<MobileTab>('builder');
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 768);
  const [mode, setMode] = useState<SidebarMode>('builder');
  /** Staged AI result. Rendered in the preview until applied or discarded. */
  const [proposal, setProposal] = useState<ServiceFlow | null>(null);

  // Persist on every change, matching the original app's behaviour.
  useEffect(() => {
    saveFlow(flow);
  }, [flow]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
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

  const handleModeChange = useCallback((next: SidebarMode) => {
    setMode(next);
    // Leaving AI mode abandons any staged proposal rather than leaving it
    // on screen while the user hand-edits a different flow.
    if (next === 'builder') setProposal(null);
  }, []);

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
