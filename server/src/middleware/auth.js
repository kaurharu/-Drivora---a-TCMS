import jwt from 'jsonwebtoken';

// 1. Is there a valid wristband?
export function requireAuth(req, res, next) {
  const token = req.cookies?.token;
  if (!token) return res.status(401).json({ message: 'Please log in' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: 'Session expired, please log in again' });
  }
}

// 2. Is it the right colour? Example: requireRole('admin')
export function requireRole(...roles) {
  return (req, res, next) =>
    roles.includes(req.user?.role)
      ? next()
      : res.status(403).json({ message: 'You do not have access to this' });
}

// 3. First login: must set a new password before doing anything else
export function requirePasswordChanged(req, res, next) {
  if (req.user?.mustChangePassword) {
    return res.status(403).json({ message: 'Please change your password first', code: 'PASSWORD_CHANGE_REQUIRED' });
  }
  next();
}