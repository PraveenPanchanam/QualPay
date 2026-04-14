const sequelize = require('./database');
const { TENANT_SCOPED_MODELS } = require('./models');

// Defense-in-depth: refuse to interpolate any schema name that isn't a well-formed
// slug. Current callers always pass values from `slugifySchemaName` or from an
// already-slugified `Tenant.schemaName`, but dropTenantSchema is destructive
// (CASCADE) and the blast radius of an injection would be total.
const SAFE_SCHEMA_NAME = /^[a-z0-9_]{1,63}$/;

function assertSafeSchemaName(name) {
  if (typeof name !== 'string' || !SAFE_SCHEMA_NAME.test(name)) {
    throw new Error(`Unsafe schema name: ${JSON.stringify(name)}`);
  }
}

/**
 * Create a new Postgres schema and all domain tables inside it.
 * Does NOT insert any data. Caller is responsible for seeding defaults
 * (e.g., default Role rows) if desired.
 *
 * @param {string} schemaName - e.g. "tenant_shopkiraana_llc"
 * @param {Object} [opts]
 * @param {Transaction} [opts.transaction] - existing transaction to run within
 */
async function createTenantSchema(schemaName, { transaction } = {}) {
  assertSafeSchemaName(schemaName);
  await sequelize.query(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`, { transaction });

  // Create each tenant-scoped table inside the schema.
  for (const Model of TENANT_SCOPED_MODELS) {
    await Model.sync({ schema: schemaName, transaction });
  }
}

async function dropTenantSchema(schemaName, { transaction } = {}) {
  assertSafeSchemaName(schemaName);
  await sequelize.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`, { transaction });
}

module.exports = { createTenantSchema, dropTenantSchema, assertSafeSchemaName };
