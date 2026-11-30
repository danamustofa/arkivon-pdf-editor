import { describe, expect, it } from 'vitest';
import { mucBrand } from './mucBrand';

describe('mucBrand', () => {
  it('renames every form of the product name', () => {
    expect(mucBrand('Welcome to Stirling PDF')).toBe('Welcome to MUC PDF Editor');
    expect(mucBrand("Sign with Stirling-PDF")).toBe('Sign with MUC PDF Editor');
    expect(mucBrand('Welcome to Stirling')).toBe('Welcome to MUC PDF Editor');
    expect(mucBrand("Stirling's suite of tools")).toBe("MUC PDF Editor's suite of tools");
    expect(mucBrand('StirlingPDF and Stirling PDF')).toBe('MUC PDF Editor and MUC PDF Editor');
  });

  it('leaves other text alone', () => {
    expect(mucBrand('Merge PDF files')).toBe('Merge PDF files');
    expect(mucBrand('Stirlingshire')).toBe('Stirlingshire');
    expect(mucBrand('java.io.tmpdir/stirling-pdf')).toBe('java.io.tmpdir/stirling-pdf');
  });
});
