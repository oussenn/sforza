import { Fragment, type ReactNode } from 'react'
import { InlineText, RichText } from '@/lib/markdown'
import type { Lang, Section } from '@shared/types'
import { LinkedText, MaybeLink, Photo, contactHref, dateRange, joinMeta, sectionTitle, visibleItems, visibleSections, type TemplateProps } from './shared'

/**
 * Classic: a Times-style serif CV. The header has the name and headline on the left, the contacts stacked one per
 * line in the middle and a round photo on the right. Bold headings over a thin rule; each entry has the company
 * (or school) in bold with the dates in italics on the right, and the role (or degree) with its place in italics
 * below. Skill groups and languages lead with a bold label: "Python: …", "English | IELTS C2".
 */
export default function Classic({ content, style, photo, lang }: TemplateProps) {
  const { personal } = content
  const contacts = personal.contacts.filter((c) => c.value)
  const withPhoto = style.showPhoto && !!photo
  return (
    <div className="cl">
      <header className="cl-header" data-block="">
        <div className="cl-id">
          <h1 className="cl-name">{personal.name}</h1>
          {personal.headline && <div className="cl-headline">{personal.headline}</div>}
        </div>
        {contacts.length > 0 && (
          <ul className="cl-contacts">
            {contacts.map((c) => (
              <li key={c.id}>
                <MaybeLink href={contactHref(c)}>{c.value}</MaybeLink>
              </li>
            ))}
          </ul>
        )}
        {withPhoto && <Photo src={photo} className="cl-photo" />}
      </header>
      {visibleSections(content).map((section) => (
        <ClSection key={section.id} section={section} lang={lang} />
      ))}
    </div>
  )
}

/** German CVs read "04/2024 bis heute", as in the original; other languages keep the dash. */
const dates = (item: { start?: string; end?: string; current?: boolean }, lang: Lang) => {
  const d = dateRange(item, lang)
  return lang === 'de' ? d.replace(' – ', ' bis ') : d
}

function ClSection({ section, lang }: { section: Section; lang: Lang }) {
  const title = sectionTitle(section, lang)
  const showTitle = section.type !== 'summary' || section.showTitle !== false
  return (
    <section className={`cl-section cl-sec-${section.type}`}>
      {showTitle && (
        <h2 className="cl-heading" data-block="" data-keep="" data-heading="">
          {title}
        </h2>
      )}
      <ClBody section={section} lang={lang} />
    </section>
  )
}

function Entry(props: { title: ReactNode; right?: string; sub?: ReactNode; description?: string }) {
  const { title, right, sub, description } = props
  const hasDesc = !!description?.trim()
  return (
    <div className="cl-entry" data-entry="">
      <div className="cl-head" data-block="" {...(hasDesc ? { 'data-keep': '' } : {})}>
        <div className="cl-row">
          <strong className="cl-title">{title}</strong>
          {right && <em>{right}</em>}
        </div>
        {sub && <div className="cl-sub">{sub}</div>}
      </div>
      {hasDesc && <RichText text={description!} className="cl-desc" />}
    </div>
  )
}

function ClBody({ section, lang }: { section: Section; lang: Lang }) {
  switch (section.type) {
    case 'summary':
      return <RichText text={section.text} className="cl-summary" />
    case 'experience':
      return (
        <div className="cl-entries">
          {visibleItems(section).map((it) => (
            <Entry
              key={it.id}
              title={<LinkedText text={it.company} href={it.url} />}
              right={dates(it, lang)}
              sub={joinMeta(it.position, it.location) || undefined}
              description={it.description}
            />
          ))}
        </div>
      )
    case 'education':
      return (
        <div className="cl-entries">
          {visibleItems(section).map((it) => (
            <Entry
              key={it.id}
              title={<LinkedText text={it.school} href={it.url} />}
              right={dates(it, lang)}
              sub={joinMeta(it.degree, it.location) || undefined}
              description={it.description}
            />
          ))}
        </div>
      )
    case 'custom':
      return (
        <div className="cl-entries">
          {visibleItems(section).map((it) => (
            <Entry
              key={it.id}
              title={<LinkedText text={it.title} href={it.url} />}
              right={dates(it, lang)}
              sub={joinMeta(it.subtitle, it.location) || undefined}
              description={it.description}
            />
          ))}
        </div>
      )
    case 'projects':
      return (
        <div className="cl-entries">
          {visibleItems(section).map((it) => (
            <Entry
              key={it.id}
              title={<LinkedText text={it.name} href={it.url} />}
              right={dates(it, lang)}
              sub={it.subtitle || undefined}
              description={it.description}
            />
          ))}
        </div>
      )
    case 'certifications':
      return (
        <div className="cl-lines">
          {visibleItems(section).map((it) => (
            <div key={it.id} className="cl-row cl-line" data-block="">
              <span>
                <strong>
                  <LinkedText text={it.name} href={it.url} />
                </strong>
                {it.issuer && <> | {it.issuer}</>}
              </span>
              {it.date && <em>{it.date}</em>}
            </div>
          ))}
        </div>
      )
    case 'skills':
      return (
        <div className="cl-lines">
          {visibleItems(section).map((it) => (
            <div key={it.id} className="cl-line" data-block="">
              <strong>{it.name}</strong>
              {it.details && (
                <>
                  {': '}
                  <InlineText text={it.details} />
                </>
              )}
            </div>
          ))}
        </div>
      )
    case 'languages':
      return (
        <p className="cl-langs" data-block="">
          {visibleItems(section).map((it, i) => (
            <Fragment key={it.id}>
              {i > 0 && ' | '}
              <strong>{it.name}</strong>
              {it.level && ` | ${it.level}`}
            </Fragment>
          ))}
        </p>
      )
  }
}
