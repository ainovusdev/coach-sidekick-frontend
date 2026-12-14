'use client'

import { useAuth } from '@/contexts/auth-context'
import { AuthForm } from '@/components/auth/auth-form'
import { useRouter } from 'next/navigation'
import { Suspense, useEffect } from 'react'
import { peekPostLoginPath } from '@/lib/post-login-redirect'

export default function AuthPage() {
  const { isAuthenticated, loading, roles } = useAuth()
  const router = useRouter()

  // Redirect already-authenticated users based on role
  useEffect(() => {
    if (isAuthenticated && !loading) {
      const hasAdmin = roles.some(r => ['admin', 'super_admin'].includes(r))
      const hasCoach = roles.includes('coach') || roles.includes('trainee')
      const hasClient = roles.includes('client')
      const isClientOnly = roles.length === 1 && hasClient

      // A link that needed a sign-in first (see post-login-redirect) wins
      // over the role home. signIn() routes to the same place.
      const next = peekPostLoginPath()
      if (next) {
        router.push(next)
      } else if (hasAdmin) {
        router.push('/admin/dashboard')
      } else if (hasCoach) {
        router.push('/')
      } else if (isClientOnly) {
        router.push('/client-portal/dashboard')
      } else if (roles.length === 0) {
        router.push('/sandboxes')
      }
    }
  }, [isAuthenticated, loading, roles, router])

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-app-accent mx-auto"></div>
          <p className="mt-2 text-muted-foreground">Loading...</p>
        </div>
      </div>
    )
  }

  if (isAuthenticated) {
    // Show loading while redirecting
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-app-accent mx-auto"></div>
          <p className="mt-2 text-muted-foreground">Redirecting...</p>
        </div>
      </div>
    )
  }

  // AuthForm reads `?forgot=` / `?email=` via useSearchParams, which Next 15
  // requires to sit under a Suspense boundary for static prerendering.
  return (
    <Suspense fallback={null}>
      <AuthForm />
    </Suspense>
  )
}
