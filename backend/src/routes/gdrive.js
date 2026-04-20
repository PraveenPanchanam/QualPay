const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { getGoogleApiKey } = require('../utils/getApiKey');
const { scanReceiptImage } = require('../utils/scanReceipt');
const { deduplicateItems } = require('../utils/deduplicateItems');
const { validateScanResult } = require('../utils/validateScan');
const { Purchase, PurchaseItem, ItemCatalog, TenantSetting, ScannedFile } = require('../models');
const { Op } = require('sequelize');
const { withTx } = require('../utils/withTx');

// In-memory sweep progress tracker
let sweepProgress = {
  running: false,
  totalFiles: 0,
  currentFile: 0,
  currentFileName: '',
  currentStatus: '', // scanning, saving, retrying, done, failed
  results: [], // { fileName, status, score, vendor, total, error }
  startedAt: null,
  completedAt: null,
};

// Detect media type from buffer or filename
function detectMediaType(buffer, filename) {
  if (buffer && buffer.length >= 4) {
    if (buffer[0] === 0xFF && buffer[1] === 0xD8) return 'image/jpeg';
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) return 'image/png';
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) return 'image/gif';
    if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46) return 'image/webp';
    // PDF magic bytes: %PDF
    if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) return 'application/pdf';
  }

  if (filename) {
    const ext = path.extname(filename).toLowerCase();
    const extMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.pdf': 'application/pdf',
    };
    if (extMap[ext]) return extMap[ext];
  }

  return 'image/jpeg'; // default
}

/**
 * Helper: list ALL items in a Google Drive folder (including subfolders)
 */
async function listFolderItems(folderId, apiKey) {
  const query = encodeURIComponent(`'${folderId}' in parents`);
  const fields = encodeURIComponent('files(id,name,mimeType,thumbnailLink,createdTime)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&key=${apiKey}&pageSize=1000`;

  const response = await fetch(url);

  if (!response.ok) {
    const body = await response.text();
    let errorMsg = `Google Drive API error: ${response.status}`;
    try {
      const parsed = JSON.parse(body);
      if (parsed.error && parsed.error.message) {
        errorMsg = parsed.error.message;
      }
    } catch (_) {}

    if (response.status === 403 || response.status === 401) {
      throw Object.assign(new Error('Invalid or unauthorized Google Drive API key.'), { statusCode: 401 });
    }
    if (response.status === 404) {
      throw Object.assign(new Error('Google Drive folder not found. Check the folder ID and sharing settings.'), { statusCode: 404 });
    }
    throw Object.assign(new Error(errorMsg), { statusCode: response.status });
  }

  const data = await response.json();
  return data.files || [];
}

/**
 * Helper: recursively list image/pdf files in a folder and all subfolders
 */
async function listFolderFiles(folderId, apiKey, maxDepth = 5) {
  const allFiles = [];

  async function traverse(currentFolderId, depth) {
    if (depth > maxDepth) return;
    const items = await listFolderItems(currentFolderId, apiKey);

    for (const item of items) {
      if (item.mimeType === 'application/vnd.google-apps.folder') {
        // Recurse into subfolder
        await traverse(item.id, depth + 1);
      } else if (item.mimeType.startsWith('image/') || item.mimeType === 'application/pdf') {
        allFiles.push(item);
      }
    }
  }

  await traverse(folderId, 0);
  return allFiles;
}

/**
 * Helper: fetch a file from Google Drive and scan it.
 * `tx` is optional — when called inside a request handler, the caller passes req.tx;
 * when called from the background scheduler it is undefined.
 */
async function fetchAndScanFile(fileId, fileName, apiKey, scanOptions = {}, tx) {
  // Try multiple download methods
  // Method 1: Direct API download (works for truly public files)
  let response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&key=${apiKey}`);

  // Method 2: If 403, try the export/download URL (works for shared-via-link files)
  if (response.status === 403 || response.status === 404) {
    response = await fetch(`https://drive.google.com/uc?export=download&id=${fileId}`, { redirect: 'follow' });

    // Handle Google's virus scan confirmation page for large files
    if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
      const html = await response.text();
      const confirmMatch = html.match(/confirm=([a-zA-Z0-9_-]+)/);
      if (confirmMatch) {
        response = await fetch(`https://drive.google.com/uc?export=download&confirm=${confirmMatch[1]}&id=${fileId}`, { redirect: 'follow' });
      } else {
        // Try the direct download with a cookie workaround
        response = await fetch(`https://drive.google.com/uc?export=download&id=${fileId}&confirm=t`, { redirect: 'follow' });
      }
    }
  }

  if (!response.ok) {
    throw new Error(`Failed to download file "${fileName}": ${response.status} ${response.statusText}. Make sure the file is shared with "Anyone with the link".`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const base64Data = buffer.toString('base64');
  const mediaType = detectMediaType(buffer, fileName);

  // Save to /app/receipts/
  const ext = mediaType === 'image/png' ? '.png' :
              mediaType === 'application/pdf' ? '.pdf' :
              mediaType === 'image/webp' ? '.webp' :
              mediaType === 'image/gif' ? '.gif' : '.jpg';
  const savedFilename = Date.now() + '-gdrive-' + fileName.replace(/[^a-zA-Z0-9._-]/g, '_') + ext;
  const savePath = path.join('/app/receipts', savedFilename);
  fs.writeFileSync(savePath, buffer);
  const receiptImageUrl = `/receipts/${savedFilename}`;

  // Scan with Claude Vision (pass fileName, tx, and any scan options like deferRetry)
  const result = await scanReceiptImage(base64Data, mediaType, receiptImageUrl, { fileName, tx, ...scanOptions });
  return result;
}

/**
 * Helper: save a scan result as a Purchase with PurchaseItems.
 * `tx` is optional (see note on fetchAndScanFile).
 */
async function savePurchaseFromScan(scanResult, tenantId = 1, tx) {
  // Ensure date is valid
  let purchaseDate = scanResult.date;
  if (!purchaseDate || purchaseDate === 'null' || purchaseDate === 'undefined') {
    purchaseDate = new Date().toISOString().split('T')[0];
  }

  const purchase = await Purchase.create(
    {
      tenantId,
      vendorId: scanResult.vendor?.id || null,
      date: purchaseDate,
      receiptImageUrl: scanResult.receiptImageUrl || null,
      receiptSource: 'gdrive',
      subtotal: Number(scanResult.subtotal) || null,
      tax: Number(scanResult.tax) || null,
      total: Number(scanResult.total) || null,
      paymentMethod: scanResult.paymentMethod || null,
      notes: 'Auto-imported via Google Drive sweep',
    },
    { transaction: tx }
  );

  if (scanResult.items && scanResult.items.length > 0) {
    const purchaseItems = scanResult.items.map((item) => ({
      purchaseId: purchase.id,
      itemId: item.catalogItem?.id || null,
      quantity: item.quantity,
      unit: item.unit,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
      rawName: item.name || null,
      rawDescription: item.description || null,
      upc: item.upc || null,
      sku: item.sku || null,
      brand: item.brand || null,
      size: item.size || null,
    }));
    const createdPurchaseItems = await PurchaseItem.bulkCreate(purchaseItems, { transaction: tx });

    // Update catalog cost tracking for each item
    for (const item of createdPurchaseItems) {
      if (!item.itemId) continue;
      const catalogItem = await ItemCatalog.findByPk(item.itemId, { transaction: tx });
      if (!catalogItem) continue;

      const allPrices = await PurchaseItem.findAll({
        where: { itemId: item.itemId, unitPrice: { [Op.not]: null } },
        attributes: ['unitPrice'],
        transaction: tx,
      });
      const prices = allPrices.map((p) => Number(p.unitPrice)).filter((p) => p > 0);

      const updates = {
        lastPurchasePrice: Number(item.unitPrice) || null,
        lastPurchaseDate: purchase.date,
        lastVendorId: purchase.vendorId,
        totalPurchaseCount: prices.length,
      };
      if (prices.length > 0) {
        updates.avgPurchasePrice = Math.round((prices.reduce((s, p) => s + p, 0) / prices.length) * 100) / 100;
        updates.minPurchasePrice = Math.min(...prices);
        updates.maxPurchasePrice = Math.max(...prices);
      }
      await catalogItem.update(updates, { transaction: tx });
    }
  }

  return purchase;
}

/**
 * Core auto-sweep logic — reusable from both the API endpoint and the scheduler.
 * `tx` is optional (scheduler call path provides no transaction).
 */
async function runAutoSweep(tenantId = 1, tx) {
  const apiKey = await getGoogleApiKey(tenantId, tx);
  if (!apiKey) {
    throw new Error('Google Drive API key not configured.');
  }

  // Read configured folders
  const foldersSetting = await TenantSetting.findOne({
    where: { tenantId, key: 'gdrive_folders' },
    transaction: tx,
  });
  if (!foldersSetting || !foldersSetting.value) {
    return { foldersChecked: 0, newFilesFound: 0, scanned: 0, saved: 0, failed: 0, dedupMerged: 0 };
  }

  let folders;
  try {
    folders = JSON.parse(foldersSetting.value);
  } catch {
    throw new Error('Invalid gdrive_folders setting format.');
  }

  if (!Array.isArray(folders) || folders.length === 0) {
    return { foldersChecked: 0, newFilesFound: 0, scanned: 0, saved: 0, failed: 0, dedupMerged: 0 };
  }

  let totalNewFiles = 0;
  let totalScanned = 0;
  let totalSaved = 0;
  let totalFailed = 0;

  // Reset progress tracker
  sweepProgress = {
    running: true,
    totalFiles: 0,
    currentFile: 0,
    currentFileName: '',
    currentStatus: 'listing folders',
    results: [],
    startedAt: new Date().toISOString(),
    completedAt: null,
  };

  // First pass: count all new files across all folders
  const allNewFiles = [];
  for (const folder of folders) {
    try {
      const files = await listFolderFiles(folder.folderId, apiKey);
      if (files.length === 0) continue;
      const fileIds = files.map((f) => f.id);
      const alreadyScanned = await ScannedFile.findAll({
        where: { tenantId, source: 'gdrive', sourceFileId: fileIds },
        attributes: ['sourceFileId'],
        transaction: tx,
      });
      const scannedSet = new Set(alreadyScanned.map((s) => s.sourceFileId));
      const fileNames = files.map((f) => f.name);
      const alreadyScannedByName = await ScannedFile.findAll({
        where: { tenantId, fileName: fileNames, status: { [Op.in]: ['scanned', 'needs_review'] } },
        attributes: ['fileName'],
        transaction: tx,
      });
      const scannedNameSet = new Set(alreadyScannedByName.map((s) => s.fileName));
      const newFiles = files.filter((f) => !scannedSet.has(f.id) && !scannedNameSet.has(f.name));
      allNewFiles.push(...newFiles.map(f => ({ ...f, folderName: folder.name || folder.folderId })));
    } catch (err) {
      console.error(`[Auto-Sweep] Error listing folder "${folder.name || folder.folderId}":`, err.message);
    }
  }

  sweepProgress.totalFiles = allNewFiles.length;
  totalNewFiles = allNewFiles.length;

  // Second pass: process files with progress tracking
  for (let i = 0; i < allNewFiles.length; i++) {
    const file = allNewFiles[i];
    sweepProgress.currentFile = i + 1;
    sweepProgress.currentFileName = file.name;
    sweepProgress.currentStatus = 'scanning';

    try {
      const scanResult = await fetchAndScanFile(file.id, file.name, apiKey, { deferRetry: true }, tx);
      const validation = scanResult.validation || validateScanResult(scanResult);

      let fileStatus;
      if (validation.status === 'failed') {
        fileStatus = 'needs_review';
      } else if (validation.status === 'needs_review') {
        fileStatus = 'scanned';
      } else {
        fileStatus = 'scanned';
      }

      sweepProgress.currentStatus = 'saving';
      const purchase = await savePurchaseFromScan(scanResult, tenantId, tx);

      await ScannedFile.findOrCreate({
        where: { tenantId, source: 'gdrive', sourceFileId: file.id },
        defaults: {
          fileName: file.name,
          fileType: file.mimeType,
          status: fileStatus,
          purchaseId: purchase.id,
          vendorName: scanResult.vendor?.name || null,
          invoiceDate: scanResult.date || null,
          invoiceTotal: scanResult.total || null,
          itemCount: scanResult.items?.length || 0,
          invoiceNumber: scanResult.invoiceNumber || null,
          validationScore: validation.score,
          validationStatus: validation.status,
          validationIssues: JSON.stringify(validation.issues || []),
          scannedAt: new Date(),
        },
        transaction: tx,
      });

      sweepProgress.results.push({
        fileName: file.name,
        status: fileStatus,
        score: validation.score,
        vendor: scanResult.vendor?.name || null,
        total: scanResult.total || 0,
      });

      totalScanned++;
      totalSaved++;

      // Delay between scans to avoid API rate limits
      await new Promise(resolve => setTimeout(resolve, 3000));
    } catch (err) {
      const errorDetail = err.errors ? err.errors.map(e => `${e.path}: ${e.message}`).join('; ') : err.message;
      console.error(`[Auto-Sweep] Failed to scan file "${file.name}":`, errorDetail);

      await ScannedFile.findOrCreate({
        where: { tenantId, source: 'gdrive', sourceFileId: file.id },
        defaults: {
          fileName: file.name,
          fileType: file.mimeType,
          status: 'failed',
          errorMessage: errorDetail.slice(0, 500),
          scannedAt: new Date(),
        },
        transaction: tx,
      }).catch(() => {});

      sweepProgress.results.push({
        fileName: file.name,
        status: 'failed',
        score: 0,
        vendor: null,
        total: 0,
        error: errorDetail.slice(0, 200),
      });

      totalFailed++;
    }
  }

  // Mark sweep as completing
  sweepProgress.currentStatus = 'deduplicating';
  sweepProgress.currentFileName = '';

  // Run deduplication after all files are processed
  let dedupMerged = 0;
  if (totalSaved > 0) {
    try {
      const dedupResult = await deduplicateItems(tenantId, tx);
      dedupMerged = dedupResult.merged || 0;
    } catch (err) {
      console.error('[Auto-Sweep] Deduplication error:', err.message);
    }
  }

  // --- Deferred retry phase: re-process files that scored < 100 ---
  const retryTargets = sweepProgress.results.filter(r => r.status !== 'failed' && r.score < 100);
  let totalRetried = 0;
  let totalRetryImproved = 0;

  if (retryTargets.length > 0) {
    sweepProgress.currentStatus = 'retrying low scores';
    console.log(`[Auto-Sweep] Retry phase: ${retryTargets.length} files scored < 100, retrying...`);

    for (let ri = 0; ri < retryTargets.length; ri++) {
      const target = retryTargets[ri];
      // Find the matching Drive file info
      const driveFile = allNewFiles.find(f => f.name === target.fileName);
      if (!driveFile) continue;

      sweepProgress.currentFile = ri + 1;
      sweepProgress.currentFileName = `(retry) ${target.fileName}`;
      sweepProgress.currentStatus = `retrying ${ri + 1}/${retryTargets.length}`;
      totalRetried++;

      try {
        // Re-scan without deferRetry so the inline retry loop kicks in
        const retryResult = await fetchAndScanFile(driveFile.id, driveFile.name, apiKey, {}, tx);
        const retryValidation = retryResult.validation || validateScanResult(retryResult);

        if (retryValidation.score > target.score) {
          console.log(`[Auto-Sweep] Retry improved "${target.fileName}": ${target.score} -> ${retryValidation.score}`);
          totalRetryImproved++;

          // Update the purchase record with the improved scan
          const scannedRecord = await ScannedFile.findOne({
            where: { tenantId, source: 'gdrive', fileName: target.fileName },
            transaction: tx,
          });
          if (scannedRecord && scannedRecord.purchaseId) {
            // Delete old purchase items and re-save
            const oldPurchase = await Purchase.findByPk(scannedRecord.purchaseId, { transaction: tx });
            if (oldPurchase) {
              await PurchaseItem.destroy({ where: { purchaseId: oldPurchase.id }, transaction: tx });
              await oldPurchase.destroy({ transaction: tx });
            }
            const newPurchase = await savePurchaseFromScan(retryResult, tenantId, tx);

            await scannedRecord.update({
              purchaseId: newPurchase.id,
              status: retryValidation.status === 'failed' ? 'needs_review' : 'scanned',
              vendorName: retryResult.vendor?.name || null,
              invoiceDate: retryResult.date || null,
              invoiceTotal: retryResult.total || null,
              itemCount: retryResult.items?.length || 0,
              invoiceNumber: retryResult.invoiceNumber || null,
              validationScore: retryValidation.score,
              validationStatus: retryValidation.status,
              validationIssues: JSON.stringify(retryValidation.issues || []),
              scannedAt: new Date(),
            }, { transaction: tx });
          }

          // Update progress results entry
          const progressEntry = sweepProgress.results.find(r => r.fileName === target.fileName);
          if (progressEntry) {
            progressEntry.score = retryValidation.score;
            progressEntry.status = retryValidation.status === 'failed' ? 'needs_review' : 'scanned';
            progressEntry.vendor = retryResult.vendor?.name || null;
            progressEntry.total = retryResult.total || 0;
          }
        }

        await new Promise(resolve => setTimeout(resolve, 3000));
      } catch (err) {
        console.error(`[Auto-Sweep] Retry failed for "${target.fileName}":`, err.message);
      }
    }

    console.log(`[Auto-Sweep] Retry phase complete: ${totalRetryImproved}/${totalRetried} improved`);
  }

  const result = {
    foldersChecked: folders.length,
    newFilesFound: totalNewFiles,
    scanned: totalScanned,
    saved: totalSaved,
    failed: totalFailed,
    dedupMerged,
    retried: totalRetried,
    retryImproved: totalRetryImproved,
    timestamp: new Date().toISOString(),
  };

  // Store last sweep result in settings
  await TenantSetting.findOrCreate({
    where: { tenantId, key: 'last_sweep_result' },
    defaults: { value: JSON.stringify(result), isSensitive: false },
    transaction: tx,
  }).then(([setting]) => {
    setting.value = JSON.stringify(result);
    return setting.save({ transaction: tx });
  });

  // Mark sweep as complete
  sweepProgress.running = false;
  sweepProgress.currentStatus = 'complete';
  sweepProgress.completedAt = new Date().toISOString();

  return result;
}

// GET /api/gdrive/sweep-progress — live progress of the current sweep
router.get('/sweep-progress', (req, res) => {
  res.json(sweepProgress);
});

// GET /api/gdrive/folder/:folderId — list files in a Google Drive folder
router.get('/folder/:folderId', async (req, res) => {
  try {
    const apiKey = await withTx(req, (tx) => getGoogleApiKey(1, tx));
    if (!apiKey) {
      return res.status(503).json({
        error: 'Google Drive API key not configured. Go to Inventory Settings.',
      });
    }

    const { folderId } = req.params;
    const files = await listFolderFiles(folderId, apiKey);

    res.json({ files });
  } catch (error) {
    console.error('Error listing Google Drive folder:', error);
    const status = error.statusCode || 500;
    res.status(status).json({ error: error.message || 'Failed to list folder contents' });
  }
});

// POST /api/gdrive/scan-file — fetch a single file from Google Drive and scan it
router.post('/scan-file', async (req, res) => {
  try {
    const { fileId, fileName } = req.body;
    if (!fileId) {
      return res.status(400).json({ error: 'fileId is required' });
    }

    const outcome = await withTx(req, async (tx) => {
      const apiKey = await getGoogleApiKey(1, tx);
      if (!apiKey) {
        return {
          error: {
            code: 503,
            body: { error: 'Google Drive API key not configured. Go to Inventory Settings.' },
          },
        };
      }

      // Check if this file was already scanned successfully
      const existing = await ScannedFile.findOne({
        where: {
          tenantId: 1,
          source: 'gdrive',
          sourceFileId: fileId,
          status: 'scanned',
        },
        transaction: tx,
      });

      if (existing) {
        return {
          result: {
            alreadyProcessed: true,
            existingPurchaseId: existing.purchaseId,
            message: `This file was already processed on ${existing.scannedAt?.toISOString?.() || 'unknown date'}.`,
            scannedFileId: existing.id,
          },
        };
      }

      const result = await fetchAndScanFile(fileId, fileName || 'receipt', apiKey, {}, tx);
      const validation = result.validation || validateScanResult(result);

      // Determine ScannedFile status based on validation
      let fileStatus;
      if (validation.status === 'failed') {
        fileStatus = 'needs_review';
      } else if (validation.status === 'needs_review') {
        fileStatus = 'scanned';
      } else {
        fileStatus = 'scanned';
      }

      // Record scan with validation data
      try {
        await ScannedFile.create(
          {
            tenantId: 1,
            source: 'gdrive',
            sourceFileId: fileId,
            fileName: fileName || 'receipt',
            fileType: null,
            status: fileStatus,
            vendorName: result.vendor?.name || null,
            invoiceDate: result.date || null,
            invoiceTotal: result.total || null,
            itemCount: result.items?.length || 0,
            invoiceNumber: result.invoiceNumber || null,
            validationScore: validation.score,
            validationStatus: validation.status,
            validationIssues: JSON.stringify(validation.issues || []),
            scannedAt: new Date(),
          },
          { transaction: tx }
        );
      } catch (dbErr) {
        // Ignore duplicate constraint errors (file already tracked)
        if (!dbErr.name?.includes('SequelizeUniqueConstraint')) {
          console.error('Failed to record scanned file:', dbErr.message);
        }
      }

      return { result };
    });

    if (outcome.error) return res.status(outcome.error.code).json(outcome.error.body);
    res.json(outcome.result);
  } catch (error) {
    console.error('Error scanning Google Drive file:', error);

    // Record failed scan — best-effort, uses its own transaction if request tx is gone
    const { fileId, fileName } = req.body;
    if (fileId && req.tx) {
      try {
        await ScannedFile.create(
          {
            tenantId: 1,
            source: 'gdrive',
            sourceFileId: fileId,
            fileName: fileName || 'receipt',
            fileType: null,
            status: 'failed',
            errorMessage: error.message,
            scannedAt: new Date(),
          },
          { transaction: req.tx }
        );
      } catch (dbErr) {
        if (!dbErr.name?.includes('SequelizeUniqueConstraint')) {
          console.error('Failed to record failed scan:', dbErr.message);
        }
      }
    }

    if (error.statusCode === 422) {
      return res.status(422).json({
        error: error.message,
        rawResponse: error.rawResponse,
      });
    }
    if (error.message && error.message.includes('API key not configured')) {
      return res.status(503).json({ error: error.message });
    }
    res.status(500).json({ error: error.message || 'Failed to scan file' });
  }
});

// POST /api/gdrive/scan-folder — scan ALL receipts in a folder (batch)
router.post('/scan-folder', async (req, res) => {
  try {
    const { folderId } = req.body;
    if (!folderId) {
      return res.status(400).json({ error: 'folderId is required' });
    }

    const outcome = await withTx(req, async (tx) => {
      const apiKey = await getGoogleApiKey(1, tx);
      if (!apiKey) {
        return {
          error: {
            code: 503,
            body: { error: 'Google Drive API key not configured. Go to Inventory Settings.' },
          },
        };
      }

      // List files
      const files = await listFolderFiles(folderId, apiKey);

      // Check which files were already scanned
      const fileIds = files.map((f) => f.id);
      const alreadyScanned = await ScannedFile.findAll({
        where: {
          tenantId: 1,
          source: 'gdrive',
          sourceFileId: fileIds,
          status: 'scanned',
        },
        attributes: ['sourceFileId'],
        transaction: tx,
      });
      const scannedSet = new Set(alreadyScanned.map((s) => s.sourceFileId));

      // First pass: scan all files (defer retries), skipping already-scanned ones
      const results = [];
      for (const file of files) {
        if (scannedSet.has(file.id)) {
          results.push({ fileName: file.name, success: true, status: 'skipped', reason: 'Already processed' });
          continue;
        }

        try {
          const data = await fetchAndScanFile(file.id, file.name, apiKey, { deferRetry: true }, tx);
          const score = data.validation?.score ?? 100;
          results.push({ fileName: file.name, fileId: file.id, success: true, data, score });
        } catch (err) {
          console.error(`Error scanning file "${file.name}":`, err.message);
          results.push({ fileName: file.name, fileId: file.id, success: false, error: err.message });
        }
      }

      // Second pass: retry files that scored < 100
      const retryTargets = results.filter(r => r.success && r.status !== 'skipped' && r.score < 100);
      for (const target of retryTargets) {
        try {
          const retryData = await fetchAndScanFile(target.fileId, target.fileName, apiKey, {}, tx);
          const retryScore = retryData.validation?.score ?? 100;
          if (retryScore > target.score) {
            target.data = retryData;
            target.score = retryScore;
          }
        } catch (err) {
          console.error(`Retry failed for "${target.fileName}":`, err.message);
        }
      }

      const totalScanned = results.length;
      const totalSuccess = results.filter((r) => r.success && r.status !== 'skipped').length;
      const totalFailed = results.filter((r) => !r.success).length;
      const totalSkipped = results.filter((r) => r.status === 'skipped').length;

      return { result: { results, totalScanned, totalSuccess, totalFailed, totalSkipped } };
    });

    if (outcome.error) return res.status(outcome.error.code).json(outcome.error.body);
    res.json(outcome.result);
  } catch (error) {
    console.error('Error scanning Google Drive folder:', error);
    const status = error.statusCode || 500;
    res.status(status).json({ error: error.message || 'Failed to scan folder' });
  }
});

// POST /api/gdrive/auto-sweep — auto-sweep all configured folders for new files
router.post('/auto-sweep', async (req, res) => {
  try {
    const result = await withTx(req, (tx) => runAutoSweep(1, tx));
    res.json(result);
  } catch (error) {
    console.error('Error running auto-sweep:', error);
    res.status(500).json({ error: error.message || 'Auto-sweep failed' });
  }
});

// GET /api/gdrive/sweep-status — check last sweep status
router.get('/sweep-status', async (req, res) => {
  try {
    const tenantId = 1;

    const response = await withTx(req, async (tx) => {
      // Get last sweep result
      const lastResult = await TenantSetting.findOne({
        where: { tenantId, key: 'last_sweep_result' },
        transaction: tx,
      });

      // Get total scanned files count
      const totalScanned = await ScannedFile.count({
        where: { tenantId, source: 'gdrive', status: 'scanned' },
        transaction: tx,
      });

      // Get total failed files count
      const totalFailed = await ScannedFile.count({
        where: { tenantId, source: 'gdrive', status: 'failed' },
        transaction: tx,
      });

      // Get needs_review count
      const totalNeedsReview = await ScannedFile.count({
        where: { tenantId, source: 'gdrive', status: 'needs_review' },
        transaction: tx,
      });

      // Get count of configured folders
      const foldersSetting = await TenantSetting.findOne({
        where: { tenantId, key: 'gdrive_folders' },
        transaction: tx,
      });
      let folderCount = 0;
      if (foldersSetting?.value) {
        try {
          const folders = JSON.parse(foldersSetting.value);
          folderCount = Array.isArray(folders) ? folders.length : 0;
        } catch {}
      }

      // Check pending new files (files in configured folders not yet scanned)
      let pendingNew = 0;
      if (foldersSetting?.value) {
        try {
          const apiKey = await getGoogleApiKey(tenantId, tx);
          if (apiKey) {
            const folders = JSON.parse(foldersSetting.value);
            for (const folder of folders) {
              try {
                const files = await listFolderFiles(folder.folderId, apiKey);
                const fileIds = files.map((f) => f.id);
                if (fileIds.length > 0) {
                  const alreadyScannedCount = await ScannedFile.count({
                    where: {
                      tenantId,
                      source: 'gdrive',
                      sourceFileId: fileIds,
                    },
                    transaction: tx,
                  });
                  pendingNew += fileIds.length - alreadyScannedCount;
                }
              } catch {
                // Skip folders that fail to list
              }
            }
          }
        } catch {}
      }

      let lastSweep = null;
      if (lastResult?.value) {
        try {
          lastSweep = JSON.parse(lastResult.value);
        } catch {}
      }

      return {
        lastSweep,
        totalScannedFiles: totalScanned,
        totalFailedFiles: totalFailed,
        totalNeedsReview: totalNeedsReview,
        configuredFolders: folderCount,
        pendingNewFiles: pendingNew,
      };
    });

    res.json(response);
  } catch (error) {
    console.error('Error fetching sweep status:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch sweep status' });
  }
});

// Export runAutoSweep and helpers for use by the scheduler and reprocess endpoint
module.exports = router;
module.exports.runAutoSweep = runAutoSweep;
module.exports.fetchAndScanFile = fetchAndScanFile;
module.exports.savePurchaseFromScan = savePurchaseFromScan;
