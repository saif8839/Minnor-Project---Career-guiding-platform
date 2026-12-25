const jwt = require('jsonwebtoken');

const PURPOSE = 'generated-node-access';
const TTL = '30m';

function signNodeAccess(nodeIds) {
  const ids = [...new Set((nodeIds || []).map(String).filter(Boolean))].slice(0, 100);
  if (ids.length === 0 || !process.env.JWT_SECRET) return null;
  return jwt.sign({ typ: PURPOSE, ids }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: TTL });
}

function verifyNodeAccess(token) {
  if (typeof token !== 'string' || !token) return null;
  const candidates = token.split(',').map(s => s.trim()).filter(Boolean);
  const ids = new Set();
  for (const candidate of candidates) {
    try {
      const decoded = jwt.verify(candidate, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      if (decoded?.typ !== PURPOSE || !Array.isArray(decoded.ids)) continue;
      for (const id of decoded.ids) ids.add(String(id));
    } catch {
      // ignore invalid token candidate
    }
  }
  return ids.size ? ids : null;
}

function canAccessPendingGeneratedNode(nodeId, req) {
  const token = req?.get?.('X-Node-Access') || req?.headers?.['x-node-access'];
  const allowed = verifyNodeAccess(token);
  return Boolean(allowed && allowed.has(String(nodeId)));
}

module.exports = { signNodeAccess, verifyNodeAccess, canAccessPendingGeneratedNode };
