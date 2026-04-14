const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  email: {
    type: 'CITEXT',
    allowNull: false,
    unique: true,
  },
  passwordHash: {
    type: DataTypes.TEXT,
    allowNull: false,
    field: 'password_hash',
  },
  fullName: {
    type: DataTypes.TEXT,
    allowNull: false,
    field: 'full_name',
  },
  isSuperAdmin: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'is_super_admin',
  },
}, {
  tableName: 'users',
  schema: 'public',
  timestamps: true,
  underscored: true,
});

module.exports = User;
