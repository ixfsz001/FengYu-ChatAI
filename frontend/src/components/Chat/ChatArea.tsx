import { useState, useRef, useEffect, useCallback } from 'react';
import MessageBubble from './MessageBubble';
import WelcomeScreen from './WelcomeScreen';
import './ChatArea.css';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatAreaProps {
  messages: Message[];
  isWelcome: boolean;
  onSend: (content: string) => void;
  isLoading?: boolean;
  noModels?: boolean;
}

export default function ChatArea({ messages, isWelcome, onSend, isLoading, noModels }: ChatAreaProps) {
  const [input, setInput] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autoScrollRef = useRef(true);

  const scrollToBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el || !autoScrollRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    autoScrollRef.current = dist < 80;
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    onSend(trimmed);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    autoScrollRef.current = true;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 150) + 'px';
  };

  return (
    <div className="chat-area">
      <div className="messages-container" ref={containerRef} onScroll={handleScroll}>
        {isWelcome ? (
          <WelcomeScreen />
        ) : (
          <div className="messages-list">
            {messages.map((msg, i) => (
              <MessageBubble key={i} role={msg.role} content={msg.content} />
            ))}
            {isLoading && (messages.length === 0 || messages[messages.length - 1].role === 'user') && (
              <div className="message-row assistant">
                <div className="message-bubble assistant-bubble">
                  <span className="typing-dots">
                    <span>●</span><span>●</span><span>●</span>
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="input-area">
        {noModels ? (
          <div className="no-models-warning">
            没有可用的 AI 模型，请联系管理员在后台配置并开启 API Key
          </div>
        ) : (
          <div className="input-wrapper">
            <textarea
              ref={textareaRef}
              className="input-field"
              rows={1}
              placeholder="输入消息..."
              value={input}
              onChange={handleInput}
              onKeyDown={handleKeyDown}
            />
            <button
              className="send-btn"
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
            >
              发送
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
