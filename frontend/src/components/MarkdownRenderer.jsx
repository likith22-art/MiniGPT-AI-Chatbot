import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Check, Copy, Terminal } from 'lucide-react';

function CodeBlock({ language, code, isDark }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="my-3.5 rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#0f172a] dark:bg-[#090f1a]">
      <div className="flex items-center justify-between px-4 py-2 bg-[#1e293b] dark:bg-[#131d2e] border-b border-white/10 text-xs text-slate-300">
        <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider text-[11px]">
          <Terminal className="w-3.5 h-3.5 text-[#22D3EE]" />
          {language || 'code'}
        </span>
        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/12 text-slate-200 transition-colors font-medium"
          title="Copy code"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#22D3EE]" />
              <span className="text-[#22D3EE]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto text-[13px]">
        <SyntaxHighlighter
          language={language || 'text'}
          style={isDark ? oneDark : oneLight}
          PreTag="div"
          customStyle={{
            margin: 0,
            padding: '0.95rem 1.1rem',
            background: isDark ? '#090f1a' : '#f8fafc',
            fontSize: '0.84rem',
            lineHeight: 1.6,
            fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
          }}
          codeTagProps={{
            style: {
              fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
            },
          }}
        >
          {code}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}

export default function MarkdownRenderer({ content, isDark = true, isStreaming = false }) {
  return (
    <div className={`markdown-body ${isStreaming ? 'streaming-cursor' : ''}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        // Safe rendering: skip raw HTML injection by default (react-markdown never renders raw HTML without rehype-raw)
        skipHtml={true}
        components={{
          a({ href, children, ...props }) {
            // Only allow safe web/mail protocols
            const safeHref =
              href && /^(https?:\/\/|mailto:|#)/i.test(href) ? href : undefined;
            if (!safeHref) {
              return <span>{children}</span>;
            }
            return (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer nofollow"
                {...props}
              >
                {children}
              </a>
            );
          },
          pre({ children }) {
            // In react-markdown v9, fenced/indented code blocks always wrap a <code> child inside <pre>
            const codeChild = React.Children.toArray(children)[0];
            if (React.isValidElement(codeChild)) {
              const className = codeChild.props?.className || '';
              const match = /language-([\w+-]+)/.exec(className);
              const text = String(codeChild.props?.children || '').replace(/\n$/, '');
              return (
                <CodeBlock
                  language={match ? match[1] : 'code'}
                  code={text}
                  isDark={isDark}
                />
              );
            }
            return <pre>{children}</pre>;
          },
          code({ className, children, ...props }) {
            return (
              <code className={className} {...props}>
                {children}
              </code>
            );
          },
          table({ children }) {
            return (
              <div className="overflow-x-auto my-3">
                <table>{children}</table>
              </div>
            );
          },
        }}
      >
        {content || ''}
      </ReactMarkdown>
    </div>
  );
}
