import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bot, ExternalLink, Info, Send, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../services/api.js';

export function AIAssistantPage() {
  const [language, setLanguage] = useState('en');
  const [input, setInput] = useState('');
  const [convId, setConvId] = useState(null);
  const [msgs, setMsgs] = useState([{ id: 'w', role: 'assistant', content: 'Namaste! Ask me about required documents, eligibility rules, or how to prepare any government form in English, Hindi, or Hinglish.' }]);
  const [busy, setBusy] = useState(false);

  const { data: status } = useQuery({ queryKey: ['ai-status'], queryFn: () => apiRequest('/ai/status') });

  const send = async (e) => {
    e.preventDefault();
    if (!input.trim() || busy) return;
    const text = input.trim();
    setInput('');
    setMsgs((p) => [...p, { id: Date.now(), role: 'user', content: text }]);
    setBusy(true);
    try {
      const res = await apiRequest('/ai/chat', { method: 'POST', body: JSON.stringify({ conversationId: convId, message: text, language }) });
      setConvId(res.data.conversationId);
      setMsgs((p) => [...p, { ...res.data.message, sourcesJson: res.data.sources }]);
    } catch (err) {
      setMsgs((p) => [...p, { id: Date.now() + 1, role: 'assistant', content: err.message }]);
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold">DigitalJanSeva AI Assistant</h1><p className="text-sm text-ink-muted">Ask in English, Hindi, or Hinglish — powered by Gemini AI & verified guides.</p></div>
        <select value={language} onChange={(e) => setLanguage(e.target.value)} className="input-field w-36">
          <option value="en">English</option><option value="hi">हिंदी</option><option value="hinglish">Hinglish</option>
        </select>
      </div>
      {status?.data && !status.data.configured && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Add a free <strong>Groq</strong> or <strong>Google Gemini</strong> API key in <code>.env</code> to enable live AI. Until then, verified Knowledge Base search answers are shown.</span>
        </div>
      )}
      <div className="card flex h-[520px] flex-col overflow-hidden">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {msgs.map((m, i) => (
            <div key={m.id || i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${m.role === 'user' ? 'bg-brand text-white' : 'border border-line bg-surface-secondary text-ink'}`}>
                {m.role === 'assistant' && <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-brand"><Bot className="h-3.5 w-3.5" /> DigitalJanSeva AI</div>}
                <p className="whitespace-pre-line">{m.content}</p>
                {m.sourcesJson?.length > 0 && (
                  <div className="mt-2 border-t border-line pt-2 text-[11px] text-ink-muted">
                    <div className="flex items-center gap-1 font-semibold text-brand"><ShieldCheck className="h-3 w-3" /> Sources</div>
                    {m.sourcesJson.map((s, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2">
                        <span>• {s.title}</span>
                        {s.sourceUrl && <a href={s.sourceUrl} target="_blank" rel="noreferrer" className="text-brand underline"><ExternalLink className="inline h-2.5 w-2.5" /></a>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about PAN Card, NSP Scholarship, Income Certificate..." className="input-field flex-1" />
          <button disabled={busy} className="btn-primary px-5"><Send className="h-4 w-4" /></button>
        </form>
      </div>
    </div>
  );
}
