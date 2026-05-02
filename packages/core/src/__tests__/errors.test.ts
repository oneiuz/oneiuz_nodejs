import { describe, it, expect } from 'vitest';
import { SdkError, HttpError, ValidationError } from '../errors.js';

describe('SdkError', () => {
  it('is an instance of Error', () => {
    const err = new SdkError('something went wrong', 'SDK_ERROR');
    expect(err).toBeInstanceOf(Error);
  });

  it('sets message and code correctly', () => {
    const err = new SdkError('test message', 'MY_CODE');
    expect(err.message).toBe('test message');
    expect(err.code).toBe('MY_CODE');
  });

  it('has name "SdkError"', () => {
    expect(new SdkError('x', 'y').name).toBe('SdkError');
  });

  it('is an instanceof SdkError after creation', () => {
    const err = new SdkError('x', 'y');
    expect(err).toBeInstanceOf(SdkError);
  });
});

describe('HttpError', () => {
  const params = {
    message: 'Not Found',
    status: 404,
    body: { error: 'not_found' },
    method: 'GET',
    url: 'https://api.example.com/tx/1',
  };

  it('is an instance of SdkError and Error', () => {
    const err = new HttpError(params);
    expect(err).toBeInstanceOf(SdkError);
    expect(err).toBeInstanceOf(Error);
  });

  it('carries the correct status', () => {
    expect(new HttpError(params).status).toBe(404);
  });

  it('carries the response body', () => {
    expect(new HttpError(params).body).toEqual({ error: 'not_found' });
  });

  it('carries method and url', () => {
    const err = new HttpError(params);
    expect(err.method).toBe('GET');
    expect(err.url).toBe('https://api.example.com/tx/1');
  });

  it('has code "HTTP_ERROR"', () => {
    expect(new HttpError(params).code).toBe('HTTP_ERROR');
  });

  it('has name "HttpError"', () => {
    expect(new HttpError(params).name).toBe('HttpError');
  });
});

describe('ValidationError', () => {
  it('is an instance of SdkError and Error', () => {
    const err = new ValidationError('bad input', ['amount', 'currency']);
    expect(err).toBeInstanceOf(SdkError);
    expect(err).toBeInstanceOf(Error);
  });

  it('carries the fields array', () => {
    const err = new ValidationError('invalid', ['amount']);
    expect(err.fields).toEqual(['amount']);
  });

  it('has code "VALIDATION_ERROR"', () => {
    expect(new ValidationError('x', []).code).toBe('VALIDATION_ERROR');
  });

  it('has name "ValidationError"', () => {
    expect(new ValidationError('x', []).name).toBe('ValidationError');
  });

  it('allows empty fields array', () => {
    const err = new ValidationError('generic error', []);
    expect(err.fields).toHaveLength(0);
  });
});
