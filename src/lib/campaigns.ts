import type { SmsCampaign } from '../store/types'
import { formatDate } from './dates'
import { tr, trData } from './locale'

/**
 * SMS history is stored in English, with no language baked in, so records stay readable when the
 * admin switches language. These turn the stored text into the reader's language at display time.
 */
export function campaignTitle(c: Pick<SmsCampaign, 'title'>): string {
  const notice = /^Notice: (.+)$/.exec(c.title)
  return notice ? tr('Notice: {title}', { title: notice[1] }) : trData(c.title)
}

export function campaignAudience(c: Pick<SmsCampaign, 'audience'>): string {
  const selected = /^(\d+) selected students$/.exec(c.audience)
  if (selected) return tr('{n} selected students', { n: Number(selected[1]) })
  const absent = /^(\d+) guardian\(s\) · (.+)$/.exec(c.audience)
  if (absent) {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(absent[2]) ? formatDate(absent[2]) : absent[2]
    return tr('{n} guardian(s) · {date}', { n: Number(absent[1]), date })
  }
  return trData(c.audience)
}
