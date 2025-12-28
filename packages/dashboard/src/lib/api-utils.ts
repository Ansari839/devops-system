/**
 * API Utilities
 *
 * Common utilities for API routes.
 */

import { NextResponse } from 'next/server';

/** API error response */
export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

/**
 * Create a JSON response.
 */
export function jsonResponse<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

/**
 * Create an error response.
 */
export function errorResponse(
  code: string,
  message: string,
  status: number,
  details?: Record<string, unknown>
): NextResponse {
  const error: ApiError = { code, message };
  if (details) {
    error.details = details;
  }
  return NextResponse.json(error, { status });
}

/**
 * Create a 400 Bad Request response.
 */
export function badRequest(message: string, details?: Record<string, unknown>): NextResponse {
  return errorResponse('BAD_REQUEST', message, 400, details);
}

/**
 * Create a 404 Not Found response.
 */
export function notFound(message: string): NextResponse {
  return errorResponse('NOT_FOUND', message, 404);
}

/**
 * Create a 403 Forbidden response.
 */
export function forbidden(message: string): NextResponse {
  return errorResponse('FORBIDDEN', message, 403);
}

/**
 * Create a 500 Internal Server Error response.
 */
export function serverError(message: string): NextResponse {
  return errorResponse('INTERNAL_ERROR', message, 500);
}

/**
 * Get current user ID from request headers.
 * In a real implementation, this would validate authentication tokens.
 */
export function getUserId(request: Request): string {
  const userId = request.headers.get('x-user-id');
  return userId ?? 'system';
}

/**
 * Parse JSON body safely.
 */
export async function parseBody<T>(request: Request): Promise<T | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
