import { memo, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { visit } from 'unist-util-visit'
import { ArrowUpRight } from 'lucide-react'
import { CodeBlock } from '../../components/ui/code'

const BLOCK_TAGS = new Set(['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'td', 'th', 'blockquote'])

/** Adds dir="auto" to every block, so bidi resolves per block instead of per message. */
function rehypeBlockDirection() {
  return (tree: unknown) => {
    visit(tree as never, 'element', (node: any) => {
      if (BLOCK_TAGS.has(node.tagName)) {
        node.properties = { ...(node.properties ?? {}), dir: 'auto' }
      }
    })
  }
}

function toText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(toText).join('')
  if (typeof node === 'object' && 'props' in (node as any)) return toText((node as any).props?.children)
  return ''
}

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="chat-prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeBlockDirection]}
        skipHtml
        disallowedElements={['img', 'script', 'style', 'iframe', 'object', 'embed', 'video', 'audio']}
        unwrapDisallowed
        components={{
          a: ({ children, href }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
              <ArrowUpRight aria-hidden className="ms-0.5 inline h-3 w-3 align-baseline" />
            </a>
          ),
          pre: ({ children }) => <CodeBlock text={toText(children).replace(/\n$/, '')} label="code" />,
          code: ({ children, className }) => {
            const isBlock = Boolean(className?.includes('language-'))
            if (isBlock) return <code dir="ltr">{children}</code>
            return (
              <code dir="ltr" className="whitespace-nowrap">
                {children}
              </code>
            )
          },
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table>{children}</table>
            </div>
          ),
          input: ({ checked, ...props }) => <input type="checkbox" checked={Boolean(checked)} readOnly {...props} />,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
})
