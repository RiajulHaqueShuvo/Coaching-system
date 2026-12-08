/**
 * Turns errors from the sign-in service and the database into a sentence people can act on.
 * The database raises errors whose message starts with a stable code (see the migration);
 * Supabase Auth returns its own codes. Returns English, which callers pass to tr().
 */

const DATABASE_CODES: Record<string, string> = {
  not_allowed: "You don't have permission to do this.",
  subscription_expired: 'Your plan has expired. Renew it to make changes; you can still view everything.',
  plan_limit: "Your plan's student limit is reached. Upgrade to admit more students.",
  insufficient_credits: 'Not enough SMS credits. Buy more to send this message.',
  invalid_txn_id: 'Enter the transaction ID from the bKash or Nagad message (8–12 letters and numbers).',
  duplicate_txn_id: 'This transaction ID is already recorded.',
  trial_in_use: 'You already have a center on a free trial. Subscribe to it before adding another.',
  too_many_centers: 'You can own at most 5 centers.',
  too_many_invitations: 'You can send at most 20 invitations a day. Try again tomorrow.',
  invitation_invalid: 'This invitation link is invalid, already used or expired. Ask for a new one.',
  invitation_wrong_email: 'This invitation was sent to a different email address. Sign in with that email to accept it.',
  student_not_found: 'Student not found.',
  invalid_amount: 'Enter an amount greater than zero.',
  no_recipients: 'None of the selected students has a guardian phone number.',
  empty_message: 'Write a message first.',
}

const AUTH_CODES: Record<string, string> = {
  invalid_credentials: 'Wrong email or password.',
  email_not_confirmed: 'Please confirm your email first. Check your inbox for the link.',
  user_already_exists: 'An account with this email already exists. Sign in instead.',
  email_exists: 'An account with this email already exists. Sign in instead.',
  weak_password: 'Choose a stronger password: at least 8 characters, with letters and numbers.',
  same_password: 'Your new password must be different from the old one.',
  over_email_send_rate_limit: 'Too many emails sent. Please wait a few minutes and try again.',
  over_request_rate_limit: 'Too many attempts. Please wait a few minutes and try again.',
  captcha_failed: 'The security check failed. Please try again.',
}

export const GENERIC_ERROR = 'Something went wrong. Please try again.'

interface ErrorLike { message?: unknown; code?: unknown; status?: unknown; name?: unknown }

export function friendlyError(error: unknown): string {
  const e = (typeof error === 'object' && error !== null ? error : { message: error }) as ErrorLike
  const message = typeof e.message === 'string' ? e.message : ''
  const code = typeof e.code === 'string' ? e.code : ''

  if (AUTH_CODES[code]) return AUTH_CODES[code]
  // Database errors: the message starts with the code, sometimes followed by ": details".
  const dbCode = message.match(/^([a-z_]+)\b/)?.[1]
  if (dbCode && DATABASE_CODES[dbCode]) return DATABASE_CODES[dbCode]

  // Older Supabase Auth versions send only a message.
  if (/invalid login credentials/i.test(message)) return AUTH_CODES.invalid_credentials
  if (/email not confirmed/i.test(message)) return AUTH_CODES.email_not_confirmed
  if (/already (registered|exists)/i.test(message)) return AUTH_CODES.user_already_exists
  if (/password should/i.test(message)) return AUTH_CODES.weak_password
  if (e.status === 429 || /rate limit/i.test(message)) return AUTH_CODES.over_request_rate_limit
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(message) || e.name === 'AuthRetryableFetchError') {
    return "Can't reach the server. Check your internet connection and try again."
  }
  // A database check failed: a field too long or in the wrong format.
  if (code === '23514') return 'Some details are too long or in the wrong format.'
  return GENERIC_ERROR
}
