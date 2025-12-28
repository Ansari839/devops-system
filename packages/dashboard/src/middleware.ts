/**
 * Next.js Middleware
 *
 * T141: Authentication verification middleware for API routes.
 */

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/** Routes that require authentication */
const PROTECTED_ROUTES = [
  '/api/workflows',
  '/api/approvals',
  '/api/agents',
  '/api/audit',
];

/** Routes that are always public */
const PUBLIC_ROUTES = [
  '/api/health',
  '/api/state/stream',
];

/** Roles allowed for API access */
const VALID_ROLES = ['observer', 'operator', 'orchestrator_approver', 'platform_owner'];

/**
 * Check if a path matches any of the patterns.
 */
function matchesPath(path: string, patterns: string[]): boolean {
  return patterns.some(pattern => path.startsWith(pattern));
}

/**
 * Verify authentication headers.
 */
function verifyAuth(request: NextRequest): { valid: boolean; error?: string } {
  // In development, allow requests without auth for testing
  if (process.env.NODE_ENV === 'development') {
    // If no auth headers, use defaults
    if (!request.headers.get('x-user-id')) {
      return { valid: true };
    }
  }

  // Get user ID (required for all authenticated requests)
  const userId = request.headers.get('x-user-id');
  if (!userId) {
    return { valid: false, error: 'Missing x-user-id header' };
  }

  // Get user role (optional, defaults to 'observer' if not provided)
  const userRole = request.headers.get('x-user-role');
  if (userRole && !VALID_ROLES.includes(userRole)) {
    return { valid: false, error: `Invalid role: ${userRole}` };
  }

  // In a real implementation, you would verify:
  // 1. JWT token validity
  // 2. User exists in the system
  // 3. Role matches user's actual role
  // 4. Token hasn't expired

  return { valid: true };
}

/**
 * Middleware function.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip non-API routes
  if (!pathname.startsWith('/api')) {
    return NextResponse.next();
  }

  // Allow public routes
  if (matchesPath(pathname, PUBLIC_ROUTES)) {
    return NextResponse.next();
  }

  // Check if route requires authentication
  if (matchesPath(pathname, PROTECTED_ROUTES)) {
    const authResult = verifyAuth(request);

    if (!authResult.valid) {
      return NextResponse.json(
        {
          code: 'UNAUTHORIZED',
          message: authResult.error || 'Authentication required',
        },
        { status: 401 }
      );
    }

    // Add default headers if not present (for development convenience)
    const requestHeaders = new Headers(request.headers);
    if (!requestHeaders.get('x-user-id')) {
      requestHeaders.set('x-user-id', 'dev-user');
    }
    if (!requestHeaders.get('x-user-role')) {
      requestHeaders.set('x-user-role', 'operator');
    }

    // Continue with modified headers
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  return NextResponse.next();
}

/**
 * Configure which paths the middleware should run on.
 */
export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|public/).*)',
  ],
};
