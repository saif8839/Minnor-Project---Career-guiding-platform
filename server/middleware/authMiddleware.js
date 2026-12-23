const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');
const { isObjectId } = require('../utils/validation');
const { isApprovedExpert } = require('../services/expertAccess');

const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.', code: 'TOKEN_MISSING' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.', code: 'TOKEN_MISSING' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Your session has expired. Please sign in again.', code: 'TOKEN_EXPIRED' });
    }
    return res.status(401).json({ error: 'Your session is invalid. Please sign in again.', code: 'TOKEN_INVALID' });
  }

  // Only session-bound access tokens are accepted. Legacy stateless JWTs
  // (missing `typ`, `sid` or `sub`) must sign in again instead of falling back.
  const userId = decoded?.sub;
  const sessionId = decoded?.sid;
  if (decoded?.typ !== 'access' || !isObjectId(userId) || !isObjectId(sessionId)) {
    return res.status(401).json({ error: 'Your session is invalid. Please sign in again.', code: 'TOKEN_INVALID' });
  }
  try {
    const now = new Date();
    const session = await Session.findOne({
      _id: sessionId, userId, revokedAt: null,
      expiresAt: { $gt: now }, absoluteExpiresAt: { $gt: now },
    }).select('_id').lean();
    if (!session) {
      return res.status(401).json({ error: 'Your session has ended. Please sign in again.', code: 'SESSION_REVOKED' });
    }
    const user = await User.findById(userId).select('-password');
    if (!user) {
      return res.status(401).json({ error: 'Your session is invalid. Please sign in again.', code: 'TOKEN_INVALID' });
    }
    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
};

const expertOnly = (req, res, next) => {
  if (isApprovedExpert(req.user)) return next();
  const pending = req.user?.expertStatus === 'pending';
  return res.status(403).json({
    error: pending
      ? 'Your mentor account is awaiting approval.'
      : 'Only approved mentors can upload content.',
    code: 'EXPERT_APPROVAL_REQUIRED',
  });
};

function optionalAuth(req, res, next) {
  return req.headers.authorization === undefined ? next() : authMiddleware(req, res, next);
}

module.exports = { authMiddleware, optionalAuth, expertOnly };
