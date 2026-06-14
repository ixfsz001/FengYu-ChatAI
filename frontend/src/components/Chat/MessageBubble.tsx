import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import hljs from 'highlight.js';
import 'highlight.js/styles/atom-one-dark.css';

interface MessageBubbleProps {
  role: 'user' | 'assistant';
  content: string;
}

function CodeBlock({ language, value }: { language: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const highlighted = language && hljs.getLanguage(language)
    ? hljs.highlight(value, { language }).value
    : hljs.highlightAuto(value).value;

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="code-block-wrapper">
      <div className="code-block-header">
        <span>{language || 'code'}</span>
        <button className="code-copy-btn" onClick={handleCopy}>
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre className="code-block-pre">
        <code dangerouslySetInnerHTML={{ __html: highlighted }} />
      </pre>
    </div>
  );
}

// Insert zero-width spaces between CJK chars and markdown bold/italic markers
// so the parser recognizes them as word boundaries
function fixCJKMarkdown(text: string): string {
  const CJK = '一-鿿㐀-䶿豈-﫿　-〿＀-￯';
  return text
    .replace(new RegExp(`([${CJK}])(\\*\\*?)`, 'g'), '$1​$2')
    .replace(new RegExp(`(\\*\\*?)([${CJK}])`, 'g'), '$1​$2');
}

export default function MessageBubble({ role, content }: MessageBubbleProps) {
  const isUser = role === 'user';

  return (
    <div className={`message-row${isUser ? ' user' : ' assistant'}`}>
      <div className={`message-bubble${isUser ? ' user-bubble' : ' assistant-bubble'}`}>
        {isUser ? (
          content
        ) : (
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              code({ className, children, ...props }) {
                const match = /language-(\w+)/.exec(className || '');
                const str = String(children).replace(/\n$/, '');
                if (match) {
                  return <CodeBlock language={match[1]} value={str} />;
                }
                if (str.includes('\n')) {
                  return <CodeBlock language="" value={str} />;
                }
                return (
                  <code className={className} {...props}>
                    {children}
                  </code>
                );
              },
            }}
          >
            {fixCJKMarkdown(content)}
          </ReactMarkdown>
        )}
      </div>
    </div>
  );
}
