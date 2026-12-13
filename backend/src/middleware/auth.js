const jwt = require('jsonwebtoken');

/**
 * Protect routes — verifies the JWT from the Authorization header.
 * Attaches the decoded user payload to req.user.
 */
function protect(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Not authorised. No token provided.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { id, name, email, iat, exp }
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Not authorised. Token invalid or expired.' });
  }
}

module.exports = { protect };
