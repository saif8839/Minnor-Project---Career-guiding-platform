// Cookie-authenticated endpoints require both an allowed browser origin and a
// custom header. Cross-site forms cannot set the header, and cross-origin
// scripts cannot read it past CORS. SameSite on the refresh cookie is the
// additional browser-level defense.
function requireCookieCsrf(req, res, next) {
  const allowed = req.app.locals.allowedOrigins ?? [];
  let source = null;
  if (req.headers.origin) {
    source = req.headers.origin;
  } else if (req.headers.referer) {
    try {
      source = new URL(req.headers.referer).origin;
    } catch {
      source = null;
    }
  }
  if (!source || !allowed.includes(source)) {
    return res.status(403).json({ error: 'Request origin is not allowed.', code: 'CSRF_ORIGIN_DENIED' });
  }
  if (req.headers['x-csrf'] !== '1') {
    return res.status(403).json({ error: 'Missing CSRF header.', code: 'CSRF_HEADER_REQUIRED' });
  }
  return next();
}

module.exports = { requireCookieCsrf };
