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
    await expect(hashPassword('')).rejects.toThrow();
  });
});
