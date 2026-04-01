const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const RolePrivilege = sequelize.define('RolePrivilege', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  roleId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  feature: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  allowed: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
}, {
  tableName: 'role_privileges',
  timestamps: true,
});

module.exports = RolePrivilege;
