import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Sparkles, Loader2, MessageSquare, ChevronRight } from 'lucide-react';

// ── Suggested starter questions ────────────────────────────────────────
const SUGGESTIONS = [
  'Which vendor has the highest compliance score?',
  'What are the most critical non-compliant parameters?',
  'Which parameters does no vendor satisfy?',
  'Summarise the key differences between the vendors.',
  'Which vendor should I choose and why?',
];

// ── Individual message bubble ──────────────────────────────────────────
function MessageBubble({ msg }) {
  const isUser = msg.role === 'user';
  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
      {/* Avatar */}
      <div className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center mt-0.5
        ${isUser
          ? 'bg-orange-500 text-white'
          : 'bg-[#0D1117] border border-slate-700 text-orange-400'}`}>
        {isUser
          ? <User className="w-3.5 h-3.5" />
          : <Bot  className="w-3.5 h-3.5" />}
      </div>

      {/* Bubble */}
      <div className={`max-w-[78%] rounded-2xl px-4 py-3 text-[13px] leading-relaxed
        ${isUser
          ? 'bg-orange-500 text-white rounded-tr-none'
          : 'bg-white border border-slate-200 text-slate-700 rounded-tl-none shadow-sm'}`}>
        {msg.text}
      </div>
    </div>
  );
}

// ── Typing indicator ───────────────────────────────────────────────────
function TypingIndicator() {
  return (
    <div className="flex gap-3">
      <div className="shrink-0 w-7 h-7 rounded-full bg-[#0D1117] border border-slate-700
        flex items-center justify-center text-orange-400">
        <Bot className="w-3.5 h-3.5" />
      </div>
      <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-none
        px-4 py-3 flex items-center gap-1.5 shadow-sm">
        {[0, 1, 2].map(i => (
          <span key={i}
            className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce"
            style={{ animationDelay: `${i * 0.15}s` }} />
        ))}
      </div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────
export default function Chatbox({ analysisResult }) {
  const [messages,  setMessages]  = useState([]);
  const [input,     setInput]     = useState('');
  const [loading,   setLoading]   = useState(false);
  const [started,   setStarted]   = useState(false);
  const bottomRef  = useRef(null);
  const inputRef   = useRef(null);

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const send = async (question) => {
    const q = (question ?? input).trim();
    if (!q || loading) return;

    if (!started) setStarted(true);
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: q }]);
    setLoading(true);

    try {
      const res = await fetch('http://localhost:8000/api/chat', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ question: q, context: analysisResult }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.detail || `HTTP ${res.status}`);
      }

      const data = await res.json();
      setMessages(prev => [...prev, { role: 'ai', text: data.answer }]);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        { role: 'ai', text: `Sorry, I couldn't get an answer: ${err.message}` },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">

      {/* ── Header ── */}
      <div className="bg-gradient-to-r from-[#0D1117] to-[#161B27] px-6 py-4
        flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-orange-500/20 border border-orange-500/30
          flex items-center justify-center">
          <MessageSquare className="w-4 h-4 text-orange-400" />
        </div>
        <div>
          <h3 className="text-white font-bold text-[15px]">Ask the AI Analyst</h3>
          <p className="text-slate-500 text-[11px]">
            Ask anything about the compliance results, vendor scores, or discrepancies
          </p>
        </div>
        <div className="ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full
          bg-emerald-950/60 border border-emerald-800/50">
          <Sparkles className="w-3 h-3 text-emerald-400" />
          <span className="text-[11px] font-semibold text-emerald-400">AI Ready</span>
        </div>
      </div>

      {/* ── Chat body ── */}
      <div className="flex flex-col" style={{ minHeight: '340px' }}>

        {/* Messages area */}
        <div className="flex-1 px-6 py-5 space-y-4 overflow-y-auto"
          style={{ maxHeight: '420px', minHeight: '220px' }}>

          {/* Empty state / suggestions */}
          {!started && (
            <div className="space-y-4">
              <div className="flex gap-3">
                <div className="shrink-0 w-7 h-7 rounded-full bg-[#0D1117] border border-slate-700
                  flex items-center justify-center text-orange-400">
                  <Bot className="w-3.5 h-3.5" />
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-none
                  px-4 py-3 text-[13px] text-slate-600 shadow-sm max-w-[80%]">
                  Hello! I've reviewed the compliance analysis. Ask me anything about the results —
                  vendor scores, parameter discrepancies, recommendations, or comparisons.
                </div>
              </div>

              <div className="pl-10">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                  Suggested questions
                </p>
                <div className="flex flex-col gap-1.5">
                  {SUGGESTIONS.map((s, i) => (
                    <button key={i} onClick={() => send(s)}
                      className="flex items-center gap-2 text-left text-[12px] text-slate-600
                        bg-slate-50 hover:bg-orange-50 hover:text-orange-700 border border-slate-200
                        hover:border-orange-200 px-3 py-2 rounded-lg transition-colors group">
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400
                        group-hover:text-orange-500 shrink-0" />
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Message thread */}
          {messages.map((msg, i) => (
            <MessageBubble key={i} msg={msg} />
          ))}

          {/* Typing indicator */}
          {loading && <TypingIndicator />}

          <div ref={bottomRef} />
        </div>

        {/* ── Input bar ── */}
        <div className="border-t border-slate-100 px-4 py-3 bg-slate-50/50">
          <div className="flex items-center gap-2 bg-white border border-slate-200
            rounded-xl px-3 py-2 focus-within:border-orange-400
            focus-within:ring-2 focus-within:ring-orange-400/20 transition-all">
            <input
              ref={inputRef}
              type="text"
              className="flex-1 text-[13px] text-slate-700 bg-transparent outline-none
                placeholder:text-slate-400"
              placeholder="Ask a question about the analysis…"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              disabled={loading}
            />
            <button
              onClick={() => send()}
              disabled={!input.trim() || loading}
              className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center
                transition-all ${
                  input.trim() && !loading
                    ? 'bg-orange-500 hover:bg-orange-600 text-white shadow-sm active:scale-95'
                    : 'bg-slate-100 text-slate-300 cursor-not-allowed'
                }`}
            >
              {loading
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Send    className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[10px] text-slate-400 mt-1.5 text-center">
            Answers are based solely on the uploaded documents and analysis results.
          </p>
        </div>

      </div>
    </div>
  );
}
