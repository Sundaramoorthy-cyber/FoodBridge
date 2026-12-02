const { validationResult } = require('express-validator');

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: errors.array()[0].msg,
      details: errors.array().map((e) => ({ field: e.path, message: e.msg })),
    });
  }
  return next();
}

function sanitizeText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim();
}

function parsePagination(query, allowedSortCols, defaultSortCol = 'created_at') {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const offset = (page - 1) * limit;

  const requestedSort = typeof query.sortBy === 'string' ? query.sortBy : defaultSortCol;
  const sortBy = allowedSortCols.includes(requestedSort) ? requestedSort : defaultSortCol;

  const requestedDir = typeof query.sortDir === 'string' ? query.sortDir.toUpperCase() : 'DESC';
  const sortDir = requestedDir === 'ASC' ? 'ASC' : 'DESC';

  const search = typeof query.search === 'string' ? query.search.trim() : '';

  return { page, limit, offset, sortBy, sortDir, search };
}

module.exports = { handleValidation, sanitizeText, parsePagination };
