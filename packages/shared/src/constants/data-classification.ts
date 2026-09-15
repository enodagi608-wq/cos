export type DataClassification = 'public' | 'private' | 'sensitive' | 'restricted';

export interface ClassifiedField {
  field: string;
  classification: DataClassification;
  description: string;
}

export const PATIENT_CLASSIFICATION: ClassifiedField[] = [
  { field: 'id', classification: 'public', description: 'UUID identifier' },
  { field: 'first_name', classification: 'private', description: 'Patient first name' },
  { field: 'last_name', classification: 'private', description: 'Patient last name' },
  { field: 'phone', classification: 'private', description: 'Contact phone number' },
  { field: 'email', classification: 'private', description: 'Contact email' },
  { field: 'gender', classification: 'private', description: 'Gender' },
  { field: 'date_of_birth', classification: 'sensitive', description: 'Date of birth' },
  { field: 'national_id', classification: 'restricted', description: 'Government ID number' },
  { field: 'notes', classification: 'sensitive', description: 'General medical notes' },
];

export const MEDICAL_RECORD_CLASSIFICATION: ClassifiedField[] = [
  { field: 'content', classification: 'sensitive', description: 'Medical record content' },
  { field: 'diagnosis', classification: 'sensitive', description: 'Diagnosis information' },
  { field: 'prescription', classification: 'sensitive', description: 'Prescription data' },
];
