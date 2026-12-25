const crypto = require('node:crypto');

// Versioned marker for generated nodes that passed the shared PII sanitizer.
// Generated records without this marker are treated as unreviewed and fail
// closed on every public read path.
const GENERATED_POLICY_VERSION = 1;
const REDACTED = '[redacted]';
const NEUTRAL_NAME = 'Student';
const MIN_TOKEN_LENGTH = 3;

// Common career, education and query-stop words. A title-cased sequence made
// only from these words is treated as a career topic, never as a person name.
const NON_NAME_WORDS = new Set([
  'a', 'about', 'academic', 'accounting', 'administration', 'advanced', 'after',
  'agriculture', 'ai', 'all', 'an', 'analyst', 'analytics', 'and', 'animation',
  'app', 'application', 'applications', 'architect', 'architecture', 'art', 'arts',
  'artificial', 'assistant', 'associate', 'astronomy', 'at', 'automobile', 'aviation',
  'bachelor', 'bachelors', 'banking', 'be', 'best', 'biology', 'business', 'career',
  'careers', 'carpenter', 'certificate', 'certification', 'chef', 'chemical', 'chemistry',
  'civil', 'class', 'classes', 'climate', 'clinical', 'cloud', 'coach', 'college',
  'colleges', 'commerce', 'communication', 'computer', 'computers', 'consultant',
  'consulting', 'content', 'creative', 'criminal', 'culinary', 'curriculum', 'customer',
  'cyber', 'data', 'degree', 'degrees', 'dental', 'dentistry', 'design', 'designer',
  'developer', 'development', 'diagnostic', 'digital', 'diploma', 'director', 'doctor',
  'ecology', 'economics', 'economist', 'education', 'educational', 'electrical',
  'electrician', 'electronics', 'engineering', 'engineer', 'english', 'entrepreneur',
  'entry', 'environment', 'environmental', 'exam', 'exams', 'explore', 'fashion',
  'film', 'finance', 'financial', 'fitness', 'for', 'forestry', 'freelance', 'from',
  'full', 'games', 'gaming', 'general', 'geography', 'government', 'graphic', 'gym',
  'hardware', 'health', 'healthcare', 'hindi', 'history', 'hospitality', 'horticulture',
  'human', 'i', 'in', 'information', 'institute', 'institutes', 'interested',
  'investment', 'it', 'job', 'jobs', 'journalism', 'journalist', 'junior', 'lab',
  'laboratory', 'law', 'lawyer', 'learner', 'learners', 'learning', 'legal', 'level',
  'looking', 'machine', 'management', 'manager', 'manufacturing', 'marketing', 'maths',
  'mathematics', 'mechanic', 'mechanical', 'media', 'medical', 'medicine', 'mobile',
  'music', 'musician', 'my', 'named', 'network', 'networks', 'nurse', 'nursing',
  'of', 'online', 'operations', 'or', 'path', 'pathway', 'pharmacy', 'pharmacist',
  'photography', 'photographer', 'physical', 'physiotherapy', 'physics', 'pilot',
  'planning', 'plumber', 'police', 'policy', 'product', 'professor', 'program',
  'programme', 'project', 'psychology', 'public', 'research', 'researcher', 'resources',
  'robotics', 'role', 'roles', 'sales', 'school', 'schools', 'science', 'scientist',
  'security', 'senior', 'service', 'services', 'skill', 'skills', 'social', 'software',
  'sports', 'standard', 'stream', 'streams', 'structural', 'student', 'students',
  'study', 'subject', 'subjects', 'sustainability', 'system', 'systems', 'teacher',
  'teaching', 'technical', 'technician', 'technology', 'the', 'to', 'tourism',
  'trade', 'trades', 'training', 'travel', 'university', 'universities', 'urban',
  'vocational', 'web', 'welding', 'with', 'work', 'writer', 'writing',
  'im', 'interested', 'want', 'wanting', 'searching', 'need', 'help', 'please',
  'account', 'accounts', 'cached', 'cache', 'query', 'global', 'quota', 'first',
  'second', 'third', 'shared', 'concurrent', 'guest', 'guests', 'other', 'user',
  'users', 'one', 'two', 'three', 'probe', 'suggestion', 'suggestions', 'recovered',
  'recovery', 'invalid', 'retry', 'supplement', 'supplemental', 'testing', 'test',
  'fixture', 'fixtures', 'response', 'responses', 'request', 'requests', 'provider',
  'server', 'client', 'json', 'html', 'markdown', 'stored', 'generated', 'deterministic',
  'unavailable', 'timeout', 'rate', 'limited', 'billing', 'required', 'auth',
  'credential', 'credentials', 'exploration', 'suggested', 'recommend', 'recommended',
  'recommendation', 'recommendations', 'guidance', 'guide', 'counseling', 'counselling',
  'assistant', 'specialist', 'textile', 'innovation', 'sustainable', 'circular',
  'materials', 'foundation', 'react', 'native', 'python', 'java', 'javascript',
  'typescript', 'angular', 'vue', 'flutter', 'kotlin', 'swift', 'django', 'excel',
  'photoshop', 'illustrator', 'autocad', 'quantum', 'computing', 'framework',
  'frameworks', 'library', 'libraries', 'platform', 'platforms', 'tools', 'tool',
  'contact', 'reach', 'message', 'call', 'meet', 'speak', 'talk', 'game',
  'lower', 'higher', 'secondary', 'primary', 'support', 'build', 'things',
  'legacy', 'root', 'node', 'nodes', 'sample', 'demo', 'mock',
]);

const EMAIL_PATTERN = /[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const PHONE_CANDIDATE_PATTERN = /(?<![\w])(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?){1,5}\d{2,4}(?![\w])/g;
const PRIVATE_KEY_PATTERN = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gi;
const URL_CREDENTIAL_PATTERN = /\b(?:https?|ftp):\/\/[^\s/@]+:[^\s/@]+@[^\s]+/gi;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]{6,}/gi;
const PREFIXED_SECRET_PATTERN = /\b(?:sk|pk|rk|ghp|gho|github_pat|xox[baprs]|AIza)[A-Za-z0-9_-]{8,}\b/g;
const CREDENTIAL_ASSIGNMENT_PATTERN = /\b(password|passwd|pwd|passcode|secret|api[\s_-]?key|access[\s_-]?token|refresh[\s_-]?token|auth[\s_-]?token|token|client[\s_-]?secret)\s*(?:[:=]|is)\s*([^\s,;]{2,})/gi;
const ADDRESS_LABEL_PATTERN = /\b(?:home\s+)?address\s*[:\-]\s*[^.\n;]{3,160}/gi;
const RESIDENCE_PATTERN = /\b(?:lives? at|residing at|resides at|staying at|located at)\s*[^.\n;]{3,160}/gi;
const HOUSE_ADDRESS_PATTERN = /\b(?:house|flat|apartment|apt|room|plot|door|building)\s*(?:no\.?|number|#)?\s*\d[A-Za-z0-9/-]*(?:[,\s]+[A-Za-z0-9.#/-]+){0,8}/gi;
const STREET_ADDRESS_PATTERN = /\b\d{1,5}\s+(?:[A-Za-z0-9.'-]+\s+){0,5}(?:Street|St\.?|Road|Rd\.?|Lane|Ln\.?|Avenue|Ave\.?|Drive|Dr\.?|Boulevard|Blvd\.?|Nagar|Colony|Sector|Marg|Cross)\b(?:\s*,?\s*[A-Za-z0-9.#/-]+){0,6}/gi;
const HONORIFIC_NAME_PATTERN = /\b(?:Mr|Mrs|Ms|Mx|Dr|Prof)\.?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/g;
const NAME_LABEL_PATTERN = /\b(?:my name is|name is|name\s*[:=]|named|called)\s+([A-Za-z][A-Za-z'-]+(?:\s+[A-Za-z][A-Za-z'-]+){0,2})/gi;
const INTRO_NAME_PATTERN = /\bI(?:'m| am)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})\b/g;
const FOR_NAME_PATTERN = /\bfor\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/g;
const POSSESSIVE_NAME_PATTERN = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})'s\b/g;
const LEADING_NAME_PATTERN = /(?:^|[.!?]\s+)([A-Z][a-z]+\s+[A-Z][a-z]+)(?=$|[,\s]+[A-Za-z])/g;
const NAME_BEFORE_ROLE_PATTERN = /\b([A-Z][a-z]+\s+[A-Z][a-z]+)(?=\s+(?:career|job|path|pathway|guide|profile|software|support|services?|consultant|engineer|developer|designer|manager|analyst|specialist)\b)/gi;
const CONTACT_NAME_PATTERN = /\b(contact|reach|meet|speak with|talk to|talk with)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/gi;
const QUERY_NAME_PATTERN = /\b(?:for|to|by|about|with|named|called)\s+([A-Za-z][A-Za-z'-]*(?:\s+[A-Za-z][A-Za-z'-]*){0,3})/gi;

const NAME_STOP_WORDS = new Set([
  'i', 'im', 'a', 'an', 'the', 'and', 'or', 'from', 'in', 'at', 'on', 'of', 'to',
  'for', 'with', 'looking', 'interested', 'want', 'wanting', 'searching', 'need',
  'help', 'please', 'my', 'is', 'am', 'student', 'learner',
]);

// Common given names and surnames make bare-name detection predictable without
// treating ordinary two-word career topics ("Marine Biologist") as people.
const NAME_HINTS = new Set([
  'rahul', 'sharma', 'asha', 'verma', 'amit', 'priya', 'singh', 'kumar', 'patel',
  'neha', 'rohan', 'ananya', 'vikram', 'meera', 'kiran', 'arjun', 'pooja', 'sita',
  'ram', 'john', 'jane', 'doe', 'smith', 'alice', 'bob', 'charlie', 'david', 'emma',
  'michael', 'sarah', 'peter', 'parker', 'mary', 'james', 'robert', 'linda',
]);
const TOPIC_SUFFIX_PATTERN = /(?:ist|ian|ics|ology|tion|ment|ing|ship|ant|ent|ness|ity|ance|ence|ure|er|or|ary|ive|al|ic|ous|ful|less)$/i;

function normalizeToken(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').trim().replace(/\s+/gu, ' ').replace(/[’]/g, "'")
    .toLowerCase().replace(/'s$/, '');
}

function hashToken(value) {
  const normalized = normalizeToken(value);
  if (!normalized) return null;
  return crypto.createHash('sha256').update(`pathfinder-pii-v1:${normalized}`).digest('hex');
}

function uniqueTokens(values, { splitComponents = false } = {}) {
  const result = [];
  const seen = new Set();
  const add = value => {
    if (typeof value !== 'string') return;
    const cleaned = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
    if (!cleaned) return;
    const key = normalizeToken(cleaned);
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push(cleaned);
  };
  for (const value of values) {
    if (typeof value !== 'string') continue;
    add(value);
    if (!splitComponents) continue;
    for (const part of value.split(/[^A-Za-z0-9]+/u)) {
      if (part.length < MIN_TOKEN_LENGTH) continue;
      if (NON_NAME_WORDS.has(part.toLowerCase())) continue;
      add(part);
    }
  }
  return result;
}

function hashTokens(values) {
  const hashes = new Set();
  for (const value of values ?? []) {
    const hash = hashToken(value);
    if (hash) hashes.add(hash);
  }
  return hashes;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function candidateNameWords(candidate) {
  return candidate.split(/\s+/).filter(Boolean).map(word => word.replace(/[^A-Za-z0-9'-]/g, ''));
}

function looksLikeName(candidate) {
  const words = candidateNameWords(candidate);
  if (!words.length) return false;
  // A sequence containing ordinary career, education or common words is a
  // topic, not a person name (for example "Software Engineer" or "Data Science").
  if (words.some(word => {
    const lower = word.toLowerCase();
    return word.length < 2 || NAME_STOP_WORDS.has(lower) || NON_NAME_WORDS.has(lower);
  })) return false;
  const lowered = words.map(word => word.toLowerCase());
  if (lowered.some(word => NAME_HINTS.has(word))) return true;
  return !TOPIC_SUFFIX_PATTERN.test(lowered.at(-1));
}

function nameTokensFromCandidate(candidate) {
  const words = candidateNameWords(candidate).filter(word => word.length >= 2 &&
    !NAME_STOP_WORDS.has(word.toLowerCase()));
  if (!looksLikeName(words.join(' '))) return [];
  const tokens = [];
  if (words.length > 1) tokens.push(words.join(' '));
  for (const word of words) {
    if (word.length >= MIN_TOKEN_LENGTH && !NON_NAME_WORDS.has(word.toLowerCase())) {
      tokens.push(word);
    }
  }
  return tokens;
}

function isLikelyPhone(candidate) {
  const digits = candidate.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return false;
  // Reject common date-like or numeric-list patterns with no phone shape.
  if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(candidate.trim())) return false;
  return true;
}

function collectEmailTokens(email) {
  const [local = ''] = email.split('@');
  const tokens = [email];
  for (const part of local.split(/[^A-Za-z0-9]+/u)) {
    if (part.length >= MIN_TOKEN_LENGTH && !NON_NAME_WORDS.has(part.toLowerCase())) tokens.push(part);
  }
  return uniqueTokens(tokens);
}

function collectCredentialTokens(value) {
  const cleaned = value.replace(/[),.;]+$/g, '');
  if (cleaned.length < MIN_TOKEN_LENGTH || cleaned === REDACTED) return [];
  return uniqueTokens([cleaned, ...cleaned.split(/\s+/)]);
}

// Generic PII redaction plus extraction of the raw sensitive tokens that must
// be hashed into generated-node lineage. Non-PII text is returned untouched.
function genericRedact(input) {
  if (typeof input !== 'string') return { value: input, tokens: [], changed: false };
  let value = input;
  const tokens = [];
  const remember = values => { for (const token of values) tokens.push(token); };

  const replace = (pattern, replacer) => {
    value = value.replace(pattern, (...args) => replacer(...args));
  };

  replace(PRIVATE_KEY_PATTERN, () => {
    remember([REDACTED]);
    return REDACTED;
  });
  replace(URL_CREDENTIAL_PATTERN, match => {
    remember([match]);
    return REDACTED;
  });
  replace(BEARER_PATTERN, match => {
    remember(collectCredentialTokens(match.replace(/^Bearer\s+/i, '')));
    return `Bearer ${REDACTED}`;
  });
  replace(PREFIXED_SECRET_PATTERN, match => {
    remember(collectCredentialTokens(match));
    return REDACTED;
  });
  replace(CREDENTIAL_ASSIGNMENT_PATTERN, (match, key, secret) => {
    remember(collectCredentialTokens(secret));
    return `${key} ${REDACTED}`;
  });
  replace(EMAIL_PATTERN, match => {
    remember(collectEmailTokens(match));
    return REDACTED;
  });
  replace(PHONE_CANDIDATE_PATTERN, match => {
    if (!isLikelyPhone(match)) return match;
    remember([match.replace(/\D/g, '')]);
    return REDACTED;
  });
  replace(ADDRESS_LABEL_PATTERN, match => {
    remember([match]);
    return `address ${REDACTED}`;
  });
  replace(RESIDENCE_PATTERN, match => {
    remember([match]);
    return REDACTED;
  });
  replace(HOUSE_ADDRESS_PATTERN, match => {
    remember([match]);
    return REDACTED;
  });
  replace(STREET_ADDRESS_PATTERN, match => {
    remember([match]);
    return REDACTED;
  });
  replace(HONORIFIC_NAME_PATTERN, (match, name) => {
    if (!looksLikeName(name)) return match;
    remember(nameTokensFromCandidate(name));
    return `Student`;
  });
  replace(NAME_LABEL_PATTERN, (match, name) => {
    if (!looksLikeName(name)) return match;
    remember(nameTokensFromCandidate(name));
    return 'Student';
  });
  replace(INTRO_NAME_PATTERN, (match, name) => {
    if (!looksLikeName(name)) return match;
    remember(nameTokensFromCandidate(name));
    return 'Student';
  });
  replace(FOR_NAME_PATTERN, (match, name) => {
    if (!looksLikeName(name)) return match;
    remember(nameTokensFromCandidate(name));
    return 'for Student';
  });
  replace(POSSESSIVE_NAME_PATTERN, (match, name) => {
    if (!looksLikeName(name)) return match;
    remember(nameTokensFromCandidate(name));
    return 'Student';
  });
  replace(LEADING_NAME_PATTERN, (match, name) => {
    const first = name.split(/\s+/)[0]?.toLowerCase();
    if (!NAME_HINTS.has(first) || !looksLikeName(name)) return match;
    remember(nameTokensFromCandidate(name));
    return match.replace(name, 'Student');
  });
  replace(NAME_BEFORE_ROLE_PATTERN, (match, name) => {
    if (!looksLikeName(name)) return match;
    remember(nameTokensFromCandidate(name));
    return 'Student';
  });
  replace(CONTACT_NAME_PATTERN, (match, prefix, name) => {
    if (!looksLikeName(name)) return match;
    remember(nameTokensFromCandidate(name));
    return `${prefix} Student`;
  });

  const cleanedTokens = uniqueTokens(tokens);
  const changed = value !== input;
  return { value: changed ? tidyText(value) : value, tokens: cleanedTokens, changed };
}

function tidyText(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/\b(Student)(?:\s+Student\b)+/gi, 'Student')
    .replace(/Student's\s+Student/gi, 'Student')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim();
}

function replacementForToken(token) {
  const normalized = normalizeToken(token);
  if (!normalized) return REDACTED;
  if (normalized === REDACTED || /@/.test(normalized) || /\d{7,}/.test(normalized.replace(/\D/g, ''))) {
    return REDACTED;
  }
  if (/^\[redacted\]$/.test(normalized)) return REDACTED;
  return NEUTRAL_NAME;
}

function replaceRawTokens(value, tokens) {
  const ordered = [...(tokens ?? [])]
    .filter(token => typeof token === 'string' && token.trim().length >= 2)
    .sort((a, b) => b.length - a.length);
  let result = value;
  for (const token of ordered) {
    const cleaned = token.trim();
    if (!cleaned || cleaned.toLowerCase() === REDACTED) continue;
    if (cleaned === NEUTRAL_NAME) continue;
    const expression = escapeRegex(cleaned).replace(/\\ +/g, '\\s+');
    const pattern = new RegExp(`(?<![A-Za-z0-9])${expression}(?:'s)?(?![A-Za-z0-9])`, 'gi');
    result = result.replace(pattern, () => replacementForToken(cleaned));
  }
  return result;
}

function replaceFingerprintTokens(value, fingerprints) {
  if (!fingerprints || !fingerprints.size) return value;
  const hashSet = fingerprints instanceof Set ? fingerprints : new Set(fingerprints);
  if (!hashSet.size) return value;
  // Match whole word groups and long numeric runs. Multi-word stored phrases
  // are also checked as two/three-word n-grams below.
  const pattern = /[A-Za-z][A-Za-z'-]{2,}|\d[\d -]{7,}\d/g;
  return value.replace(pattern, match => {
    const normalized = normalizeToken(match);
    const hash = hashToken(normalized);
    if (hash && hashSet.has(hash)) return replacementForToken(match);
    return match;
  });
}

function replaceFingerprintNgrams(value, fingerprints) {
  if (!fingerprints || !fingerprints.size) return value;
  const hashSet = fingerprints instanceof Set ? fingerprints : new Set(fingerprints);
  if (!hashSet.size) return value;
  const tokenPattern = /[A-Za-z][A-Za-z'-]{1,}/g;
  const words = [...value.matchAll(tokenPattern)];
  if (words.length < 2) return value;
  let result = '';
  let cursor = 0;
  let index = 0;
  while (index < words.length) {
    let matchedEnd = null;
    for (let width = Math.min(3, words.length - index); width >= 2; width--) {
      const parts = [];
      for (let offset = 0; offset < width; offset++) parts.push(words[index + offset][0]);
      const phrase = parts.join(' ');
      const hash = hashToken(phrase);
      if (hash && hashSet.has(hash)) {
        matchedEnd = index + width;
        break;
      }
    }
    if (matchedEnd !== null) {
      const start = words[index].index;
      const endWord = words[matchedEnd - 1];
      const end = endWord.index + endWord[0].length;
      result += value.slice(cursor, start) + NEUTRAL_NAME;
      cursor = end;
      index = matchedEnd;
    } else {
      index += 1;
    }
  }
  if (!cursor) return value;
  return result + value.slice(cursor);
}

function sanitizeStringWithTokens(input, { tokens = [], fingerprints = new Set(), bareNames = false } = {}) {
  if (typeof input !== 'string') return { value: input, tokens: [], changed: false };
  const generic = genericRedact(input);
  let value = replaceRawTokens(generic.value, tokens);
  const hashSet = fingerprints instanceof Set ? fingerprints : new Set(fingerprints ?? []);
  value = replaceFingerprintNgrams(value, hashSet);
  value = replaceFingerprintTokens(value, hashSet);
  const extracted = [...generic.tokens];
  if (bareNames && isBareFullName(value)) {
    extracted.push(...nameTokensFromCandidate(value.trim()));
    value = NEUTRAL_NAME;
  }
  if (value !== input) value = tidyText(value);
  return {
    value,
    tokens: uniqueTokens([...extracted, ...(tokens ?? [])]),
    changed: value !== input,
  };
}

function sanitizeString(input, options = {}) {
  return sanitizeStringWithTokens(input, options).value;
}

function isBareFullName(input) {
  const words = input.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 3) return false;
  if (words.some(word => !/^[A-Za-z][A-Za-z'-]*$/.test(word))) return false;
  const lowered = words.map(word => word.toLowerCase());
  // Require either a known name hint or title-case words so ordinary lowercase
  // prose such as "build things" is never mistaken for a person's name.
  const hasHint = lowered.some(word => NAME_HINTS.has(word));
  const titleCased = words.every(word => /^[A-Z]/.test(word));
  if (!hasHint && !titleCased) return false;
  return looksLikeName(words.join(' '));
}

function queryNameTokens(cleanedInput) {
  const tokens = [];
  for (const match of cleanedInput.matchAll(QUERY_NAME_PATTERN)) {
    const words = [];
    for (const word of match[1].split(/\s+/).filter(Boolean)) {
      const lower = word.toLowerCase();
      if (NAME_STOP_WORDS.has(lower) || NON_NAME_WORDS.has(lower) || word.length < 2) break;
      words.push(word);
      if (words.length === 3) break;
    }
    if (words.length >= 2) tokens.push(...nameTokensFromCandidate(words.join(' ')));
  }
  return tokens;
}

function extractSensitiveTokens(input) {
  if (typeof input !== 'string') return [];
  const result = genericRedact(input);
  const tokens = [...result.tokens, ...queryNameTokens(result.value)];
  // A query that consists solely of a full personal name ("Rahul Sharma") is
  // unmistakably PII; topic queries made of common career words are not.
  const trimmed = result.value.trim();
  if (!tokens.length && isBareFullName(trimmed)) {
    tokens.push(...nameTokensFromCandidate(trimmed));
  }
  return uniqueTokens(tokens);
}

function sanitizeSearchInput(query) {
  if (typeof query !== 'string') return { value: query, tokens: [] };
  const extracted = extractSensitiveTokens(query);
  const result = sanitizeStringWithTokens(query, { tokens: extracted });
  // If a bare name had no contextual pattern, still remove it from the query
  // sent to the provider so personal names never enter public generation.
  const trimmed = query.trim();
  const bareName = !result.changed && isBareFullName(trimmed);
  return {
    value: bareName ? NEUTRAL_NAME : result.value,
    tokens: uniqueTokens([...extracted, ...result.tokens]),
  };
}

function sanitizeTags(tags, options = {}) {
  if (!Array.isArray(tags)) return { tags: [], tokens: [] };
  const result = [];
  const seen = new Set();
  const tokens = [];
  for (const tag of tags) {
    if (typeof tag !== 'string') continue;
    const sanitized = sanitizeStringWithTokens(tag, options);
    tokens.push(...sanitized.tokens);
    const value = sanitized.value.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (key === REDACTED || key === NEUTRAL_NAME.toLowerCase()) continue;
    if (value.includes(REDACTED)) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return { tags: result, tokens: uniqueTokens(tokens) };
}

function containsPotentialPii(value, options = {}) {
  if (typeof value === 'string') {
    const sanitized = sanitizeStringWithTokens(value, options);
    return sanitized.changed;
  }
  if (Array.isArray(value)) return value.some(item => containsPotentialPii(item, options));
  return false;
}

module.exports = {
  GENERATED_POLICY_VERSION,
  REDACTED,
  NEUTRAL_NAME,
  NON_NAME_WORDS,
  normalizeToken,
  hashToken,
  hashTokens,
  uniqueTokens,
  extractSensitiveTokens,
  isBareFullName,
  sanitizeSearchInput,
  sanitizeString,
  sanitizeStringWithTokens,
  sanitizeTags,
  containsPotentialPii,
};
