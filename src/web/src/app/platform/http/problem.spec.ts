import { HttpErrorResponse } from '@angular/common/http';
import { toUiProblem } from './problem';

const httpError = (status: number, body: unknown = null) =>
  new HttpErrorResponse({ status, error: body, url: '/api/v1/anything' });

describe('toUiProblem', () => {
  it('maps a connection failure to a retryable network problem', () => {
    const problem = toUiProblem(httpError(0));
    expect(problem.kind).toBe('network');
    expect(problem.retryable).toBe(true);
    expect(problem.title.length).toBeGreaterThan(0);
  });

  it('maps 400 with an errors object to field-level validation messages', () => {
    const problem = toUiProblem(
      httpError(400, {
        title: 'Validation failed',
        status: 400,
        errors: { title: ['Title must be between 1 and 200 characters.'] },
        traceId: '00-abc',
      }),
    );
    expect(problem.kind).toBe('validation');
    expect(problem.retryable).toBe(false);
    expect(problem.fieldErrors).toEqual({
      title: ['Title must be between 1 and 200 characters.'],
    });
  });

  it('never carries a traceId or raw technical payload', () => {
    const problem = toUiProblem(httpError(400, { title: 'Validation failed', traceId: '00-x' }));
    expect(JSON.stringify(problem)).not.toContain('traceId');
    expect(JSON.stringify(problem)).not.toContain('00-x');
  });

  it('maps 401 to a session-ended problem', () => {
    const problem = toUiProblem(httpError(401));
    expect(problem.kind).toBe('auth');
    expect(problem.retryable).toBe(false);
  });

  it('maps 403 to a plain-language refusal, keeping the platform title when present', () => {
    const problem = toUiProblem(httpError(403, { title: 'Only the author can edit a comment.' }));
    expect(problem.kind).toBe('forbidden');
    expect(problem.title).toBe('Only the author can edit a comment.');
  });

  it('maps 404 to not-found without revealing whether the item exists', () => {
    const problem = toUiProblem(httpError(404));
    expect(problem.kind).toBe('not-found');
    expect(problem.title.toLowerCase()).not.toContain('exist');
  });

  it('maps 409 to conflict and 5xx to a retryable server problem', () => {
    expect(toUiProblem(httpError(409)).kind).toBe('conflict');
    const server = toUiProblem(httpError(503));
    expect(server.kind).toBe('server');
    expect(server.retryable).toBe(true);
  });

  it('maps unknown failures to a retryable problem with safe copy', () => {
    const problem = toUiProblem(new Error('boom with internals'));
    expect(problem.retryable).toBe(true);
    expect(problem.title).not.toContain('boom');
  });
});
