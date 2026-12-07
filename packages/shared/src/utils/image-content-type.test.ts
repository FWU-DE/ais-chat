import { describe, expect, it } from 'vitest';

import { getImageContentType } from './image-content-type';

describe('getImageContentType', () => {
  it('normalizes MIME types and common image extensions', () => {
    expect(getImageContentType('IMAGE/PNG')).toBe('image/png');
    expect(getImageContentType('jpg')).toBe('image/jpeg');
    expect(getImageContentType('jpeg')).toBe('image/jpeg');
    expect(getImageContentType('svg')).toBe('image/svg+xml');
    expect(getImageContentType('png')).toBe('image/png');
    expect(getImageContentType('webp')).toBe('image/webp');
    expect(getImageContentType('pdf')).toBe('application/octet-stream');
  });
});
