const express = require('express');
const router = express.Router();
const { Employee } = require('../models');
const { withTx } = require('../utils/withTx');

const DEDUCTION_RATE = 0.18;

function computeMonthlyGross(employee) {
  const rate = parseFloat(employee.rate);
  const frequency = employee.frequency;

  switch (frequency) {
    case 'hourly':
      // hourly rate * hourAllowance gives monthly gross
      return rate * (employee.hourAllowance || 167);
    case 'weekly':
      // 4.33 weeks per month
      return rate * 4.33;
    case 'bi-monthly':
      // paid twice a month
      return rate * 2;
    case 'monthly':
    default:
      return rate;
  }
}

// GET /api/payroll/summary — monthly payroll totals
router.get('/summary', async (req, res) => {
  try {
    const employees = await withTx(req, (tx) =>
      Employee.findAll({
        where: { active: true },
        order: [['id', 'ASC']],
        transaction: tx,
      })
    );

    let totalGross = 0;
    let totalDeductions = 0;
    let totalNet = 0;
    let fullTimeCount = 0;
    let partTimeCount = 0;

    const byDepartment = {};

    for (const emp of employees) {
      const gross = computeMonthlyGross(emp);
      const deductions = gross * DEDUCTION_RATE;
      const net = gross - deductions;

      totalGross += gross;
      totalDeductions += deductions;
      totalNet += net;

      if (emp.type === 'Full Time') fullTimeCount++;
      else partTimeCount++;

      if (!byDepartment[emp.department]) {
        byDepartment[emp.department] = { gross: 0, deductions: 0, net: 0, headcount: 0 };
      }
      byDepartment[emp.department].gross += gross;
      byDepartment[emp.department].deductions += deductions;
      byDepartment[emp.department].net += net;
      byDepartment[emp.department].headcount += 1;
    }

    // Round values for clean output
    const round2 = (v) => Math.round(v * 100) / 100;

    const departmentSummary = {};
    for (const [dept, vals] of Object.entries(byDepartment)) {
      departmentSummary[dept] = {
        gross: round2(vals.gross),
        deductions: round2(vals.deductions),
        net: round2(vals.net),
        headcount: vals.headcount,
      };
    }

    res.json({
      totalGross: round2(totalGross),
      totalDeductions: round2(totalDeductions),
      totalNet: round2(totalNet),
      deductionRate: DEDUCTION_RATE,
      headcount: employees.length,
      fullTimeCount,
      partTimeCount,
      byDepartment: departmentSummary,
    });
  } catch (error) {
    console.error('Error computing payroll summary:', error);
    res.status(500).json({ error: 'Failed to compute payroll summary' });
  }
});

// GET /api/payroll/breakdown — per-employee payroll breakdown
router.get('/breakdown', async (req, res) => {
  try {
    const where = { active: true };
    if (req.query.department) {
      where.department = req.query.department;
    }

    const employees = await withTx(req, (tx) =>
      Employee.findAll({
        where,
        order: [['id', 'ASC']],
        transaction: tx,
      })
    );

    const round2 = (v) => Math.round(v * 100) / 100;

    const breakdown = employees.map((emp) => {
      const gross = computeMonthlyGross(emp);
      const deductions = gross * DEDUCTION_RATE;
      const net = gross - deductions;

      return {
        id: emp.id,
        name: emp.name,
        department: emp.department,
        designation: emp.designation,
        type: emp.type,
        frequency: emp.frequency,
        rate: parseFloat(emp.rate),
        hourAllowance: emp.hourAllowance,
        gross: round2(gross),
        deductions: round2(deductions),
        deductionBreakdown: {
          healthInsurance: round2(gross * 0.06),
          retirement401k: round2(gross * 0.04),
          federalTax: round2(gross * 0.08),
        },
        net: round2(net),
      };
    });

    res.json(breakdown);
  } catch (error) {
    console.error('Error computing payroll breakdown:', error);
    res.status(500).json({ error: 'Failed to compute payroll breakdown' });
  }
});

module.exports = router;
