const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class ValidationError extends Error {
  constructor(message, code = 'VALIDATION_ERROR') {
    super(message);
    this.status = 400;
    this.code = code;
  }
}

function isObjectId(value) {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}

function validateFields(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('Expected a JSON object.');
  }
  if (Object.keys(body).some(key => !allowed.includes(key))) {
    throw new ValidationError('Unexpected request field.');
  }
}

function textField(value, name, max, optional = false) {
  if (optional && value === undefined) return '';
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim())) {
    throw new ValidationError(`${name} must be text of at most ${max} characters${optional ? '' : ' and cannot be blank'}.`);
  }
  return value.trim();
}

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validateEmail(value) {
  const email = normalizeEmail(value);
  if (!email) throw new ValidationError('Email is required.', 'EMAIL_REQUIRED');
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new ValidationError('Enter a valid email address.', 'EMAIL_INVALID');
  }
  return email;
}

function validateName(value) {
  if (typeof value !== 'string') {
    throw new ValidationError('Name is required.', 'NAME_REQUIRED');
  }
  const name = value.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80) {
    throw new ValidationError('Name must be between 2 and 80 characters.', 'NAME_INVALID');
  }
  if (/[\u0000-\u001f\u007f]/.test(name)) {
    throw new ValidationError('Name contains invalid characters.', 'NAME_INVALID');
  }
  return name;
}

// Login deliberately skips password composition rules so existing accounts still work.
function validateLoginPassword(value) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new ValidationError('Password is required.', 'PASSWORD_REQUIRED');
  }
  return value;
}

function validateNewPassword(value) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new ValidationError('Password is required.', 'PASSWORD_REQUIRED');
  }
  if (value.length < 8) {
    throw new ValidationError('Password must be at least 8 characters.', 'PASSWORD_TOO_SHORT');
  }
  // bcrypt only hashes the first 72 bytes; reject longer input instead of truncating it.
  if (Buffer.byteLength(value, 'utf8') > 72) {
    throw new ValidationError('Password must be at most 72 bytes.', 'PASSWORD_TOO_LONG');
  }
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    throw new ValidationError('Password must include at least one letter and one number.', 'PASSWORD_WEAK');
  }
  return value;
}

module.exports = {
  ValidationError,
  isObjectId,
  validateFields,
  textField,
  normalizeEmail,
  validateEmail,
  validateName,
  validateLoginPassword,
  validateNewPassword,
};
