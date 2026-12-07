export const getPagination = (query, allowedSort = ['createdAt'], defaultSort = '-createdAt') => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 100);
  let sort = typeof query.sort === 'string' ? query.sort : defaultSort;
  if (!allowedSort.includes(sort.replace(/^-/, ''))) sort = defaultSort;
  return { page, limit, skip: (page - 1) * limit, sort };
};

export const pageMeta = (total, page, limit) => ({ total, page, limit, pages: Math.max(Math.ceil(total / limit), 1) });

export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
