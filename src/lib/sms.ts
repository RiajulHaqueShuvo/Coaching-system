/**
 * How many SMS parts a message costs. Carrier rules: plain GSM-7 text fits 160 characters
 * (153 per part once split); anything else (Bangla, curly quotes, em dashes) is sent as
 * Unicode, which fits 70 (67 per part). One part = one credit per recipient.
 */
export function smsParts(text: string) {
  const unicode = /[^\x00-\x7F]/.test(text)
  const single = unicode ? 70 : 160
  const multi = unicode ? 67 : 153
  const parts = text.length === 0 ? 0 : text.length <= single ? 1 : Math.ceil(text.length / multi)
  return { unicode, parts, limit: parts <= 1 ? single : parts * multi }
}

/** Credits needed to send `text` to `recipients` people. */
export function smsCredits(text: string, recipients: number): number {
  return smsParts(text).parts * recipients
}
