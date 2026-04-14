const { DataTypes } = require('sequelize');
const sequelize = require('../database');

// Join table: presence = access. No mutable state, so no updated_at.
// `references:` on FK columns ensures sync() emits REFERENCES clauses.
const TenantMembership = sequelize.define('TenantMembership', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: { tableName: 'users', schema: 'public' }, key: 'id' },
    onDelete: 'CASCADE',
  },
  tenantId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: { tableName: 'tenants', schema: 'public' }, key: 'id' },
    onDelete: 'CASCADE',
  },
}, {
  tableName: 'tenant_memberships',
  schema: 'public',
  timestamps: true,
  updatedAt: false,
  underscored: true,
  indexes: [{ unique: true, fields: ['user_id', 'tenant_id'] }],
});

module.exports = TenantMembership;
