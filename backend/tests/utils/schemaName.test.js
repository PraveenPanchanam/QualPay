const { slugifySchemaName } = require('../../src/utils/schemaName');

describe('slugifySchemaName', () => {
  test('lowercases and replaces spaces with underscores', () => {
    expect(slugifySchemaName('ShopKiraana LLC')).toBe('tenant_shopkiraana_llc');
  });

  test('strips non-alphanumeric characters', () => {
    expect(slugifySchemaName("Bob's Café & Co.")).toBe('tenant_bob_s_caf_co');
  });

  test('collapses consecutive separators', () => {
    expect(slugifySchemaName('Foo   Bar--Baz')).toBe('tenant_foo_bar_baz');
  });

  test('trims leading and trailing separators', () => {
    expect(slugifySchemaName('  Foo Bar  ')).toBe('tenant_foo_bar');
  });

  test('throws for empty or all-non-alphanum input', () => {
    expect(() => slugifySchemaName('')).toThrow();
    expect(() => slugifySchemaName('!!!')).toThrow();
  });

  test('truncates to Postgres identifier limit (63 chars including tenant_ prefix)', () => {
    const long = 'a'.repeat(100);
    const result = slugifySchemaName(long);
    expect(result.length).toBeLessThanOrEqual(63);
    expect(result.startsWith('tenant_')).toBe(true);
  });
});
