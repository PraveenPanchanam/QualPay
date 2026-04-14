const { hashPassword, verifyPassword } = require('../../src/utils/password');

describe('password', () => {
  test('hashPassword returns a bcrypt hash that verifyPassword accepts', async () => {
    const hash = await hashPassword('correct horse battery staple');
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(await verifyPassword('correct horse battery staple', hash)).toBe(true);
  });

  test('verifyPassword returns false for wrong password', async () => {
    const hash = await hashPassword('real');
    expect(await verifyPassword('wrong', hash)).toBe(false);
  });

  test('hashPassword throws on empty password', async () => {
    await expect(hashPassword('')).rejects.toThrow('hashPassword: password must be a non-empty string');
  });

  test('hashPassword throws when input exceeds bcrypt 72-byte limit', async () => {
    const tooLong = 'a'.repeat(73);
    await expect(hashPassword(tooLong)).rejects.toThrow('must not exceed 72 bytes');
  });

  test('hashPassword counts bytes not characters (multi-byte UTF-8)', async () => {
    // "é" is 2 bytes in UTF-8; 37 x "é" = 74 bytes but only 37 chars
    const multibyte = 'é'.repeat(37);
    await expect(hashPassword(multibyte)).rejects.toThrow('must not exceed 72 bytes');
  });

  test('verifyPassword returns false for empty plain password', async () => {
    const hash = await hashPassword('real');
    expect(await verifyPassword('', hash)).toBe(false);
  });

  test('verifyPassword throws when hash is null/empty (surfaces misconfiguration)', async () => {
    await expect(verifyPassword('real', null)).rejects.toThrow('verifyPassword: hash must be a non-empty string');
    await expect(verifyPassword('real', '')).rejects.toThrow('verifyPassword: hash must be a non-empty string');
  });
});
