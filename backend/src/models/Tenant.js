const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const Tenant = sequelize.define('Tenant', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  businessType: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: 'restaurant',
  },
  address: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  logoUrl: {
    type: DataTypes.STRING,
    allowNull: true,
  },
}, {
  tableName: 'tenants',
  timestamps: true,
});

module.exports = Tenant;
