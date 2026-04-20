async function withTx(req, fn) {
  if (req == null) {
    throw new Error('withTx: req is required');
  }
  if (!req.tx) {
    throw new Error('withTx: req.tx is missing — is tenantScopeMiddleware mounted?');
  }
  return fn(req.tx);
}

module.exports = { withTx };
