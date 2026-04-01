const Employee = require('./Employee');
const Shift = require('./Shift');
const ShiftTemplate = require('./ShiftTemplate');
const Tenant = require('./Tenant');
const TimeEntry = require('./TimeEntry');

// Define associations
Employee.hasMany(Shift, { foreignKey: 'assignedTo', as: 'shifts' });
Shift.belongsTo(Employee, { foreignKey: 'assignedTo', as: 'employee' });

Employee.hasMany(TimeEntry, { foreignKey: 'employeeId', as: 'timeEntries' });
TimeEntry.belongsTo(Employee, { foreignKey: 'employeeId', as: 'employee' });

module.exports = {
  Employee,
  Shift,
  ShiftTemplate,
  Tenant,
  TimeEntry,
};
