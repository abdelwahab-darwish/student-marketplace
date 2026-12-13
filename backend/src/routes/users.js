const express = require('express');
const bcrypt  = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const pool    = require('../config/db');
const { protect } = require('../middleware/auth');
const { upload }  = require('../config/cloudinary');

const router = express.Router();

// ── GET /api/users/:id ────────────────────────────────────────────────────────
// Public profile — returns user info + their active listings.
router.get('/:id', async (req, res, next) => {
  try {
    const userResult = await pool.query(
      'SELECT id, name, email, avatar_url, created_at FROM users WHERE id = $1',
      [req.params.id]
    );

    if (!userResult.rows[0]) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const itemsResult = await pool.query(
      `SELECT id, title, price, category, image_url, is_sold, created_at
       FROM items
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.params.id]
    );

    const soldCount = itemsResult.rows.filter(i => i.is_sold).length;

    res.json({
      user:      userResult.rows[0],
      items:     itemsResult.rows,
      stats: {
        listings: itemsResult.rows.length,
        sold:     soldCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ── PUT /api/users/me ─────────────────────────────────────────────────────────
// Protected. Update own profile (name, avatar).
router.put(
  '/me',
  protect,
  upload.single('avatar'),
  [
    body('name').optional().trim().notEmpty().withMessage('Name cannot be empty.'),
    body('currentPassword')
      .optional()
      .isLength({ min: 6 })
      .withMessage('Current password must be at least 6 characters.'),
    body('newPassword')
      .optional()
      .isLength({ min: 6 })
      .withMessage('New password must be at least 6 characters.'),
  ],
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const userResult = await pool.query(
        'SELECT * FROM users WHERE id = $1',
        [req.user.id]
      );
      const user = userResult.rows[0];

      if (!user) return res.status(404).json({ message: 'User not found.' });

      const { name, currentPassword, newPassword } = req.body;

      // Handle password change
      let hashedPassword = user.password;
      if (newPassword) {
        if (!currentPassword) {
          return res.status(400).json({ message: 'Current password is required to set a new one.' });
        }
        const match = await bcrypt.compare(currentPassword, user.password);
        if (!match) {
          return res.status(401).json({ message: 'Current password is incorrect.' });
        }
        hashedPassword = await bcrypt.hash(newPassword, 12);
      }

      // Handle avatar upload
      let avatarUrl = user.avatar_url;
      if (req.file) {
        avatarUrl = req.file.path || `/uploads/${req.file.filename}`;
      }

      const result = await pool.query(
        `UPDATE users SET
           name       = $1,
           password   = $2,
           avatar_url = $3
         WHERE id = $4
         RETURNING id, name, email, avatar_url, created_at`,
        [name ?? user.name, hashedPassword, avatarUrl, req.user.id]
      );

      res.json({ message: 'Profile updated.', user: result.rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
