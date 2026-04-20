const express = require('express');
const router = express.Router();
const { ScannedFile, Purchase, Vendor } = require('../models');
const { Op } = require('sequelize');
const sequelize = require('../database');
const { withTx } = require('../utils/withTx');

// GET /api/invoice-history — list all processed invoices with rich detail
router.get('/', async (req, res) => {
  try {
    const tenantId = 1;
    const { status, source, startDate, endDate, vendorName } = req.query;

    const where = { tenantId };

    if (status && status !== 'all') {
      where.status = status;
    }

    if (source && source !== 'all') {
      where.source = source;
    }

    if (startDate || endDate) {
      where.scannedAt = {};
      if (startDate) {
        where.scannedAt[Op.gte] = new Date(startDate);
      }
      if (endDate) {
        // End of day for endDate
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.scannedAt[Op.lte] = end;
      }
    }

    if (vendorName) {
      where.vendorName = { [Op.iLike]: `%${vendorName}%` };
    }

    const invoices = await withTx(req, (tx) =>
      ScannedFile.findAll({
        where,
        include: [
          {
            model: Purchase,
            as: 'purchase',
            include: [
              { model: Vendor, as: 'vendor', attributes: ['id', 'name'] },
            ],
            required: false,
          },
        ],
        order: [['scannedAt', 'DESC']],
        transaction: tx,
      })
    );

    const result = invoices.map((inv) => {
      const plain = inv.toJSON();

      // Parse validation issues from JSON string
      let validationIssues = [];
      if (plain.validationIssues) {
        try { validationIssues = JSON.parse(plain.validationIssues); } catch (_) {}
      }

      return {
        id: plain.id,
        fileName: plain.fileName,
        source: plain.source,
        sourceFileId: plain.sourceFileId,
        status: plain.status,
        vendorName: plain.vendorName || plain.purchase?.vendor?.name || null,
        invoiceDate: plain.invoiceDate || plain.purchase?.date || null,
        invoiceTotal: plain.invoiceTotal != null ? Number(plain.invoiceTotal) : (plain.purchase?.total != null ? Number(plain.purchase.total) : null),
        itemCount: plain.itemCount,
        invoiceNumber: plain.invoiceNumber,
        errorMessage: plain.errorMessage,
        validationScore: plain.validationScore != null ? plain.validationScore : null,
        validationStatus: plain.validationStatus || null,
        validationIssues,
        scannedAt: plain.scannedAt,
        purchaseId: plain.purchaseId,
        purchase: plain.purchase ? {
          id: plain.purchase.id,
          vendorName: plain.purchase.vendor?.name || null,
          total: plain.purchase.total != null ? Number(plain.purchase.total) : null,
          date: plain.purchase.date,
        } : null,
      };
    });

    res.json(result);
  } catch (error) {
    console.error('Error fetching invoice history:', error);
    res.status(500).json({ error: 'Failed to fetch invoice history' });
  }
});

// GET /api/invoice-history/stats — summary stats
router.get('/stats', async (req, res) => {
  try {
    const tenantId = 1;

    const response = await withTx(req, async (tx) => {
      const totalProcessed = await ScannedFile.count({ where: { tenantId }, transaction: tx });
      const successCount = await ScannedFile.count({ where: { tenantId, status: 'scanned' }, transaction: tx });
      const failedCount = await ScannedFile.count({ where: { tenantId, status: 'failed' }, transaction: tx });
      const skippedCount = await ScannedFile.count({ where: { tenantId, status: 'skipped' }, transaction: tx });
      const needsReviewCount = await ScannedFile.count({ where: { tenantId, status: 'needs_review' }, transaction: tx });

      // Total amount across all successful invoices
      const totalAmountResult = await ScannedFile.findAll({
        where: { tenantId, status: 'scanned', invoiceTotal: { [Op.not]: null } },
        attributes: [[sequelize.fn('SUM', sequelize.col('invoiceTotal')), 'totalAmount']],
        raw: true,
        transaction: tx,
      });
      let totalAmount = Number(totalAmountResult[0]?.totalAmount) || 0;

      // If no invoiceTotal stored on ScannedFile, fall back to Purchase totals
      if (totalAmount === 0) {
        const purchaseTotalResult = await ScannedFile.findAll({
          where: { tenantId, status: 'scanned', purchaseId: { [Op.not]: null } },
          include: [{
            model: Purchase,
            as: 'purchase',
            attributes: ['total'],
            required: true,
          }],
          raw: true,
          transaction: tx,
        });
        totalAmount = purchaseTotalResult.reduce((sum, r) => sum + (Number(r['purchase.total']) || 0), 0);
      }

      // Unique vendors count
      const uniqueVendors = await ScannedFile.count({
        where: { tenantId, vendorName: { [Op.not]: null, [Op.ne]: '' } },
        distinct: true,
        col: 'vendorName',
        transaction: tx,
      });

      // Date range
      const earliest = await ScannedFile.min('scannedAt', { where: { tenantId }, transaction: tx });
      const latest = await ScannedFile.max('scannedAt', { where: { tenantId }, transaction: tx });

      return {
        totalProcessed,
        successCount,
        failedCount,
        skippedCount,
        needsReviewCount,
        totalAmount: Math.round(totalAmount * 100) / 100,
        uniqueVendors,
        dateRange: {
          earliest: earliest || null,
          latest: latest || null,
        },
      };
    });

    res.json(response);
  } catch (error) {
    console.error('Error fetching invoice stats:', error);
    res.status(500).json({ error: 'Failed to fetch invoice stats' });
  }
});

// POST /api/invoice-history/:id/reprocess — retry a failed invoice
router.post('/:id/reprocess', async (req, res) => {
  try {
    const outcome = await withTx(req, async (tx) => {
      const record = await ScannedFile.findByPk(req.params.id, { transaction: tx });
      if (!record) {
        return { error: { code: 404, body: { error: 'Invoice record not found' } } };
      }

      if (record.status !== 'failed' && record.status !== 'needs_review') {
        return {
          error: {
            code: 400,
            body: { error: 'Only failed or needs_review invoices can be reprocessed' },
          },
        };
      }

      // Re-scan based on source
      if (record.source === 'gdrive') {
        const { getGoogleApiKey } = require('../utils/getApiKey');
        const apiKey = await getGoogleApiKey(record.tenantId || 1, tx);
        if (!apiKey) {
          return { error: { code: 503, body: { error: 'Google Drive API key not configured' } } };
        }

        // We need to use the gdrive fetchAndScanFile + savePurchaseFromScan helpers
        // Import them dynamically from the gdrive module
        const gdriveModule = require('./gdrive');
        const { fetchAndScanFile, savePurchaseFromScan } = gdriveModule;

        if (!fetchAndScanFile || !savePurchaseFromScan) {
          return {
            error: {
              code: 500,
              body: { error: 'Reprocessing not available — internal helper missing' },
            },
          };
        }

        try {
          const scanResult = await fetchAndScanFile(record.sourceFileId, record.fileName, apiKey, {}, tx);
          const purchase = await savePurchaseFromScan(scanResult, record.tenantId || 1, tx);

          const { validateScanResult } = require('../utils/validateScan');
          const validation = scanResult.validation || validateScanResult(scanResult);

          let fileStatus;
          if (validation.status === 'failed') {
            fileStatus = 'needs_review';
          } else if (validation.status === 'needs_review') {
            fileStatus = 'scanned';
          } else {
            fileStatus = 'scanned';
          }

          await record.update({
            status: fileStatus,
            purchaseId: purchase.id,
            errorMessage: null,
            vendorName: scanResult.vendor?.name || null,
            invoiceDate: scanResult.date || null,
            invoiceTotal: scanResult.total || null,
            itemCount: scanResult.items?.length || 0,
            invoiceNumber: scanResult.invoiceNumber || null,
            validationScore: validation.score,
            validationStatus: validation.status,
            validationIssues: JSON.stringify(validation.issues || []),
            scannedAt: new Date(),
          }, { transaction: tx });

          return {
            result: {
              success: true,
              message: 'Invoice reprocessed successfully',
              purchaseId: purchase.id,
              record: record.toJSON(),
            },
          };
        } catch (scanErr) {
          await record.update({
            errorMessage: scanErr.message,
            scannedAt: new Date(),
          }, { transaction: tx });
          return {
            error: {
              code: 422,
              body: { error: `Reprocessing failed: ${scanErr.message}` },
            },
          };
        }
      } else {
        // For upload/camera sources, we can't re-fetch the original file
        return {
          error: {
            code: 400,
            body: {
              error: 'Reprocessing is only supported for Google Drive sources. Upload/camera receipts must be re-uploaded manually.',
            },
          },
        };
      }
    });

    if (outcome.error) return res.status(outcome.error.code).json(outcome.error.body);
    res.json(outcome.result);
  } catch (error) {
    console.error('Error reprocessing invoice:', error);
    res.status(500).json({ error: 'Failed to reprocess invoice' });
  }
});

module.exports = router;
