const { DataTypes } = require('sequelize');
const sequelize = require('../database');

// `underscored: true` maps camelCase attrs (passwordHash, fullName, isSuperAdmin)
// to snake_case columns (password_hash, full_name, is_super_admin) and produces
// created_at / updated_at timestamps. This matches the spec's DDL.
const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  // CITEXT is a Postgres extension type (not in Sequelize's DataTypes). Passed
  // as a raw string so Sequelize emits `CITEXT` directly in DDL.
  // Requires `CREATE EXTENSION IF NOT EXISTS citext` before sync.
  email: {
    type: 'CITEXT',
    allowNull: false,
    unique: true,
  },
  passwordHash: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  fullName: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  isSuperAdmin: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
}, {
  tableName: 'users',
  schema: 'public',
  timestamps: true,
  underscored: true,
});

module.exports = User;
