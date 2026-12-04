import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../../src/i18n'
import {
  isDraftOutput,
  resultSummary,
  runningTitle,
  toolRisk,
  toolSummary,
  toolTitle,
} from '../../src/lib/summarize-tool'
import type { FormatPrefs } from '../../src/lib/format'
import { formatDateShort, formatInteger } from '../../src/lib/format'

const prefs: FormatPrefs = { lang: 'en', calendar: 'gregory', digits: 'latn' }
const format = {
  dateShort: (value: string | number | Date) => formatDateShort(value, prefs),
  integer: (value: number) => formatInteger(value, prefs),
} as never

describe('summarize-tool', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('titles known and unknown tools', () => {
    const t = i18n.getFixedT('en')
    expect(toolTitle('search_messages', t)).toBe('Mail search')
    expect(toolTitle('custom_tool', t)).toBe('Used custom_tool')
  })

  it('uses running titles by tool family', () => {
    const t = i18n.getFixedT('en')
    expect(runningTitle('search_messages', t)).toBe('Searching mail…')
    expect(runningTitle('delete_messages', t)).toBe('Moving to Deleted Items…')
    expect(runningTitle('create_reply_draft', t)).toBe('Writing draft…')
    expect(runningTitle('unknown', t)).toBe('Working…')
  })

  it('builds plain-language argument summaries', () => {
    const t = i18n.getFixedT('en')
    expect(
      toolSummary(
        'list_messages',
        { folder: 'Inbox', unread_only: true, query: 'invoice' },
        t,
        format,
      ),
    ).toBe('Inbox · unread · “invoice”')
    expect(toolSummary('delete_messages', { handles: ['m_1', 'm_2'] }, t, format)).toBe('2 messages')
    expect(toolSummary('create_event', { subject: 'Budget review' }, t, format)).toBe('Budget review')
  })

  it('summarizes results', () => {
    const t = i18n.getFixedT('en')
    expect(resultSummary('search_messages', { items: [1, 2, 3], total: 3 }, t, format)).toBe('3 messages')
    expect(resultSummary('delete_messages', { changed: 3, failed: 0 }, t, format)).toBe('3 changed, 0 failed')
    expect(resultSummary('list_events', { items: [1], total: 1 }, t, format)).toBe('1 events')
  })

  it('classifies risk and drafts', () => {
    expect(toolRisk('get_message')).toBe('read')
    expect(toolRisk('mark_read')).toBe('write')
    expect(toolRisk('delete_messages')).toBe('destructive')
    expect(isDraftOutput('create_reply_draft', { saved_at: '2026-12-03', body: 'Hello' })).toBe(true)
    expect(isDraftOutput('search_messages', { items: [] })).toBe(false)
  })
})
