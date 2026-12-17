// Rules for a new account password, based on Google's guidance
// (https://support.google.com/accounts/answer/32040). The backend applies the same rules
// with the same messages in Backend/.../security/PasswordPolicy.java; change both together.
// Both test suites read Backend/src/test/resources/password-policy-cases.json.

export const MIN_LENGTH = 12
// BCrypt reads at most 72 bytes. Only ASCII is allowed, so that is also 72 characters.
export const MAX_BYTES = 72
// A long passphrase is strong without mixing character types.
export const PASSPHRASE_LENGTH = 20
const PATTERN_RUN = 4

const COMMON_WORDS = [
  'password', 'passwd', 'letmein', 'welcome', 'qwerty', 'iloveyou', 'changeme',
  'login', 'monkey', 'dragon', 'sunshine', 'football', 'cricket', 'tournament',
]
const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'qazwsxedcrfvtgbyhnujmikolp', '1qaz2wsx3edc4rfv5tgb']

export const messages = {
  empty: 'Enter a password.',
  short: `Use at least ${MIN_LENGTH} characters.`,
  long: `Use at most ${MAX_BYTES} characters.`,
  ascii: 'Use only standard letters, numbers, spaces and symbols (no accented letters or emoji).',
  spaces: 'Do not start or end the password with a space.',
  mix: `Mix at least three of: lowercase, uppercase, numbers and symbols, or use ${PASSPHRASE_LENGTH} or more characters.`,
  email: 'Do not include your email name.',
  common: 'Avoid common words such as password, letmein or qwerty.',
  pattern: 'Avoid sequences such as abcd or 1234 and repeats such as aaaa.',
}

export function characterTypes(password) {
  return [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((pattern) => pattern.test(password)).length
}

// Returns every rule the password breaks, in the backend's order; an empty list means it is acceptable.
export function passwordProblems(password, email = '') {
  if (!password) return [messages.empty]
  const problems = []
  if (password.length < MIN_LENGTH) problems.push(messages.short)
  if (new TextEncoder().encode(password).length > MAX_BYTES) problems.push(messages.long)
  if (!/^[\x20-\x7e]*$/.test(password)) problems.push(messages.ascii)
  if (password.startsWith(' ') || password.endsWith(' ')) problems.push(messages.spaces)
  if (characterTypes(password) < 3 && password.length < PASSPHRASE_LENGTH) problems.push(messages.mix)
  const lower = password.toLowerCase()
  const name = email.trim().toLowerCase().split('@')[0]
  if (name.length >= 3 && lower.includes(name)) problems.push(messages.email)
  if (containsCommonWord(lower)) problems.push(messages.common)
  if (hasPattern(lower)) problems.push(messages.pattern)
  return problems
}

// For the strength meter: 0 = rejected, 1 = acceptable, 2 = good, 3 = strong.
export function passwordStrength(password, email = '') {
  if (passwordProblems(password, email).length) return 0
  const types = characterTypes(password)
  if (password.length >= PASSPHRASE_LENGTH || (password.length >= 16 && types >= 3)) return 3
  if (password.length >= 14 || types === 4) return 2
  return 1
}

// Catches simple substitutions such as p@ssw0rd and l3tm3in.
function containsCommonWord(lower) {
  const base = lower.replace(/[@4]/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
    .replace(/[$5]/g, 's').replace(/7/g, 't')
  const withI = base.replace(/[1!]/g, 'i')
  const withL = base.replace(/[1!]/g, 'l')
  return COMMON_WORDS.some((word) => withI.includes(word) || withL.includes(word))
}

function hasPattern(lower) {
  for (let start = 0; start + PATTERN_RUN <= lower.length; start++) {
    const window = lower.slice(start, start + PATTERN_RUN)
    const reversed = [...window].reverse().join('')
    if (isRepeat(window) || isStep(window, 1) || isStep(window, -1)) return true
    if (KEYBOARD_ROWS.some((row) => row.includes(window) || row.includes(reversed))) return true
  }
  return false
}

const isRepeat = (window) => [...window].every((char) => char === window[0])

// True for runs such as abcd, 1234, dcba or 4321 (letters and digits only).
function isStep(window, step) {
  for (let i = 0; i < window.length; i++) {
    if (!/[a-z0-9]/.test(window[i])) return false
    if (i > 0 && window.charCodeAt(i) - window.charCodeAt(i - 1) !== step) return false
  }
  return true
}
