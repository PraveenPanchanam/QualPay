const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const TenantMembership = sequelize.define('TenantMembership', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'user_id',
  },
  tenantId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'tenant_id',
  },
}, {
  tableName: 'tenant_memberships',
  schema: 'public',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['user_id', 'tenant_id'] }],
});

module.exports = TenantMembership;
