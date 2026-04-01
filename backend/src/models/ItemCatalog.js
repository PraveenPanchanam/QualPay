const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const ItemCatalog = sequelize.define('ItemCatalog', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  tenantId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  category: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  brand: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  upc: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  sku: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  defaultUnit: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: 'each',
  },
  defaultSize: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  isNew: {
    type: DataTypes.BOOLEAN,
    allowNull: true,
    defaultValue: true,
  },
  lastPurchasePrice: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
  },
  avgPurchasePrice: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
  },
  minPurchasePrice: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
  },
  maxPurchasePrice: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
  },
  lastPurchaseDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
  },
  lastVendorId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  totalPurchaseCount: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 0,
  },
}, {
  tableName: 'item_catalog',
  timestamps: true,
});

module.exports = ItemCatalog;
