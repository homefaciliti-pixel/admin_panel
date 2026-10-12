const express = require('express');
const router = express.Router({ mergeParams: true }); // Crucial for capturing :id from categories route
const db = require('../db');

function formatImageUrl(img, req) {
  if (!img) return '';
  const host = req.get('host');
  const protocol = req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  
  if (img.includes('/uploads/')) {
    const filename = img.split('/uploads/').pop();
    return `${protocol}://${host}/uploads/${filename}`;
  }

  if (img.startsWith('http://') || img.startsWith('https://')) {
    return img;
  }
  const cleanFilename = img.replace(/^uploads\//, '').replace(/^categories\//, '');
  return `${protocol}://${host}/uploads/${cleanFilename}`;
}

// GET: Fetch all subcategories belonging to a specific parent category ID
// URL: GET /api/categories/:id/subcategories
router.get('/', async (req, res) => {
  const { id } = req.params; // Captured from parent route
  const numericId = id.startsWith('c') ? parseInt(id.slice(1)) : parseInt(id);
  
  if (isNaN(numericId)) {
    return res.status(400).json({ success: false, message: 'Invalid Category ID format' });
  }

  try {
    // 1. Get the parent category title
    const [parentRows] = await db.query('SELECT title FROM categories WHERE id = ?', [numericId]);
    if (parentRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Parent category not found' });
    }
    const parentTitle = parentRows[0].title;

    // 2. Fetch subcategories matching this parent title
    const [subRows] = await db.query('SELECT * FROM categories WHERE parent = ? ORDER BY id DESC', [parentTitle]);
    const mapped = subRows.map(r => ({
      ...r,
      id: r.id,
      title: r.title,
      name: r.name || r.title,
      image: formatImageUrl(r.image, req),
      parent: r.parent,
      status: r.status === 1 || r.status === true
    }));

    // Clean, standard response format
    res.json({
      success: true,
      data: mapped
    });
  } catch (error) {
    console.error('Error fetching subcategories:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch subcategories', error: error.message });
  }
});

// POST: Create a subcategory under a specific parent category ID
// URL: POST /api/categories/:id/subcategories
router.post('/', async (req, res) => {
  const { id } = req.params; // Captured from parent route
  const numericId = id.startsWith('c') ? parseInt(id.slice(1)) : parseInt(id);
  
  if (isNaN(numericId)) {
    return res.status(400).json({ success: false, message: 'Invalid Category ID format' });
  }

  const titleVal = req.body.title || req.body.categoryName;
  const imageVal = req.body.image || '';
  const statusVal = req.body.status !== undefined ? req.body.status : true;
  
  if (!titleVal) {
    return res.status(400).json({ success: false, message: 'Subcategory Name (title) is required' });
  }

  try {
    // 1. Get the parent category title
    const [parentRows] = await db.query('SELECT title FROM categories WHERE id = ?', [numericId]);
    if (parentRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Parent category not found' });
    }
    const parentTitle = parentRows[0].title;

    const statusInt = statusVal === true || statusVal === 1 || statusVal === 'true' ? 1 : 0;
    const slug = titleVal.trim().toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');

    // 2. Insert the subcategory into the categories table with parent set to parentTitle
    const [result] = await db.query(
      'INSERT INTO categories (title, slug, parent, image, status) VALUES (?, ?, ?, ?, ?)',
      [titleVal, slug, parentTitle, imageVal, statusInt]
    );

    res.status(201).json({
      success: true,
      message: 'Subcategory created successfully',
      data: {
        id: result.insertId,
        title: titleVal,
        parent: parentTitle,
        image: formatImageUrl(imageVal, req),
        status: statusInt === 1
      }
    });
  } catch (error) {
    console.error('Error creating subcategory:', error);
    res.status(500).json({ success: false, message: 'Failed to create subcategory', error: error.message });
  }
});

module.exports = router;