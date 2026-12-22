import type { SeverityLevel } from '@sentry/nextjs';
import { BusinessError } from '@shared/error/business-error';

/** There are no recent chats and no existing personal context to generate a suggestion from. */
export class PersonalContextNoSourceError extends BusinessError {
  override readonly logLevel: SeverityLevel = 'info';

  constructor(message = 'No chats and no personal context to generate a personal context from') {
    super(message, 422);
    this.name = 'PersonalContextNoSourceError';
  }
}

/** The generated personal context is still too long after the shortening retry. */
export class PersonalContextTooLongError extends BusinessError {
  constructor(message = 'Generated personal context is too long') {
    super(message, 500);
    this.name = 'PersonalContextTooLongError';
  }
}

/** The model returned an empty response or stopped before finishing, so the text may be cut off. */
export class PersonalContextInvalidResponseError extends BusinessError {
  constructor(message = 'Generated personal context is empty or incomplete') {
    super(message, 500);
    this.name = 'PersonalContextInvalidResponseError';
  }
}
