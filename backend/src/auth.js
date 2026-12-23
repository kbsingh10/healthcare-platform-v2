'use strict';

const jwt = require('jsonwebtoken');

function signToken(user, cfg) {
  return jwt.sign({ sub: user.id, role: user.role }, cfg.jwtSecret, { expiresIn: cfg.jwtExpiresIn });
}

// Populates req.user ({ id, role }) when a valid Bearer token is present; never rejects by itself.
function authenticate(cfg) {
  return (req, res, next) => {
    const h = req.headers.authorization || '';
    if (h.startsWith('Bearer ')) {
      try {
        const p = jwt.verify(h.slice(7), cfg.jwtSecret);
        req.user = { id: p.sub, role: p.role };
      } catch { /* invalid or expired token: treated as anonymous */ }
    }
    next();
  };
}

const requireAuth = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: 'Authentication required' });

const requireRole = role => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (req.user.role !== role) return res.status(403).json({ error: 'You do not have permission to do that' });
  next();
};

module.exports = { signToken, authenticate, requireAuth, requireRole };
