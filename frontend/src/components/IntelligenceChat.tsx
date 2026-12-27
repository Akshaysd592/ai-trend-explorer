'use client';

import React from 'react';
import { Bot, RotateCcw, Send, Sparkles } from 'lucide-react';
import { IntelligenceSource, streamIntelligence } from '@/services/trendApi';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  sources?: IntelligenceSource[];
}

interface IntelligenceChatProps {
  includeArchived: boolean;
}

const SESSION_STORAGE_KEY = 'ai_trend_intelligence_session_id';

export function IntelligenceChat({ includeArchived }: IntelligenceChatProps) {
  const [question, setQuestion] = React.useState('');
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) setSessionId(saved);
    }
  }, []);

  function resetConversation() {
    setMessages([]);
    setSessionId(null);
    setError(null);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }

  async function submitQuestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submittedQuestion = question.trim();
    if (submittedQuestion.length < 2 || isLoading) {
      return;
    }

    setQuestion('');
    setError(null);
    setMessages((current) => [
      ...current,
      { role: 'user', content: submittedQuestion },
      { role: 'assistant', content: '' },
    ]);
    setIsLoading(true);

    try {
      await streamIntelligence(submittedQuestion, includeArchived, sessionId, {
        onMetadata: (meta) => {
          if (meta.session_id) {
            setSessionId(meta.session_id);
            if (typeof window !== 'undefined') {
              sessionStorage.setItem(SESSION_STORAGE_KEY, meta.session_id);
            }
          }
          setMessages((current) => {
            const next = [...current];
            const last = next[next.length - 1];
            if (last?.role === 'assistant') {
              next[next.length - 1] = { ...last, sources: meta.sources };
            }
            return next;
          });
        },
        onToken: (token) => {
          setMessages((current) => {
            const next = [...current];
            const last = next[next.length - 1];
            if (last?.role === 'assistant') {
              next[next.length - 1] = { ...last, content: last.content + token };
            }
            return next;
          });
        },
        onDone: (payload) => {
          if (payload.session_id) {
            setSessionId(payload.session_id);
            if (typeof window !== 'undefined') {
              sessionStorage.setItem(SESSION_STORAGE_KEY, payload.session_id);
            }
          }
        },
      });
    } catch (requestError) {
      setMessages((current) => {
        const last = current[current.length - 1];
        if (last?.role === 'assistant' && !last.content) {
          return current.slice(0, -1);
        }
        return current;
      });
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to get an answer right now. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section className="rounded-2xl border border-cyan-900/60 bg-slate-900/80 p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-2 text-cyan-300">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Ask about AI trends</h2>
            <p className="mt-1 text-sm text-slate-400">
              Answers stream live using collected trend data and cite the records they are based on.
              {includeArchived ? ' Past trends are included.' : ' Current trends are included by default.'}
            </p>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={resetConversation}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white disabled:opacity-50"
            title="Start a fresh conversation"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New chat
          </button>
        )}
      </div>

      {messages.length > 0 && (
        <div className="max-h-96 space-y-4 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/60 p-4" aria-live="polite">
          {messages.map((message, index) => (
            <div key={`${message.role}-${index}`} className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                {message.role === 'assistant' && <Bot className="h-4 w-4 text-cyan-400" />}
                <span>{message.role === 'user' ? 'You' : 'Trend assistant'}</span>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                {message.content || (isLoading && index === messages.length - 1 ? 'Searching trend data…' : '')}
              </p>
              {message.sources && message.sources.length > 0 && (
                <ul className="space-y-1 border-l border-slate-700 pl-3">
                  {message.sources.map((source) => (
                    <li key={source.id} className="text-xs text-slate-400">
                      {source.repository_url ? (
                        <a
                          href={source.repository_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-cyan-300 hover:text-cyan-200 hover:underline"
                        >
                          {source.title}
                        </a>
                      ) : (
                        <span className="text-cyan-300">{source.title}</span>
                      )}
                      <span>
                        {' '}· {source.source} · {source.trend_status === 'ARCHIVED' ? 'Past trend' : 'Current'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      <form onSubmit={submitQuestion} className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="trend-question" className="sr-only">Ask a question about AI trends</label>
        <input
          id="trend-question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          minLength={2}
          maxLength={1000}
          placeholder="e.g. Which current GitHub AI projects have the most stars?"
          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isLoading || question.trim().length < 2}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {isLoading ? 'Thinking…' : 'Ask'}
        </button>
      </form>
    </section>
  );
}
