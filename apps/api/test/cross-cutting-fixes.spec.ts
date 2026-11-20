import fastifyCors from '@fastify/cors';
import { type ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { ApiErrorResponse } from '@shareplate/common';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { buildCorsOptions } from '../src/config/cors.config';

const WEB_ORIGIN = 'http://localhost:3300';

describe('CORS preflight', () => {
  async function preflight(method: string, origin = WEB_ORIGIN) {
    const app = Fastify();
    await app.register(fastifyCors, buildCorsOptions(`${WEB_ORIGIN}, https://shareplate.example`));
    app.route({ method: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'], url: '/api/v1/thing', handler: async () => ({}) });
    const response = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/thing',
      headers: {
        origin,
        'access-control-request-method': method,
        'access-control-request-headers': 'authorization,content-type',
      },
    });
    await app.close();
    return response;
  }

  it.each(['GET', 'POST', 'PATCH', 'PUT', 'DELETE'])('allows browser %s requests from the web app', async (method) => {
    const response = await preflight(method);
    expect(response.statusCode).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(WEB_ORIGIN);
    expect(String(response.headers['access-control-allow-methods'])).toContain(method);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('trims each origin in the comma-separated list', async () => {
    const response = await preflight('PATCH', 'https://shareplate.example');
    expect(response.headers['access-control-allow-origin']).toBe('https://shareplate.example');
  });

  it('does not allow other origins', async () => {
    const response = await preflight('PATCH', 'https://evil.example');
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('GlobalExceptionFilter 429 responses', () => {
  function render(exception: unknown) {
    let status = 0;
    let body: ApiErrorResponse | undefined;
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({
          status: (code: number) => {
            status = code;
            return { send: (payload: ApiErrorResponse) => (body = payload) };
          },
        }),
      }),
    } as unknown as ArgumentsHost;
    new GlobalExceptionFilter().catch(exception, host);
    return { status, body: body! };
  }

  it('gives the throttler’s own 429 a friendly generic message', () => {
    const { status, body } = render(new ThrottlerException());
    expect(status).toBe(429);
    expect(body).toMatchObject({
      errorCode: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests, please try again later',
    });
  });

  it('keeps the message of an app-raised 429, such as the handover lockout', () => {
    const { status, body } = render(
      new HttpException(
        { errorCode: 'RATE_LIMIT_EXCEEDED', message: 'Handover confirmation is locked after 5 incorrect codes.' },
        HttpStatus.TOO_MANY_REQUESTS,
      ),
    );
    expect(status).toBe(429);
    expect(body).toMatchObject({
      errorCode: 'RATE_LIMIT_EXCEEDED',
      message: 'Handover confirmation is locked after 5 incorrect codes.',
    });
  });
});
