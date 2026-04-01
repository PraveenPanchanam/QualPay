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
  category: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  defaultUnit: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: 'each',
  },
  isNew: {
    type: DataTypes.BOOLEAN,
    allowNull: true,
    defaultValue: true,
  },
}, {
  tableName: 'item_catalog',
  timestamps: true,
});

module.exports = ItemCatalog;
