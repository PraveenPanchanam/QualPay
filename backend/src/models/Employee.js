const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const Employee = sequelize.define('Employee', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  rate: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
  },
  frequency: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'monthly',
    validate: {
      isIn: [['hourly', 'weekly', 'bi-monthly', 'monthly']],
    },
  },
  type: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'Full Time',
  },
  schedule: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'Full Time',
  },
  department: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  designation: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: '',
  },
  email: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: null,
    set(val) {
      this.setDataValue('email', val && val.trim() !== '' ? val.trim() : null);
    },
  },
  phone: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  hireDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
  },
  hourAllowance: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 167,
  },
  active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
  trackHours: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
  roleId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  tenantId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
}, {
  tableName: 'employees',
  timestamps: true,
});

module.exports = Employee;
