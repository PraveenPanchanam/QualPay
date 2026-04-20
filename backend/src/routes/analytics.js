const express = require('express');
const router = express.Router();
const sequelize = require('../database');
const { PurchaseItem, Purchase, Vendor, ItemCatalog, Employee } = require('../models');
const { withTx } = require('../utils/withTx');

// GET /api/analytics/price-trends?itemId=X — price history for an item
router.get('/price-trends', async (req, res) => {
  try {
    const { itemId } = req.query;
    if (!itemId) {
      return res.status(400).json({ error: 'itemId query parameter is required' });
    }

    const items = await withTx(req, (tx) =>
      PurchaseItem.findAll({
        where: { itemId },
        include: [
          {
            model: Purchase,
            as: 'purchase',
            attributes: ['date', 'vendorId'],
            include: [
              {
                model: Vendor,
                as: 'vendor',
                attributes: ['name'],
              },
            ],
          },
        ],
        order: [[{ model: Purchase, as: 'purchase' }, 'date', 'ASC']],
        transaction: tx,
      })
    );

    const result = items.map((pi) => ({
      date: pi.purchase.date,
      unitPrice: parseFloat(pi.unitPrice),
      vendorName: pi.purchase.vendor ? pi.purchase.vendor.name : null,
      quantity: parseFloat(pi.quantity),
      unit: pi.unit,
    }));

    res.json(result);
  } catch (error) {
    console.error('Error fetching price trends:', error);
    res.status(500).json({ error: 'Failed to fetch price trends' });
  }
});

// GET /api/analytics/category-spend?period=monthly — monthly spend by category
router.get('/category-spend', async (req, res) => {
  try {
    const [rows] = await withTx(req, (tx) =>
      sequelize.query(`
        SELECT
          TO_CHAR(p."date", 'YYYY-MM') as month,
          ic.category,
          SUM(pi."totalPrice"::numeric) as total
        FROM purchase_items pi
        JOIN purchases p ON pi."purchaseId" = p.id
        JOIN item_catalog ic ON pi."itemId" = ic.id
        GROUP BY month, ic.category
        ORDER BY month ASC, ic.category ASC
      `, { transaction: tx })
    );

    const result = rows.map((row) => ({
      month: row.month,
      category: row.category,
      total: parseFloat(row.total),
    }));

    res.json(result);
  } catch (error) {
    console.error('Error fetching category spend:', error);
    res.status(500).json({ error: 'Failed to fetch category spend' });
  }
});

// GET /api/analytics/vendor-spend?period=monthly — monthly spend by vendor
router.get('/vendor-spend', async (req, res) => {
  try {
    const [rows] = await withTx(req, (tx) =>
      sequelize.query(`
        SELECT
          TO_CHAR(p."date", 'YYYY-MM') as month,
          v.name as "vendorName",
          SUM(p.total::numeric) as total,
          COUNT(p.id) as "purchaseCount"
        FROM purchases p
        JOIN vendors v ON p."vendorId" = v.id
        GROUP BY month, v.name
        ORDER BY month ASC, total DESC
      `, { transaction: tx })
    );

    const result = rows.map((row) => ({
      month: row.month,
      vendorName: row.vendorName,
      total: parseFloat(row.total),
      purchaseCount: parseInt(row.purchaseCount, 10),
    }));

    res.json(result);
  } catch (error) {
    console.error('Error fetching vendor spend:', error);
    res.status(500).json({ error: 'Failed to fetch vendor spend' });
  }
});

// GET /api/analytics/prime-cost — food + labor cost summary
router.get('/prime-cost', async (req, res) => {
  try {
    const outcome = await withTx(req, async (tx) => {
      // Total food cost: SUM of purchases.total
      const [foodRows] = await sequelize.query(
        `SELECT COALESCE(SUM(total::numeric), 0) as "foodTotal" FROM purchases`,
        { transaction: tx }
      );
      const foodCostMonthly = parseFloat(foodRows[0].foodTotal);

      // Total labor cost: sum monthly pay for all active employees
      const employees = await Employee.findAll({
        where: { active: true },
        attributes: ['rate', 'frequency'],
        transaction: tx,
      });

      let laborCostMonthly = 0;
      for (const emp of employees) {
        const rate = parseFloat(emp.rate);
        switch (emp.frequency) {
          case 'hourly':
            laborCostMonthly += rate * 160;
            break;
          case 'weekly':
            laborCostMonthly += rate * 4.33;
            break;
          case 'bi-monthly':
            laborCostMonthly += rate * 2;
            break;
          case 'monthly':
          default:
            laborCostMonthly += rate;
            break;
        }
      }

      laborCostMonthly = Math.round(laborCostMonthly * 100) / 100;

      // Count totals
      const [purchaseCountRows] = await sequelize.query(
        `SELECT COUNT(id) as count FROM purchases`,
        { transaction: tx }
      );
      const totalPurchases = parseInt(purchaseCountRows[0].count, 10);

      return {
        foodCostMonthly,
        laborCostMonthly,
        primeCostMonthly: Math.round((foodCostMonthly + laborCostMonthly) * 100) / 100,
        totalEmployees: employees.length,
        totalPurchases,
      };
    });

    res.json(outcome);
  } catch (error) {
    console.error('Error fetching prime cost:', error);
    res.status(500).json({ error: 'Failed to fetch prime cost' });
  }
});

module.exports = router;
