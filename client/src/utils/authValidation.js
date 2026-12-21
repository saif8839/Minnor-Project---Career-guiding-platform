const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function byteLength(value) {
  return new TextEncoder().encode(value).length;
}

function hasControlCharacters(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

// Mirrors server/utils/validation.js so people see the same rules before submitting.
export function validateLogin(values = {}) {
  const errors = {};
  const email = (values.email || '').trim();
  if (!email) errors.email = 'Email is required.';
  else if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (!values.password) errors.password = 'Password is required.';
  return errors;
}

export function validateSignup(values = {}) {
  const errors = {};
  const name = (values.name || '').trim().replace(/\s+/g, ' ');
  if (!name) errors.name = 'Name is required.';
  else if (name.length < 2 || name.length > 80) {
    errors.name = 'Name must be between 2 and 80 characters.';
  } else if (hasControlCharacters(name)) {
    errors.name = 'Name contains invalid characters.';
  }

  const email = (values.email || '').trim();
  if (!email) errors.email = 'Email is required.';
  else if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  const password = values.password || '';
  if (!password) errors.password = 'Password is required.';
  else if (password.length < 8) errors.password = 'Password must be at least 8 characters.';
  else if (byteLength(password) > 72) errors.password = 'Password must be at most 72 bytes.';
  else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    errors.password = 'Password must include at least one letter and one number.';
  }
  return errors;
}
