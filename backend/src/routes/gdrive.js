const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { getGoogleApiKey } = require('../utils/getApiKey');
const { scanReceiptImage } = require('../utils/scanReceipt');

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
 * Helper: list image/pdf files in a Google Drive folder
 */
async function listFolderFiles(folderId, apiKey) {
  const query = encodeURIComponent(`'${folderId}' in parents`);
  const fields = encodeURIComponent('files(id,name,mimeType,thumbnailLink,createdTime)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&key=${apiKey}`;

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
  const files = (data.files || []).filter((f) =>
    f.mimeType.startsWith('image/') || f.mimeType === 'application/pdf'
  );

  return files;
}

/**
 * Helper: fetch a file from Google Drive and scan it
 */
async function fetchAndScanFile(fileId, fileName, apiKey) {
  // Fetch file content
  const fileUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&key=${apiKey}`;
  const response = await fetch(fileUrl);

  if (!response.ok) {
    throw new Error(`Failed to download file "${fileName}": ${response.status} ${response.statusText}`);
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

  // Scan with Claude Vision
  const result = await scanReceiptImage(base64Data, mediaType, receiptImageUrl);
  return result;
}

// GET /api/gdrive/folder/:folderId — list files in a Google Drive folder
router.get('/folder/:folderId', async (req, res) => {
  try {
    const apiKey = await getGoogleApiKey();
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
    const apiKey = await getGoogleApiKey();
    if (!apiKey) {
      return res.status(503).json({
        error: 'Google Drive API key not configured. Go to Inventory Settings.',
      });
    }

    const { fileId, fileName } = req.body;
    if (!fileId) {
      return res.status(400).json({ error: 'fileId is required' });
    }

    const result = await fetchAndScanFile(fileId, fileName || 'receipt', apiKey);
    res.json(result);
  } catch (error) {
    console.error('Error scanning Google Drive file:', error);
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
    const apiKey = await getGoogleApiKey();
    if (!apiKey) {
      return res.status(503).json({
        error: 'Google Drive API key not configured. Go to Inventory Settings.',
      });
    }

    const { folderId } = req.body;
    if (!folderId) {
      return res.status(400).json({ error: 'folderId is required' });
    }

    // List files
    const files = await listFolderFiles(folderId, apiKey);

    // Scan each file
    const results = [];
    for (const file of files) {
      try {
        const data = await fetchAndScanFile(file.id, file.name, apiKey);
        results.push({ fileName: file.name, success: true, data });
      } catch (err) {
        console.error(`Error scanning file "${file.name}":`, err.message);
        results.push({ fileName: file.name, success: false, error: err.message });
      }
    }

    const totalScanned = results.length;
    const totalSuccess = results.filter((r) => r.success).length;
    const totalFailed = results.filter((r) => !r.success).length;

    res.json({ results, totalScanned, totalSuccess, totalFailed });
  } catch (error) {
    console.error('Error scanning Google Drive folder:', error);
    const status = error.statusCode || 500;
    res.status(status).json({ error: error.message || 'Failed to scan folder' });
  }
});

module.exports = router;
