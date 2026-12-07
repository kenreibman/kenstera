/** True when the text looks like an email address or a phone number we can call. */
export function isReachable(value: string): boolean {
  const text = value.trim()
  if (text.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)
  const digits = text.replace(/\D/g, '')
  return digits.length >= 10 && digits.length <= 15
}
