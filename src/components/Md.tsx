// Markdown-lite renderer for explanations: **bold**, *italic*, ~~wrong~~, `code`, {{zh:汉字|hàn zì}}, {{wu:侬|⁶non}}, '- ' bullets,
// line breaks. Inline Chinese with pinyin goes through <Zh>, so the ruby and tone-colour settings apply.
import type { ReactNode } from 'react'
import { Zh } from './Zh'
import { WuText } from './Wu'

const TOKEN = /(\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|`[^`]+`|\{\{zh:[^}]+\}\}|\{\{wu:[^}]+\}\})/g

export function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  text.split(TOKEN).forEach((part, i) => {
    if (!part) return
    if (part.startsWith('**')) out.push(<strong key={i} className="font-bold">{part.slice(2, -2)}</strong>)
    else if (part.startsWith('~~')) out.push(<s key={i} className="text-bad">{part.slice(2, -2)}</s>)
    else if (part.startsWith('{{zh:')) {
      const [zh, py] = part.slice(5, -2).split('|')
      out.push(<Zh key={i} py={py}>{zh!}</Zh>)
    } else if (part.startsWith('{{wu:')) {
      // Shanghainese inline: the characters with their Wiktionary Wugniu (filled and checked by the tools)
      const [wu, rom] = part.slice(5, -2).split('|')
      out.push(<WuText key={i} wu={wu!} rom={rom} />)
    } else if (part.startsWith('`')) out.push(<code key={i} className="rounded bg-paper px-1">{part.slice(1, -1)}</code>)
    else if (part.startsWith('*') && part.length > 2) out.push(<em key={i}>{part.slice(1, -1)}</em>)
    else out.push(part)
  })
  return out
}

export function Md({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div className={className}>
      {text.split(/\n{2,}/).map((para, i) => {
        const lines = para.split('\n')
        // a paragraph made only of "- " lines is a bullet list
        if (lines.every((l) => l.startsWith('- '))) {
          return (
            <ul key={i} className="mb-2 list-disc space-y-1 pl-5 last:mb-0">
              {lines.map((l, j) => (
                <li key={j}>{renderInline(l.slice(2))}</li>
              ))}
            </ul>
          )
        }
        return (
          <p key={i} className="mb-2 last:mb-0">
            {lines.flatMap((line, j) => (j ? [<br key={`b${j}`} />, ...renderInline(line)] : renderInline(line)))}
          </p>
        )
      })}
    </div>
  )
}
