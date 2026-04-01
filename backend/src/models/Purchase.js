const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const Purchase = sequelize.define('Purchase', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  tenantId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  vendorId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  purchasedBy: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  receiptImageUrl: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  receiptSource: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: 'camera',
  },
  originalLink: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  subtotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
  },
  tax: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
  },
  total: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
  },
  paymentMethod: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
}, {
  tableName: 'purchases',
  timestamps: true,
});

module.exports = Purchase;
