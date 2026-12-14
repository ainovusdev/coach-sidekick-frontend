/**
 * Where to send someone after they sign in, when a link brought them to a
 * page they had to sign in for (the "review this session" email, for one).
 *
 * A guarded page that opts in (`<ProtectedRoute rememberPath>`) records its own
 * address before bouncing a signed-out visitor to /auth. Sign-in reads it with
 * `peekPostLoginPath` — it only peeks, because two places route after sign-in
 * (the auth context and the /auth page) and they must agree. The destination's
 * guard clears it once the person is in.
 *
 * Per tab (sessionStorage), and only ever a path inside this app.
 */
const KEY = 'post_login_path'

/** A same-origin, app-relative path that is not the sign-in page itself. */
export function isSafePostLoginPath(path: unknown): path is string {
  if (typeof path !== 'string' || path.length === 0 || path.length > 2000) {
    return false
  }
  // "/x" only: "//host" and "/\host" are other origins to a browser.
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
    return false
  }
  return (
    path !== '/auth' && !path.startsWith('/auth/') && !/^\/auth[?#]/.test(path)
  )
}

export function rememberPostLoginPath(path?: string): void {
  if (typeof window === 'undefined') return
  const target =
    path ??
    window.location.pathname + window.location.search + window.location.hash
  if (!isSafePostLoginPath(target)) return
  try {
    sessionStorage.setItem(KEY, target)
  } catch {
    /* storage unavailable: sign-in falls back to the role home */
  }
}

export function peekPostLoginPath(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const stored = sessionStorage.getItem(KEY)
    return isSafePostLoginPath(stored) ? stored : null
  } catch {
    return null
  }
}

export function clearPostLoginPath(): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* nothing to clear */
  }
}
