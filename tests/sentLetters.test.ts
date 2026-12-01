import { describe, expect, it } from 'vitest'
import type { Application, CoverLetter } from '@shared/types'
import { newApplication, sentLetterState, trackSentLetters } from '@shared/utils'

const L = (body: string): CoverLetter => ({ subject: 'S', recipient: 'R', body, date: '2026-12-01', notes: '', updatedAt: '' })
const card = (stage: Application['stage'], letters: Application['letters'], extra: Partial<Application> = {}): Application => ({
  ...newApplication({ title: 'Job', company: 'Co', stage }, '2026-11-27T10:00:00Z'),
  id: 'app_1',
  letters,
  ...extra,
})

describe('sent letters', () => {
  it('copies the letters when a card is first sent', () => {
    const draft = card('draft', { de: L('Hallo') })
    const sent = trackSentLetters(draft, { ...draft, stage: 'applied', appliedOn: '2026-11-27' }, '2026-11-27T12:00:00Z')
    expect(sent.sentLetters?.de).toEqual({ subject: 'S', recipient: 'R', body: 'Hallo', at: '2026-11-27' })
    expect(sent.letterLog).toBeUndefined()
    expect(sentLetterState(sent, 'de')).toBe('sent')
  })

  it('keeps the sent text and logs a later edit, an added and a removed letter', () => {
    const sent = trackSentLetters(card('draft', { de: L('Hallo') }), card('applied', { de: L('Hallo') }), '2026-11-27T12:00:00Z')
    const edited = trackSentLetters(sent, { ...sent, letters: { de: L('Neu'), en: L('Hi') } }, '2026-12-01T16:21:00Z')
    expect(edited.sentLetters?.de?.body).toBe('Hallo')
    expect(edited.letterLog).toEqual([
      { lang: 'de', at: '2026-12-01T16:21:00Z', what: 'edited' },
      { lang: 'en', at: '2026-12-01T16:21:00Z', what: 'added' },
    ])
    expect(sentLetterState(edited, 'de')).toBe('edited')
    expect(sentLetterState(edited, 'en')).toBe('added')
    const back = trackSentLetters(edited, { ...edited, letters: { de: L('Hallo') } }, '2026-12-02T09:00:00Z')
    expect(back.letterLog?.slice(-2)).toEqual([
      { lang: 'de', at: '2026-12-02T09:00:00Z', what: 'restored' },
      { lang: 'en', at: '2026-12-02T09:00:00Z', what: 'removed' },
    ])
    expect(sentLetterState(back, 'de')).toBe('sent')
  })

  it('takes the stored letters of a card sent before tracking existed, not the incoming change', () => {
    const old = card('applied', { de: L('Original') }, { appliedOn: '2026-11-27' })
    const out = trackSentLetters(old, { ...old, letters: { de: L('Overwritten') } }, '2026-12-01T16:21:00Z')
    expect(out.sentLetters?.de?.body).toBe('Original')
    expect(out.letterLog?.[0].what).toBe('edited')
  })

  it('ignores a client that sends its own copy or log', () => {
    const sent = trackSentLetters(card('draft', { de: L('Hallo') }), card('applied', { de: L('Hallo') }), '2026-11-27T12:00:00Z')
    const forged = { ...sent, sentLetters: { de: { subject: 'S', recipient: 'R', body: 'Fake', at: 'x' } }, letterLog: [] }
    const out = trackSentLetters(sent, forged, '2026-12-01T00:00:00Z')
    expect(out.sentLetters?.de?.body).toBe('Hallo')
  })

  it('leaves unsent cards alone', () => {
    const d = card('draft', { de: L('a') })
    expect(trackSentLetters(d, { ...d, letters: { de: L('b') } }, 'now').sentLetters).toBeUndefined()
    expect(sentLetterState(d, 'de')).toBeNull()
  })
})
