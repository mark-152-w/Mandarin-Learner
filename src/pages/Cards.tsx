// The card album: every set with the cards you own (and the shapes of those you don't), and a card's own page.
// Cards come from chests (never rarer than the chest) and from first boss victories; a completed set pays a bonus.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cardById, CARD_COUNT, CARD_SETS, loadCardTexts, useOwnedCards, type CardText } from '../lib/cards'
import { CardFace, RARITY_LABEL } from '../components/CardFace'
import { Md } from '../components/Md'
import { Zh } from '../components/Zh'
import { Bar, Card } from '../components/ui'

export function CardsPage() {
  const owned = useOwnedCards()
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Cards</h1>
      <Card className="space-y-2">
        <p>
          {owned.size} of {CARD_COUNT} collected. Cards come from chests (a chest never holds a card rarer than itself) and from your first victory over each unit's
          guardian. Completing a set pays bonus XP.
        </p>
        <Bar value={owned.size / CARD_COUNT} label="Cards collected" />
      </Card>
      {CARD_SETS.map((s) => {
        const have = s.cards.filter((c) => owned.has(c.id)).length
        return (
          <Card key={s.id} className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-kai text-2xl">
                <Zh py={s.title.py}>{s.title.zh}</Zh>
              </h2>
              <span className="text-sm text-ink-soft">
                {have}/{s.cards.length}
                {have === s.cards.length ? ' · complete' : ` · +${s.bonusXp} XP when complete`}
              </span>
            </div>
            <p className="text-sm text-ink-soft">{s.title.en}</p>
            <ul className="flex flex-wrap gap-2">
              {s.cards.map((c) => (
                <li key={c.id}>
                  {owned.has(c.id) ? (
                    <Link to={`/card/${c.id}`} aria-label={`${c.name.en}, ${RARITY_LABEL[c.rarity]}`}>
                      <CardFace id={c.id} size="sm" />
                    </Link>
                  ) : (
                    <span aria-label={`Not collected yet (${RARITY_LABEL[c.rarity]})`}>
                      <CardFace id={c.id} owned={false} size="sm" />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )
      })}
    </div>
  )
}

export function CardPage() {
  const { id = '' } = useParams()
  const owned = useOwnedCards()
  const found = cardById(id)
  const [text, setText] = useState<CardText | null>(null)
  useEffect(() => {
    if (found) void loadCardTexts(found.set.file).then((m) => setText(m.get(id) ?? null))
  }, [id, found])
  if (!found) return <p>Unknown card.</p>
  const { card: c, set } = found
  const have = owned.has(id)
  return (
    <div className="mx-auto max-w-md space-y-4">
      <Link to="/cards" className="inline-flex min-h-11 items-center text-sm text-red underline">
        All cards
      </Link>
      <div className="flex justify-center">
        <CardFace id={id} owned={have} size="lg" />
      </div>
      <Card className="space-y-2">
        <p className="text-sm text-ink-soft">
          <Zh>{set.title.zh}</Zh> · {RARITY_LABEL[c.rarity]}
        </p>
        {have ? (
          <>
            <h1 className="font-kai text-3xl">
              <Zh py={c.name.py} ruby="always">
                {c.name.zh}
              </Zh>
            </h1>
            <p className="text-lg">{c.name.en}</p>
            {text && <Md text={text.blurb} />}
            {text?.review && <p className="text-xs text-ink-soft">Written for the app; not yet checked by a second reader.</p>}
          </>
        ) : (
          <p>Not collected yet. Open chests and defeat the unit guardians to find it.</p>
        )}
      </Card>
    </div>
  )
}
