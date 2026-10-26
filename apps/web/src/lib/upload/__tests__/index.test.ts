import { describe, it, expect } from 'vitest';
import { buildStoragePath, validateFile } from '../index';

describe('validateFile', () => {
  it('accepts valid JPEG for clinic-logos', () => {
    const file = new File(['fake-content'], 'logo.jpg', { type: 'image/jpeg' });
    Object.defineProperty(file, 'size', { value: 1024 * 1024 });
    expect(validateFile(file, 'clinic-logos')).toBeNull();
  });

  it('rejects PDF for clinic-logos', () => {
    const file = new File(['fake'], 'doc.pdf', { type: 'application/pdf' });
    Object.defineProperty(file, 'size', { value: 1024 });
    const error = validateFile(file, 'clinic-logos');
    expect(error).toContain('Invalid file type');
  });

  it('rejects oversized file for clinic-logos', () => {
    const file = new File(['x'.repeat(6 * 1024 * 1024)], 'big.jpg', { type: 'image/jpeg' });
    Object.defineProperty(file, 'size', { value: 6 * 1024 * 1024 });
    const error = validateFile(file, 'clinic-logos');
    expect(error).toContain('too large');
  });

  it('accepts PDF for patient-documents', () => {
    const file = new File(['fake'], 'doc.pdf', { type: 'application/pdf' });
    Object.defineProperty(file, 'size', { value: 1024 });
    expect(validateFile(file, 'patient-documents')).toBeNull();
  });

  it('rejects unknown bucket', () => {
    const file = new File(['fake'], 'file.txt', { type: 'text/plain' });
    Object.defineProperty(file, 'size', { value: 1024 });
    const error = validateFile(file, 'unknown-bucket');
    expect(error).toContain('Unknown bucket');
  });

  it('rejects oversized document', () => {
    const file = new File(['x'.repeat(25 * 1024 * 1024)], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(file, 'size', { value: 25 * 1024 * 1024 });
    const error = validateFile(file, 'patient-documents');
    expect(error).toContain('too large');
  });

  it('accepts PNG for doctor-photos', () => {
    const file = new File(['fake'], 'photo.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 1024 });
    expect(validateFile(file, 'doctor-photos')).toBeNull();
  });
});

describe('buildStoragePath', () => {
  it('keeps private documents under clinic and patient path segments', () => {
    expect(buildStoragePath(
      'patient-documents',
      'clinic-id',
      'patient-id',
      'record.PDF',
      '00000000-0000-4000-8000-000000000001',
    )).toBe('clinic-id/documents/patient-id/00000000-0000-4000-8000-000000000001.pdf');
  });

  it('maps consent uploads to the private patient-documents bucket path', () => {
    expect(buildStoragePath(
      'patient-consents',
      'clinic-id',
      'patient-id',
      'consent.pdf',
      '00000000-0000-4000-8000-000000000002',
    )).toBe('clinic-id/consents/patient-id/00000000-0000-4000-8000-000000000002.pdf');
  });

  it('strips unsafe characters from a user supplied extension', () => {
    expect(buildStoragePath('clinic-logos', 'clinic-id', undefined, 'logo.<svg>', '00000000-0000-4000-8000-000000000003'))
      .toBe('clinic-id/00000000-0000-4000-8000-000000000003.svg');
  });
});
