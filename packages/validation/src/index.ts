export interface ValidationIssue {
  field: string;
  message: string;
  code: string;
}

export interface ValidationResult<T> {
  valid: boolean;
  data?: T;
  issues: ValidationIssue[];
}

export const DOMAIN_CONSTRAINTS = {
  indianMobileRegex: /^[6-9]\d{9}$/,
  aadhaarDigitsRegex: /^\d{12}$/,
  maxDocumentUploadBytes: 5 * 1024 * 1024,
  allowedDocumentMimeTypes: ['image/jpeg', 'image/png', 'application/pdf'] as const,
  sharingCapacities: [1, 2, 3, 4] as const,
};
