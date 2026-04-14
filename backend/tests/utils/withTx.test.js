const { withTx } = require('../../src/utils/withTx');

describe('withTx', () => {
  test('invokes callback with req.tx', async () => {
    const fakeTx = { id: 'tx-1' };
    const req = { tx: fakeTx };
    const received = await withTx(req, async (t) => t.id);
    expect(received).toBe('tx-1');
  });

  test('throws with stable message if req.tx is missing', async () => {
    await expect(withTx({}, async () => 'nope')).rejects.toThrow('withTx: req.tx is missing');
  });

  test('throws if req itself is null or undefined', async () => {
    await expect(withTx(null, async () => 'x')).rejects.toThrow('withTx: req is required');
    await expect(withTx(undefined, async () => 'x')).rejects.toThrow('withTx: req is required');
  });

  test('propagates error from callback unchanged', async () => {
    const req = { tx: {} };
    const boom = new Error('callback exploded');
    await expect(withTx(req, async () => { throw boom; })).rejects.toBe(boom);
  });
});
