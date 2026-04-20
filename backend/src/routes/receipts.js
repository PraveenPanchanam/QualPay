const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { scanReceiptImage } = require('../utils/scanReceipt');
const { validateScanResult } = require('../utils/validateScan');
const { ScannedFile } = require('../models');
const { withTx } = require('../utils/withTx');

// Multer setup for file uploads
const storage = multer.diskStorage({
  destination: '/app/receipts',
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname),
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// Detect media type from buffer or filename
function detectMediaType(buffer, filename) {
  if (buffer && buffer.length >= 4) {
    // Check magic bytes
    if (buffer[0] === 0xFF && buffer[1] === 0xD8) return 'image/jpeg';
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) return 'image/png';
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) return 'image/gif';
    if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46) return 'image/webp';
  }

  if (filename) {
    const ext = path.extname(filename).toLowerCase();
    const extMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
    };
    if (extMap[ext]) return extMap[ext];
  }

  return 'image/jpeg'; // default
}

// POST /api/receipts/scan — accept receipt image and return structured extraction
router.post('/scan', upload.single('image'), async (req, res) => {
  try {
    let base64Data = null;
    let mediaType = 'image/jpeg';
    let receiptImageUrl = null;

    // Method a) File upload via multer
    if (req.file) {
      const filePath = req.file.path;
      const fileBuffer = fs.readFileSync(filePath);
      base64Data = fileBuffer.toString('base64');
      mediaType = detectMediaType(fileBuffer, req.file.originalname);
      receiptImageUrl = `/receipts/${req.file.filename}`;
    }
    // Method b) URL
    else if (req.body.url) {
      let imageUrl = req.body.url;

      // Google Drive URL conversion
      const driveMatch = imageUrl.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([a-zA-Z0-9_-]+)/);
      if (driveMatch) {
        const fileId = driveMatch[1];
        // Use the export=download URL, then handle confirmation redirect
        imageUrl = `https://drive.google.com/uc?export=download&id=${fileId}`;
      }

      // Dropbox URL conversion (change dl=0 to dl=1 for direct download)
      if (imageUrl.includes('dropbox.com') && imageUrl.includes('dl=0')) {
        imageUrl = imageUrl.replace('dl=0', 'dl=1');
      }

      // Fetch the image (follow redirects)
      let response = await fetch(imageUrl, { redirect: 'follow' });

      // Google Drive large file confirmation handling
      if (driveMatch && response.headers.get('content-type')?.includes('text/html')) {
        // Extract confirm token from HTML response
        const html = await response.text();
        const confirmMatch = html.match(/confirm=([a-zA-Z0-9_-]+)/);
        if (confirmMatch) {
          const confirmUrl = `https://drive.google.com/uc?export=download&confirm=${confirmMatch[1]}&id=${driveMatch[1]}`;
          response = await fetch(confirmUrl, { redirect: 'follow' });
        } else {
          return res.status(400).json({ error: 'Google Drive file may not be publicly shared. Set sharing to "Anyone with the link can view".' });
        }
      }

      if (!response.ok) {
        return res.status(400).json({ error: `Failed to fetch image from URL: ${response.status} ${response.statusText}` });
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      base64Data = buffer.toString('base64');
      mediaType = detectMediaType(buffer, imageUrl);

      // Save to disk
      const filename = Date.now() + '-url-download' + (mediaType === 'image/png' ? '.png' : '.jpg');
      const savePath = path.join('/app/receipts', filename);
      fs.writeFileSync(savePath, buffer);
      receiptImageUrl = `/receipts/${filename}`;
    }
    // Method c) Base64 image data
    else if (req.body.imageData) {
      base64Data = req.body.imageData;
      // Strip data URI prefix if present
      if (base64Data.includes(',')) {
        const parts = base64Data.split(',');
        const header = parts[0];
        base64Data = parts[1];
        // Extract media type from data URI
        const typeMatch = header.match(/data:([^;]+)/);
        if (typeMatch) {
          mediaType = typeMatch[1];
        }
      }

      // Save to disk
      const ext = mediaType === 'image/png' ? '.png' : '.jpg';
      const filename = Date.now() + '-base64' + ext;
      const savePath = path.join('/app/receipts', filename);
      fs.writeFileSync(savePath, Buffer.from(base64Data, 'base64'));
      receiptImageUrl = `/receipts/${filename}`;
    } else {
      return res.status(400).json({
        error: 'No image provided. Upload a file, provide a URL, or send base64 imageData.',
      });
    }

    // Generate MD5 hash of the image data for duplicate detection
    const contentHash = crypto.createHash('md5').update(base64Data).digest('hex');

    // Determine source type
    const source = req.file ? 'upload' : (req.body.imageData ? 'camera' : 'upload');

    const outcome = await withTx(req, async (tx) => {
      // Check if this exact content was already processed
      const existing = await ScannedFile.findOne({
        where: {
          tenantId: 1,
          sourceFileId: contentHash,
          status: 'scanned',
        },
        transaction: tx,
      });

      if (existing) {
        return {
          alreadyProcessed: true,
          existingPurchaseId: existing.purchaseId,
          message: `This receipt was already processed on ${existing.scannedAt?.toISOString?.() || 'unknown date'}.`,
          scannedFileId: existing.id,
        };
      }

      // Use shared scan utility (pass fileName + tx for enhanced retry)
      const fileName = req.file?.originalname || req.body.url || 'camera-capture';
      const result = await scanReceiptImage(base64Data, mediaType, receiptImageUrl, { fileName, tx });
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

      // Create ScannedFile record for tracking with validation data
      try {
        await ScannedFile.create(
          {
            tenantId: 1,
            source,
            sourceFileId: contentHash,
            fileName: typeof fileName === 'string' ? fileName.substring(0, 255) : 'receipt',
            fileType: mediaType,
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
        // Ignore duplicate constraint errors
        if (!dbErr.name?.includes('SequelizeUniqueConstraint')) {
          console.error('Failed to record scanned file:', dbErr.message);
        }
      }

      return result;
    });

    res.json(outcome);
  } catch (error) {
    console.error('Error scanning receipt:', error);
    if (error.statusCode === 422) {
      return res.status(422).json({
        error: error.message,
        rawResponse: error.rawResponse,
      });
    }
    if (error.message && error.message.includes('API key not configured')) {
      return res.status(503).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to scan receipt' });
  }
});

module.exports = router;
