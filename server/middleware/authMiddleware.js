const jwt = require('jsonwebtoken');
const User = require('../models/User');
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
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Your session has expired. Please sign in again.', code: 'TOKEN_EXPIRED' });
    }
    return res.status(401).json({ error: 'Your session is invalid. Please sign in again.', code: 'TOKEN_INVALID' });
  }

  try {
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({ error: 'Your session is invalid. Please sign in again.', code: 'TOKEN_INVALID' });
    }
    req.user = user;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Your session is invalid. Please sign in again.', code: 'TOKEN_INVALID' });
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

module.exports = { authMiddleware, expertOnly };
