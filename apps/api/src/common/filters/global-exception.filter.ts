import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { type ApiErrorResponse, ERROR_CODES } from '@shareplate/common';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<{
      status: (code: number) => { send: (payload: ApiErrorResponse) => void };
    }>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let errorCode: string = ERROR_CODES.INTERNAL_SERVER_ERROR;
    let message = 'An unexpected error occurred';
    let details: unknown = undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const response = exception.getResponse();

      const ownMessage =
        typeof response === 'object' && response !== null && 'errorCode' in response;
      // The throttler's own 429 gets a friendly message; app-raised 429s keep theirs
      if (statusCode === HttpStatus.TOO_MANY_REQUESTS && !ownMessage) {
        errorCode = ERROR_CODES.RATE_LIMIT_EXCEEDED;
        message = 'Too many requests, please try again later';
      } else if (typeof response === 'string') {
        message = response;
      } else if (typeof response === 'object' && response !== null) {
        const resObj = response as Record<string, unknown>;
        errorCode =
          (resObj.errorCode as string) ??
          (statusCode === HttpStatus.UNAUTHORIZED
            ? ERROR_CODES.UNAUTHORIZED
            : statusCode === HttpStatus.FORBIDDEN
              ? ERROR_CODES.FORBIDDEN
              : statusCode === HttpStatus.NOT_FOUND
                ? ERROR_CODES.NOT_FOUND
                : ERROR_CODES.VALIDATION_ERROR);
        message = (resObj.message as string) ?? exception.message;
        details = resObj.details;
      }
    }

    const errorPayload: ApiErrorResponse = {
      success: false,
      statusCode,
      errorCode,
      message: Array.isArray(message) ? message.join(', ') : String(message),
      details,
      timestamp: new Date().toISOString(),
    };

    reply.status(statusCode).send(errorPayload);
  }
}
