import { describe, expect, it } from 'vitest';

import { getImageContentType, normalizeImageFormat } from './image-content-type';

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

describe('normalizeImageFormat', () => {
  it('maps jpg, jpe and jpeg to the same comparison key', () => {
    expect(normalizeImageFormat('jpg')).toBe('image/jpeg');
    expect(normalizeImageFormat('jpe')).toBe('image/jpeg');
    expect(normalizeImageFormat('jpeg')).toBe('image/jpeg');
    expect(normalizeImageFormat('image/jpg')).toBe('image/jpeg');
    expect(normalizeImageFormat('image/JPEG')).toBe('image/jpeg');
  });

  it('keeps other formats and ignores empty input', () => {
    expect(normalizeImageFormat('image/png')).toBe('image/png');
    expect(normalizeImageFormat(' webp ')).toBe('image/webp');
    expect(normalizeImageFormat('')).toBe('');
    expect(normalizeImageFormat('image/')).toBe('');
  });
});
