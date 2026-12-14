'use client'

import { useEffect, useRef } from 'react'
import { useAuth } from '@/contexts/auth-context'
import { useRouter } from 'next/navigation'
import { LoadingState } from '@/components/ui/loading-state'
import {
  clearPostLoginPath,
  rememberPostLoginPath,
} from '@/lib/post-login-redirect'

interface ProtectedRouteProps {
  children: React.ReactNode
  redirectTo?: string
  loadingMessage?: string
  /**
   * Bring a signed-out visitor back to this page once they have signed in,
   * instead of their role's home. For pages people arrive at from a link in
   * an email.
   */
  rememberPath?: boolean
}

export function ProtectedRoute({
  children,
  redirectTo = '/auth',
  loadingMessage = 'Loading...',
  rememberPath = false,
}: ProtectedRouteProps) {
  const { isAuthenticated, loading } = useAuth()
  const router = useRouter()

  // Only a visitor who ARRIVED signed out is brought back. Someone who logs
  // out while on the page is leaving it: remembering that would land whoever
  // signs in next in this tab on the page the last person was reading.
  const wasSignedIn = useRef(false)

  useEffect(() => {
    if (loading) return
    if (!isAuthenticated) {
      if (rememberPath && !wasSignedIn.current) rememberPostLoginPath()
      router.push(redirectTo)
    } else {
      wasSignedIn.current = true
      // Signed in and on a guarded page: any remembered address has done its
      // job (or is stale), so sign-in goes back to the role home next time.
      clearPostLoginPath()
    }
  }, [loading, isAuthenticated, router, redirectTo, rememberPath])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center  ">
        <LoadingState message={loadingMessage} />
      </div>
    )
  }

  if (!isAuthenticated) {
    return null
  }

  return <>{children}</>
}
