const express = require('express');
const { body, query, validationResult } = require('express-validator');
const pool    = require('../config/db');
const { protect }  = require('../middleware/auth');
const { upload }   = require('../config/cloudinary');

const router = express.Router();

// ── GET /api/items ────────────────────────────────────────────────────────────
// Public. Supports ?category=notes&search=calculus&page=1&limit=12
router.get('/', async (req, res, next) => {
  try {
    const { category, search, page = 1, limit = 12 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = ['i.is_sold = FALSE'];
    const params     = [];
    let   idx        = 1;

    if (category && category !== 'all') {
      conditions.push(`i.category = $${idx++}`);
      params.push(category);
    }

    if (search) {
      conditions.push(
        `(i.title ILIKE $${idx} OR i.description ILIKE $${idx} OR i.subject ILIKE $${idx})`
      );
      params.push(`%${search}%`);
      idx++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    // Count total for pagination
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM items i ${where}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    // Fetch page
    const result = await pool.query(
      `SELECT
         i.id, i.title, i.description, i.price, i.category,
         i.subject, i.condition, i.image_url, i.is_sold, i.created_at,
         u.id   AS seller_id,
         u.name AS seller_name
       FROM items i
       JOIN users u ON u.id = i.user_id
       ${where}
       ORDER BY i.created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, parseInt(limit), offset]
    );

    res.json({
      items:      result.rows,
      total,
      page:       parseInt(page),
      totalPages: Math.ceil(total / parseInt(limit)),
    });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/items/:id ────────────────────────────────────────────────────────
// Public.
router.get('/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT
         i.id, i.title, i.description, i.price, i.category,
         i.subject, i.condition, i.image_url, i.is_sold, i.created_at, i.updated_at,
         u.id         AS seller_id,
         u.name       AS seller_name,
         u.avatar_url AS seller_avatar,
         u.created_at AS seller_since
       FROM items i
       JOIN users u ON u.id = i.user_id
       WHERE i.id = $1`,
      [req.params.id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: 'Item not found.' });
    }

    res.json({ item: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/items ───────────────────────────────────────────────────────────
// Protected. Accepts multipart/form-data for image upload.
router.post(
  '/',
  protect,
  upload.single('image'),
  [
    body('title').trim().notEmpty().withMessage('Title is required.'),
    body('description').trim().notEmpty().withMessage('Description is required.'),
    body('price')
      .isFloat({ min: 0 })
      .withMessage('Price must be a non-negative number.'),
    body('category')
      .isIn(['notes', 'books', 'guides', 'past-papers', 'other'])
      .withMessage('Invalid category.'),
  ],
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { title, description, price, category, subject, condition } = req.body;

    // Image URL: Cloudinary returns req.file.path; local storage returns a filename
    let imageUrl = null;
    if (req.file) {
      imageUrl = req.file.path || `/uploads/${req.file.filename}`;
    }

    try {
      const result = await pool.query(
        `INSERT INTO items
           (user_id, title, description, price, category, subject, condition, image_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         RETURNING *`,
        [
          req.user.id,
          title,
          description,
          parseFloat(price),
          category,
          subject || null,
          condition || 'new',
          imageUrl,
        ]
      );

      res.status(201).json({
        message: 'Item listed successfully.',
        item: result.rows[0],
      });
    } catch (err) {
      next(err);
    }
  }
);

// ── PUT /api/items/:id ────────────────────────────────────────────────────────
// Protected. Only the owner can edit.
router.put(
  '/:id',
  protect,
  upload.single('image'),
  [
    body('title').optional().trim().notEmpty(),
    body('price').optional().isFloat({ min: 0 }),
    body('category')
      .optional()
      .isIn(['notes', 'books', 'guides', 'past-papers', 'other']),
  ],
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      // Verify ownership
      const existing = await pool.query(
        'SELECT * FROM items WHERE id = $1',
        [req.params.id]
      );

      if (!existing.rows[0]) {
        return res.status(404).json({ message: 'Item not found.' });
      }

      if (existing.rows[0].user_id !== req.user.id) {
        return res.status(403).json({ message: 'Not authorised to edit this item.' });
      }

      const item = existing.rows[0];
      const { title, description, price, category, subject, condition, is_sold } = req.body;

      let imageUrl = item.image_url;
      if (req.file) {
        imageUrl = req.file.path || `/uploads/${req.file.filename}`;
      }

      const result = await pool.query(
        `UPDATE items SET
           title       = $1,
           description = $2,
           price       = $3,
           category    = $4,
           subject     = $5,
           condition   = $6,
           image_url   = $7,
           is_sold     = $8
         WHERE id = $9
         RETURNING *`,
        [
          title       ?? item.title,
          description ?? item.description,
          price       != null ? parseFloat(price) : item.price,
          category    ?? item.category,
          subject     ?? item.subject,
          condition   ?? item.condition,
          imageUrl,
          is_sold     != null ? is_sold === 'true' : item.is_sold,
          req.params.id,
        ]
      );

      res.json({ message: 'Item updated.', item: result.rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

// ── DELETE /api/items/:id ─────────────────────────────────────────────────────
// Protected. Only the owner can delete.
router.delete('/:id', protect, async (req, res, next) => {
  try {
    const existing = await pool.query(
      'SELECT user_id FROM items WHERE id = $1',
      [req.params.id]
    );

    if (!existing.rows[0]) {
      return res.status(404).json({ message: 'Item not found.' });
    }

    if (existing.rows[0].user_id !== req.user.id) {
      return res.status(403).json({ message: 'Not authorised to delete this item.' });
    }

    await pool.query('DELETE FROM items WHERE id = $1', [req.params.id]);

    res.json({ message: 'Item deleted.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
