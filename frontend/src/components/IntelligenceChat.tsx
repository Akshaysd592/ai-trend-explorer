'use client';

import React from 'react';
import Link from 'next/link';
import { Bot, History, Lock, Plus, Send, Trash2 } from 'lucide-react';
import {
  fetchIntelligenceHistory,
  IntelligenceSource,
  streamIntelligence,
} from '@/services/trendApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  sources?: IntelligenceSource[];
}

interface SavedChatSession {
  id: string;
  title: string;
  updatedAt: string;
}

interface IntelligenceChatProps {
  includeArchived: boolean;
  isAuthenticated: boolean;
  spotlightTitle?: string;
}

const SESSION_STORAGE_KEY = 'ai_trend_intelligence_session_id';
const SAVED_SESSIONS_KEY = 'ai_trend_intelligence_sessions';

function loadSavedSessions(): SavedChatSession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAVED_SESSIONS_KEY);
    return raw ? (JSON.parse(raw) as SavedChatSession[]) : [];
  } catch {
    return [];
  }
}

function persistSavedSessions(sessions: SavedChatSession[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SAVED_SESSIONS_KEY, JSON.stringify(sessions.slice(0, 20)));
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#10202E]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="rounded bg-[#EAF4FC] px-1 py-0.5 text-[12px] text-[#1457D9]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAssistantText({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-[13px] leading-relaxed text-[#10202E]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        const isBullet = /^([-*]|\d+\.)\s+/.test(line);
        if (isBullet) {
          const cleaned = line.replace(/^([-*]|\d+\.)\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 rounded-lg bg-[#EAF4FC]/35 px-2.5 py-1.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1457D9]" />
              <span className="min-w-0 flex-1">{renderInlineMarkdown(cleaned)}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="text-[#526575]">
            {renderInlineMarkdown(line)}
          </p>
        );
      })}
    </div>
  );
}

export function IntelligenceChat({
  includeArchived,
  isAuthenticated,
  spotlightTitle,
}: IntelligenceChatProps) {
  const [question, setQuestion] = React.useState('');
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [savedSessions, setSavedSessions] = React.useState<SavedChatSession[]>([]);
  const [showHistory, setShowHistory] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);

  const upsertSessionEntry = React.useCallback((id: string, titleHint?: string) => {
    setSavedSessions((prev) => {
      const existing = prev.find((s) => s.id === id);
      const title =
        existing?.title || (titleHint ? titleHint.slice(0, 48) : 'Saved conversation');
      const next: SavedChatSession[] = [
        { id, title, updatedAt: new Date().toISOString() },
        ...prev.filter((s) => s.id !== id),
      ].slice(0, 20);
      persistSavedSessions(next);
      return next;
    });
  }, []);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated) {
      return;
    }
    const sessions = loadSavedSessions();
    setSavedSessions(sessions);

    const saved = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!saved) {
      return;
    }
    setSessionId(saved);
    let cancelled = false;
    fetchIntelligenceHistory(saved)
      .then((res) => {
        if (!cancelled && res.messages?.length > 0) {
          setMessages(res.messages);
          const firstUser = res.messages.find((m) => m.role === 'user');
          upsertSessionEntry(saved, firstUser?.content);
        }
      })
      .catch(() => {
        // Ignore history load errors so user can still start a fresh prompt
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, upsertSessionEntry]);

  function startNewChat() {
    if (isLoading) return;
    setMessages([]);
    setSessionId(null);
    setError(null);
    setShowHistory(false);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }

  async function selectSavedChat(targetId: string) {
    if (isLoading || targetId === sessionId) {
      setShowHistory(false);
      return;
    }
    setError(null);
    setShowHistory(false);
    setSessionId(targetId);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(SESSION_STORAGE_KEY, targetId);
    }
    try {
      const res = await fetchIntelligenceHistory(targetId);
      setMessages(res.messages || []);
    } catch {
      setError('Unable to load that conversation.');
    }
  }

  function removeSavedChat(targetId: string, event: React.MouseEvent) {
    event.stopPropagation();
    setSavedSessions((prev) => {
      const next = prev.filter((s) => s.id !== targetId);
      persistSavedSessions(next);
      return next;
    });
    if (sessionId === targetId) {
      startNewChat();
    }
  }

  async function runPrompt(rawQuestion: string) {
    const submittedQuestion = rawQuestion.trim();
    if (submittedQuestion.length < 2 || isLoading || !isAuthenticated) {
      return;
    }

    setQuestion('');
    setError(null);
    setShowHistory(false);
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
            upsertSessionEntry(meta.session_id, submittedQuestion);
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
            upsertSessionEntry(payload.session_id, submittedQuestion);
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

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runPrompt(question);
  }

  const quickPrompts = spotlightTitle
    ? [`Why is ${spotlightTitle} trending?`, 'Top Python AI frameworks']
    : ['Which GitHub AI projects have the most stars?', 'Explain top RAG trends'];

  return (
    <aside className="flex w-full shrink-0 flex-col border-t border-[#DFE8EF] bg-white p-5 xl:sticky xl:top-14 xl:h-[calc(100vh-56px)] xl:w-[336px] xl:border-l xl:border-t-0">
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#DFE8EF] pb-3">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-[#1457D9]" />
            <h2 className="text-[15px] font-semibold text-[#10202E]">Trend assistant</h2>
          </div>
          <div className="flex items-center gap-1">
            {isAuthenticated && savedSessions.length > 0 && (
              <Button
                type="button"
                variant={showHistory ? 'secondary' : 'ghost'}
                size="icon"
                onClick={() => setShowHistory((open) => !open)}
                disabled={isLoading}
                title="Saved chats"
                className="h-7 w-7"
              >
                <History className="h-3.5 w-3.5" />
              </Button>
            )}
            {isAuthenticated && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={startNewChat}
                disabled={isLoading}
                title="Start a new chat"
                className="h-7 px-2 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New chat</span>
              </Button>
            )}
          </div>
        </div>

        {spotlightTitle && isAuthenticated && !showHistory && (
          <div className="flex shrink-0 items-center justify-between">
            <span className="text-[11px] font-medium text-[#526575]">Context</span>
            <Badge className="max-w-[190px] truncate">{spotlightTitle}</Badge>
          </div>
        )}

        {!isAuthenticated ? (
          <div className="space-y-3 rounded-xl bg-[#EAF4FC] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1457D9]">
              <Lock className="h-3.5 w-3.5" />
              <span>Sign in to ask questions</span>
            </div>
            <p className="text-[13px] leading-relaxed text-[#526575]">
              Chat with grounded SQL analytics and pgvector search across indexed repositories and models.
            </p>
            <Link href="/login" className="block">
              <Button size="sm" className="w-full">
                Sign in to chat
              </Button>
            </Link>
          </div>
        ) : showHistory ? (
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            <span className="block text-xs font-semibold text-[#526575]">Saved chats</span>
            {savedSessions.map((item) => {
              const isCurrent = item.id === sessionId;
              return (
                <div
                  key={item.id}
                  onClick={() => selectSavedChat(item.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectSavedChat(item.id);
                    }
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                    isCurrent
                      ? 'border-[#1457D9]/40 bg-[#EAF4FC]'
                      : 'border-[#DFE8EF] bg-white hover:bg-[#EAF4FC]/40'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[#10202E]">{item.title}</p>
                    <p className="text-[11px] text-[#526575]">
                      {new Date(item.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => removeSavedChat(item.id, e)}
                    title="Remove chat"
                    className="shrink-0 rounded p-1 text-[#526575] hover:bg-white hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <>
            {messages.length === 0 && (
              <div className="space-y-2">
                <p className="text-[13px] text-[#526575]">
                  Ask a question grounded in collected trend records and READMEs.
                </p>
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => runPrompt(prompt)}
                    className="w-full rounded-lg border border-[#DFE8EF] px-3 py-2 text-left text-[13px] font-medium text-[#10202E] transition-colors hover:border-[#1457D9]/50 hover:bg-[#EAF4FC]/40"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {messages.length > 0 && (
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
                {messages.map((message, index) => (
                  <div
                    key={`${message.role}-${index}`}
                    className={
                      message.role === 'user'
                        ? 'rounded-xl bg-[#EAF4FC] p-3'
                        : 'space-y-2 rounded-xl border border-[#DFE8EF] bg-white p-3'
                    }
                  >
                    {message.role === 'user' ? (
                      <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-[#10202E]">
                        {message.content}
                      </p>
                    ) : message.content ? (
                      <FormattedAssistantText content={message.content} />
                    ) : (
                      <p className="text-[13px] text-[#526575]">
                        {isLoading && index === messages.length - 1 ? 'Searching trend data…' : ''}
                      </p>
                    )}
                    {message.sources && message.sources.length > 0 && (
                      <ul className="space-y-1 border-t border-[#DFE8EF] pt-2">
                        {message.sources.slice(0, 4).map((source) => (
                          <li key={source.id} className="truncate text-xs text-[#526575]">
                            {source.repository_url ? (
                              <a
                                href={source.repository_url}
                                target="_blank"
                                rel="noreferrer"
                                className="font-medium text-[#1457D9] hover:underline"
                              >
                                {source.title}
                              </a>
                            ) : (
                              <span className="font-medium text-[#10202E]">{source.title}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {error}
              </p>
            )}
          </>
        )}
      </div>

      {isAuthenticated && (
        <form onSubmit={handleSubmit} className="mt-4 flex items-center gap-2 border-t border-[#DFE8EF] pt-3">
          <Input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            minLength={2}
            maxLength={1000}
            placeholder="Ask about this trend"
            className="h-9"
          />
          <Button
            type="submit"
            size="sm"
            disabled={isLoading || question.trim().length < 2}
            className="shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
          </Button>
        </form>
      )}
    </aside>
  );
}
