const PREFIX = 'tenant_';
const MAX_IDENTIFIER = 63;

function slugifySchemaName(name) {
  if (typeof name !== 'string') {
    throw new Error('slugifySchemaName: name must be a string');
  }
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug) {
    throw new Error(`slugifySchemaName: "${name}" contains no alphanumeric characters`);
  }
  const available = MAX_IDENTIFIER - PREFIX.length;
  return PREFIX + slug.slice(0, available);
}

module.exports = { slugifySchemaName };
