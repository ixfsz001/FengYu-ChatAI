import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import client from '../api/client';
import Sidebar from '../components/Sidebar/Sidebar';
import ChatArea from '../components/Chat/ChatArea';
import '../App.css';

const API_BASE = 'http://localhost:5102/api';

interface Message {
  id?: number;
  role: 'user' | 'assistant';
  content: string;
}

interface Conversation {
  id: string;
  title: string;
  messages: Message[];
}

export default function ChatPage() {
  const { user, logout, updateCredits } = useAuth();
  const navigate = useNavigate();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedModel, setSelectedModel] = useState('');
  const [models, setModels] = useState<{ id: string; name: string; model: string }[]>([]);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const activeConversation = activeId
    ? conversations.find((c) => c.id === activeId) ?? null
    : null;

  const messages = activeConversation?.messages ?? [];
  const isWelcome = !activeConversation || messages.length === 0;

  const loadConversations = useCallback(async () => {
    try {
      const { data } = await client.get('/conversations');
      const convs = data.conversations.map((c: any) => ({
        id: String(c.id),
        title: c.title,
        messages: [],
      }));
      setConversations(convs);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Poll credits to stay in sync with admin adjustments
  useEffect(() => {
    const poll = () => {
      client.get('/chat/credits-stats').then(({ data }) => {
        updateCredits(data.credits);
      }).catch(() => {});
    };
    poll();
    const timer = setInterval(poll, 30000);
    return () => clearInterval(timer);
  }, [updateCredits]);

  // Load available models
  useEffect(() => {
    client.get('/chat/models').then(({ data }) => {
      setModels(data.models);
      if (data.models.length > 0 && !selectedModel) {
        setSelectedModel(data.models[0].id);
      }
    }).catch(() => {}).finally(() => {
      setModelsLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!activeId) return;
    const conv = conversations.find((c) => c.id === activeId);
    if (conv && conv.messages.length === 0) {
      client
        .get(`/conversations/${activeId}/messages`)
        .then(({ data }) => {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === activeId
                ? { ...c, messages: data.messages.map((m: any) => ({ id: m.id, role: m.role, content: m.content })) }
                : c
            )
          );
        })
        .catch(() => {});
    }
  }, [activeId]);

  const startNewChat = useCallback(() => {
    setActiveId(null);
  }, []);

  // Ctrl+K to start a new chat
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        startNewChat();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [startNewChat]);

  const selectChat = useCallback((id: string) => {
    setActiveId(id);
  }, []);

  const deleteChat = useCallback(
    async (id: string) => {
      try {
        await client.delete(`/conversations/${id}`);
        setConversations((prev) => prev.filter((c) => c.id !== id));
        if (activeId === id) setActiveId(null);
      } catch {
        // ignore
      }
    },
    [activeId]
  );

  const renameChat = useCallback(async (id: string, newTitle: string) => {
    try {
      await client.patch(`/conversations/${id}`, { title: newTitle });
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, title: newTitle } : c))
      );
    } catch {
      // ignore
    }
  }, []);

  const handleSend = useCallback(
    async (content: string) => {
      if (models.length === 0) {
        alert('没有可用的 AI 模型，请联系管理员在后台配置并开启 API Key');
        return;
      }

      let convId = activeId;

      // Create conversation in backend if needed
      if (!convId) {
        try {
          const { data } = await client.post('/conversations', { title: '新对话' });
          const newConv = {
            id: String(data.conversation.id),
            title: data.conversation.title,
            messages: [] as Message[],
          };
          setConversations((prev) => [newConv, ...prev]);
          convId = newConv.id;
          setActiveId(convId);
        } catch {
          return;
        }
      }

      // Add user message locally
      const userMsg: Message = { role: 'user', content };
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const updatedMessages = [...c.messages, userMsg];
          const title = c.messages.length === 0 ? content.slice(0, 30) : c.title;
          return { ...c, messages: updatedMessages, title };
        })
      );

      // Show typing indicator while waiting for first token
      setIsLoading(true);

      const token = localStorage.getItem('token');
      const controller = new AbortController();
      abortRef.current = controller;

      let firstToken = true;

      try {
        const response = await fetch(`${API_BASE}/chat/${convId}/stream`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ content, model: selectedModel || undefined }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw Object.assign(new Error(errData.error || '请求失败'), { status: response.status });
        }

        const reader = response.body?.getReader();
        if (!reader) throw new Error('No stream');

        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data: ')) continue;

            try {
              const data = JSON.parse(trimmed.slice(6));

              if (data.token) {
                if (firstToken) {
                  firstToken = false;
                  setConversations((prev) =>
                    prev.map((c) => {
                      if (c.id !== convId) return c;
                      return {
                        ...c,
                        messages: [
                          ...c.messages,
                          { role: 'assistant' as const, content: data.token },
                        ],
                      };
                    })
                  );
                } else {
                  setConversations((prev) =>
                    prev.map((c) => {
                      if (c.id !== convId) return c;
                      const msgs = [...c.messages];
                      const last = msgs[msgs.length - 1];
                      msgs[msgs.length - 1] = {
                        ...last,
                        content: last.content + data.token,
                      };
                      return { ...c, messages: msgs };
                    })
                  );
                }
              } else if (data.done) {
                setConversations((prev) =>
                  prev.map((c) => {
                    if (c.id !== convId) return c;
                    const msgs = [...c.messages];
                    if (msgs.length > 0 && msgs[msgs.length - 1].role === 'assistant') {
                      msgs[msgs.length - 1] = {
                        ...msgs[msgs.length - 1],
                        id: data.messageId,
                      };
                    }
                    return { ...c, messages: msgs };
                  })
                );
                if (data.credits !== undefined) {
                  updateCredits(data.credits);
                }
              } else if (data.error) {
                if (firstToken) {
                  firstToken = false;
                  setConversations((prev) =>
                    prev.map((c) => {
                      if (c.id !== convId) return c;
                      return {
                        ...c,
                        messages: [
                          ...c.messages,
                          { role: 'assistant' as const, content: `[错误] ${data.error}` },
                        ],
                      };
                    })
                  );
                } else {
                  setConversations((prev) =>
                    prev.map((c) => {
                      if (c.id !== convId) return c;
                      const msgs = [...c.messages];
                      msgs[msgs.length - 1] = {
                        ...msgs[msgs.length - 1],
                        content: msgs[msgs.length - 1].content + `\n[错误] ${data.error}`,
                      };
                      return { ...c, messages: msgs };
                    })
                  );
                }
              }
            } catch {
              // skip unparseable chunks
            }
          }
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          const is402 = err.status === 402;
          const errMsg = is402
            ? '积分不足，无法发送消息。请联系管理员充值。'
            : '[错误] 请求失败，请重试';
          if (firstToken) {
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== convId) return c;
                return {
                  ...c,
                  messages: [
                    ...c.messages,
                    { role: 'assistant' as const, content: errMsg },
                  ],
                };
              })
            );
          }
        }
      } finally {
        setIsLoading(false);
        abortRef.current = null;
      }
    },
    [activeId, selectedModel, models]
  );

  return (
    <div className="app-container">
      <div
        className={`sidebar-overlay${sidebarOpen ? ' visible' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onNewChat={startNewChat}
        onSelectChat={selectChat}
        onDeleteChat={deleteChat}
        onRenameChat={renameChat}
        isOpen={sidebarOpen}
        username={user?.username}
        isAdmin={user?.role === 'admin'}
        onAdmin={() => navigate('/admin')}
        onLogout={() => { logout(); navigate('/login'); }}
      />

      <div className="main-area">
        <div className="top-bar">
          <div className="top-bar-left">
            <button
              className="sidebar-toggle"
              onClick={() => setSidebarOpen((v) => !v)}
              title={sidebarOpen ? '收起侧边栏' : '展开侧边栏'}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="15" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            {models.length > 0 && (
              <select
                className="model-select"
                value={selectedModel || ''}
                onChange={(e) => setSelectedModel(e.target.value)}
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            )}
          </div>
          <div className="top-bar-center">
            <div className="top-bar-title">
              {activeConversation ? activeConversation.title : '新对话'}
            </div>
            <div className="top-bar-disclaimer">
              内容由 AI 生成，请仔细甄别
            </div>
          </div>
          <div className="top-bar-right">
            <div className="credits-capsule">
              <span className="credits-icon">⚡</span>
              <span className="credits-value">{(user?.credits ?? 0) >= 999999 ? '无限' :(user?.credits ?? 0)}</span>
              <span className="credits-label">积分</span>
            </div>
          </div>
        </div>

        <ChatArea
          messages={messages}
          isWelcome={isWelcome}
          onSend={handleSend}
          isLoading={isLoading}
          noModels={modelsLoaded && models.length === 0}
        />
      </div>
    </div>
  );
}
