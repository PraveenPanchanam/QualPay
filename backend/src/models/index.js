const Employee = require('./Employee');
const Shift = require('./Shift');
const ShiftTemplate = require('./ShiftTemplate');
const TimeEntry = require('./TimeEntry');
const Tenant = require('./Tenant');
const TenantMembership = require('./TenantMembership');
const User = require('./User');
const Role = require('./Role');
const RolePrivilege = require('./RolePrivilege');
const Vendor = require('./Vendor');
const ItemCatalog = require('./ItemCatalog');
const Purchase = require('./Purchase');
const PurchaseItem = require('./PurchaseItem');
const TenantSetting = require('./TenantSetting');
const ScannedFile = require('./ScannedFile');

// Public-schema associations
User.hasMany(TenantMembership, { foreignKey: 'userId', as: 'memberships', onDelete: 'CASCADE' });
TenantMembership.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Tenant.hasMany(TenantMembership, { foreignKey: 'tenantId', as: 'memberships', onDelete: 'CASCADE' });
TenantMembership.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });

// Tenant-schema associations (Tenant <-> domain associations REMOVED — those crossed a schema boundary)
Employee.hasMany(Shift, { foreignKey: 'assignedTo', as: 'shifts' });
Shift.belongsTo(Employee, { foreignKey: 'assignedTo', as: 'employee' });

Employee.hasMany(TimeEntry, { foreignKey: 'employeeId', as: 'timeEntries' });
TimeEntry.belongsTo(Employee, { foreignKey: 'employeeId', as: 'employee' });

Role.hasMany(RolePrivilege, { foreignKey: 'roleId', as: 'privileges', onDelete: 'CASCADE' });
RolePrivilege.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });

Role.hasMany(Employee, { foreignKey: 'roleId', as: 'employees' });
Employee.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });

Vendor.hasMany(Purchase, { foreignKey: 'vendorId', as: 'purchases' });
Purchase.belongsTo(Vendor, { foreignKey: 'vendorId', as: 'vendor' });

Employee.hasMany(Purchase, { foreignKey: 'purchasedBy', as: 'purchases' });
Purchase.belongsTo(Employee, { foreignKey: 'purchasedBy', as: 'purchaser' });

Purchase.hasMany(PurchaseItem, { foreignKey: 'purchaseId', as: 'items', onDelete: 'CASCADE' });
PurchaseItem.belongsTo(Purchase, { foreignKey: 'purchaseId', as: 'purchase' });

ItemCatalog.belongsTo(Vendor, { foreignKey: 'lastVendorId', as: 'lastVendor' });

ItemCatalog.hasMany(PurchaseItem, { foreignKey: 'itemId', as: 'purchaseItems' });
PurchaseItem.belongsTo(ItemCatalog, { foreignKey: 'itemId', as: 'catalogItem' });

ScannedFile.belongsTo(Purchase, { foreignKey: 'purchaseId', as: 'purchase' });
Purchase.hasMany(ScannedFile, { foreignKey: 'purchaseId', as: 'scannedFiles' });

// Tenant-scoped domain models (resolved via search_path at request time)
// ORDER MATTERS: tenantSchema.createTenantSchema() syncs each model in turn,
// and Sequelize emits the CREATE TABLE's REFERENCES clause as a table-level
// foreign key. A child table sync'd before its parent fails with
// "relation ... does not exist". Order these in topological (dependency) order
// so every referenced table exists before its referrer:
//
//   Role → RolePrivilege, Employee
//   Vendor → ItemCatalog, Purchase
//   Employee → Shift, TimeEntry, Purchase
//   ItemCatalog → PurchaseItem
//   Purchase → PurchaseItem, ScannedFile
//   (ShiftTemplate, TenantSetting are leaves — no incoming tenant-scoped FKs)
const TENANT_SCOPED_MODELS = [
  Role,
  RolePrivilege,
  Vendor,
  Employee,
  ItemCatalog,
  Shift,
  ShiftTemplate,
  TimeEntry,
  Purchase,
  PurchaseItem,
  ScannedFile,
  TenantSetting,
];

module.exports = {
  Employee, Shift, ShiftTemplate, TimeEntry,
  Tenant, TenantMembership, User,
  Role, RolePrivilege,
  Vendor, ItemCatalog, Purchase, PurchaseItem,
  TenantSetting, ScannedFile,
  TENANT_SCOPED_MODELS,
};
