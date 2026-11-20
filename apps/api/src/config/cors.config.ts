import type { FastifyCorsOptions } from '@fastify/cors';

/**
 * Methods the web app sends cross-origin. @fastify/cors allows only GET, HEAD and POST unless
 * told otherwise, which would fail every browser PATCH/PUT/DELETE at the preflight.
 */
export const CORS_METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

/** CORS for the comma-separated `CORS_ORIGIN` list, with credentials. */
export function buildCorsOptions(corsOrigin: string): FastifyCorsOptions {
  return {
    origin: corsOrigin.split(',').map((origin) => origin.trim()),
    credentials: true,
    methods: CORS_METHODS,
  };
}
