const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const ScannedFile = sequelize.define('ScannedFile', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  tenantId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  source: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'gdrive', // gdrive, upload, camera
  },
  sourceFileId: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  fileName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  fileType: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  status: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'scanned', // scanned, failed, skipped
  },
  purchaseId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  vendorName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  invoiceDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
  },
  invoiceTotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
  },
  itemCount: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  invoiceNumber: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  validationScore: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  validationStatus: {
    type: DataTypes.STRING,
    allowNull: true, // complete, needs_review, failed
  },
  validationIssues: {
    type: DataTypes.TEXT,
    allowNull: true, // JSON string of issues array
  },
  errorMessage: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  scannedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
}, {
  tableName: 'scanned_files',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['tenantId', 'source', 'sourceFileId'],
    },
  ],
});

module.exports = ScannedFile;
