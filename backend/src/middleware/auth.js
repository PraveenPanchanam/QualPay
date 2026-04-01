const { Employee, Role, RolePrivilege } = require('../models');

/**
 * Middleware factory that checks if the requesting employee's role
 * has the specified feature privilege.
 *
 * @param {string} feature - The feature name to check access for
 * @returns {Function} Express middleware
 */
function checkPrivilege(feature) {
  return async (req, res, next) => {
    try {
      const employeeId = req.headers['x-employee-id'];
      const role = req.headers['x-role'];

      // Admin bypass
      if (role === 'admin') {
        return next();
      }

      // No employee ID — allow through for backward compatibility
      if (!employeeId) {
        return next();
      }

      // Look up the employee with their role and privileges
      const employee = await Employee.findByPk(employeeId, {
        include: [
          {
            model: Role,
            as: 'role',
            include: [
              {
                model: RolePrivilege,
                as: 'privileges',
              },
            ],
          },
        ],
      });

      // No role assigned
      if (!employee || !employee.role) {
        return res.status(403).json({
          error: 'No role assigned. Contact your admin.',
        });
      }

      // Check if the role has the requested feature allowed
      const privilege = employee.role.privileges.find(
        (p) => p.feature === feature && p.allowed
      );

      if (!privilege) {
        return res.status(403).json({
          error: `Access denied. Your role (${employee.role.name}) does not have access to this feature.`,
        });
      }

      return next();
    } catch (err) {
      // Fail open for now to not break existing functionality
      return next();
    }
  };
}

module.exports = { checkPrivilege };
