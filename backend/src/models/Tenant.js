const { DataTypes } = require('sequelize');
const sequelize = require('../database');

// `underscored: true` maps schemaName/businessType to schema_name/business_type
// and produces created_at/updated_at. Matches spec DDL.
const Tenant = sequelize.define('Tenant', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  schemaName: {
    type: DataTypes.TEXT,
    allowNull: false,
    unique: true,
    // Belt-and-suspenders: this column feeds directly into `SET LOCAL search_path`
    // interpolation in tenantScopeMiddleware. If `underscored: true` is ever
    // removed or overridden, an implicit mapping would silently break and the
    // middleware would fall through to platform-mode (massive privilege issue).
    field: 'schema_name',
  },
  businessType: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  currency: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: 'USD',
  },
  timezone: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: 'UTC',
  },
  // Spec calls for TEXT + CHECK constraint, not a Postgres ENUM type.
  // Application-layer validation via `isIn`; DB-layer CHECK added by migration.
  status: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: 'active',
    validate: { isIn: [['active', 'suspended']] },
  },
  moduleConfig: {
    type: DataTypes.JSONB,
    allowNull: true,
    defaultValue: null,
  },
}, {
  tableName: 'tenants',
  schema: 'public',
  timestamps: true,
  underscored: true,
});

module.exports = Tenant;
