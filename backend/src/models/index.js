const Employee = require('./Employee');
const Shift = require('./Shift');
const ShiftTemplate = require('./ShiftTemplate');
const TimeEntry = require('./TimeEntry');
const Tenant = require('./Tenant');
const Role = require('./Role');
const RolePrivilege = require('./RolePrivilege');
const Vendor = require('./Vendor');
const ItemCatalog = require('./ItemCatalog');

// Define associations
Employee.hasMany(Shift, { foreignKey: 'assignedTo', as: 'shifts' });
Shift.belongsTo(Employee, { foreignKey: 'assignedTo', as: 'employee' });

Employee.hasMany(TimeEntry, { foreignKey: 'employeeId', as: 'timeEntries' });
TimeEntry.belongsTo(Employee, { foreignKey: 'employeeId', as: 'employee' });

Tenant.hasMany(Employee, { foreignKey: 'tenantId', as: 'employees' });
Employee.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });

Tenant.hasMany(Role, { foreignKey: 'tenantId', as: 'roles' });
Role.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });

Role.hasMany(RolePrivilege, { foreignKey: 'roleId', as: 'privileges', onDelete: 'CASCADE' });
RolePrivilege.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });

Role.hasMany(Employee, { foreignKey: 'roleId', as: 'employees' });
Employee.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });

Tenant.hasMany(Vendor, { foreignKey: 'tenantId', as: 'vendors' });
Vendor.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });

Tenant.hasMany(ItemCatalog, { foreignKey: 'tenantId', as: 'items' });
ItemCatalog.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });

module.exports = {
  Employee,
  Shift,
  ShiftTemplate,
  TimeEntry,
  Tenant,
  Role,
  RolePrivilege,
  Vendor,
  ItemCatalog,
};
