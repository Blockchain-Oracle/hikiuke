import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * The agent's own words (its closing summary). Plain Markdown only: no raw HTML, links open in a
 * new tab. The text is model output, so it is rendered, never trusted as markup.
 */
export function AgentText({ text }: { text: string }) {
  return (
    <div className="space-y-2.5 text-[14px] leading-6 [&_a]:underline [&_a]:underline-offset-2 [&_li]:ml-4 [&_ol]:list-decimal [&_strong]:font-semibold [&_ul]:list-disc">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
          h1: ({ children }) => <p className="font-semibold">{children}</p>,
          h2: ({ children }) => <p className="font-semibold">{children}</p>,
          h3: ({ children }) => <p className="font-semibold">{children}</p>,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
