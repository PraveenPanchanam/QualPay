const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const TenantSetting = sequelize.define('TenantSetting', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  tenantId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  key: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  value: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  isSensitive: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
}, {
  tableName: 'tenant_settings',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['tenantId', 'key'],
    },
  ],
});

module.exports = TenantSetting;
