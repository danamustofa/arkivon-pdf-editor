import { describe, expect, it } from 'vitest';
import { isRemovedInMuc } from '../constants/mucRemovedEndpoints';

describe('isRemovedInMuc', () => {
  it('hides tools whose endpoints are all removed', () => {
    expect(isRemovedInMuc(['timestamp-pdf'])).toBe(true);
    expect(isRemovedInMuc(['show-javascript'])).toBe(true);
  });

  it('keeps tools that still have a working endpoint or need none', () => {
    expect(isRemovedInMuc(['ocr-pdf'])).toBe(false);
    expect(isRemovedInMuc(['pdf-to-img', 'pdf-to-word'])).toBe(false); // Convert keeps image conversions
    expect(isRemovedInMuc([])).toBe(false);
    expect(isRemovedInMuc(undefined)).toBe(false);
  });
});
