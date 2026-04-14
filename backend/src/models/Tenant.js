const { DataTypes } = require('sequelize');
const sequelize = require('../database');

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
    field: 'schema_name',
  },
  businessType: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'business_type',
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
  status: {
    type: DataTypes.ENUM('active', 'suspended'),
    allowNull: false,
    defaultValue: 'active',
  },
}, {
  tableName: 'tenants',
  schema: 'public',
  timestamps: true,
  underscored: true,
});

module.exports = Tenant;
