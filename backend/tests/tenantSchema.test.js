const { assertSafeSchemaName } = require('../src/tenantSchema');

describe('assertSafeSchemaName', () => {
  test('accepts well-formed slugs', () => {
    expect(() => assertSafeSchemaName('tenant_shopkiraana_llc')).not.toThrow();
    expect(() => assertSafeSchemaName('tenant_test_a')).not.toThrow();
    expect(() => assertSafeSchemaName('tenant_123')).not.toThrow();
  });

  test('rejects identifiers with uppercase letters', () => {
    expect(() => assertSafeSchemaName('Tenant_Acme')).toThrow(/Unsafe schema name/);
  });

  test('rejects identifiers with spaces', () => {
    expect(() => assertSafeSchemaName('tenant acme')).toThrow(/Unsafe schema name/);
  });

  test('rejects SQL injection attempts via double-quote break', () => {
    expect(() => assertSafeSchemaName('x" CASCADE; DROP SCHEMA tenant_a --'))
      .toThrow(/Unsafe schema name/);
  });

  test('rejects identifiers with semicolons', () => {
    expect(() => assertSafeSchemaName('tenant_a; DROP')).toThrow(/Unsafe schema name/);
  });

  test('rejects empty strings', () => {
    expect(() => assertSafeSchemaName('')).toThrow(/Unsafe schema name/);
  });

  test('rejects non-string input', () => {
    expect(() => assertSafeSchemaName(null)).toThrow(/Unsafe schema name/);
    expect(() => assertSafeSchemaName(undefined)).toThrow(/Unsafe schema name/);
    expect(() => assertSafeSchemaName(42)).toThrow(/Unsafe schema name/);
    expect(() => assertSafeSchemaName({})).toThrow(/Unsafe schema name/);
  });

  test('rejects identifiers over 63 chars (Postgres limit)', () => {
    expect(() => assertSafeSchemaName('a'.repeat(64))).toThrow(/Unsafe schema name/);
  });
});
