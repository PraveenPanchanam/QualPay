const sequelize = require('./database');
const { TENANT_SCOPED_MODELS } = require('./models');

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
  await sequelize.query(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`, { transaction });

  // Create each tenant-scoped table inside the schema.
  for (const Model of TENANT_SCOPED_MODELS) {
    await Model.sync({ schema: schemaName, transaction });
  }
}

async function dropTenantSchema(schemaName, { transaction } = {}) {
  await sequelize.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`, { transaction });
}

module.exports = { createTenantSchema, dropTenantSchema };
