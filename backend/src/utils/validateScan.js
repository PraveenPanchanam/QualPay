/**
 * Validate a scan result for data quality.
 * Returns { valid: boolean, score: 0-100, status, issues: [], warnings: [] }
 *
 * CRITICAL issues (valid=false if any):
 * - No vendor name or vendor name is generic/garbage (single char, "null", numbers only)
 * - Zero items extracted
 * - No date
 *
 * IMPORTANT issues (reduce score):
 * - Items with no name or name is "-" or "null" or "Custom Item"
 * - Items with no unitPrice or unitPrice=0
 * - Items with no quantity or quantity=0
 * - Total is null or 0
 * - Subtotal + tax doesn't approximately match total (>5% deviation)
 * - Sum of item totalPrices doesn't approximately match the invoice total (>10% deviation)
 *
 * WARNINGS (informational):
 * - Missing UPC/SKU on items
 * - Missing brand on items
 * - Negative prices (could be credits/returns -- valid but flagged)
 * - Very high single item price (>$5000 -- possible OCR error)
 */
function validateScanResult(scanResult) {
  const issues = [];
  const warnings = [];
  let score = 100;

  // --- VENDOR CHECK ---
  const vendorName = scanResult.vendor?.name || scanResult.vendor || '';
  if (!vendorName || vendorName.length < 2) {
    issues.push({ field: 'vendor', severity: 'critical', message: 'No vendor name detected' });
    score -= 30;
  } else if (/^[0-9]+$/.test(vendorName) || ['null', 'undefined', 'n/a', '-'].includes(vendorName.toLowerCase())) {
    issues.push({ field: 'vendor', severity: 'critical', message: `Invalid vendor name: "${vendorName}"` });
    score -= 30;
  }

  // --- DATE CHECK ---
  if (!scanResult.date) {
    issues.push({ field: 'date', severity: 'critical', message: 'No invoice date detected' });
    score -= 15;
  }

  // --- ITEMS CHECK ---
  const items = scanResult.items || [];
  if (items.length === 0) {
    issues.push({ field: 'items', severity: 'critical', message: 'No line items detected' });
    score -= 30;
  } else {
    // Check each item
    let badNames = 0, zeroPrices = 0, zeroQty = 0, negativeItems = 0;

    for (const item of items) {
      const name = (item.name || '').trim();
      if (!name || name === '-' || name.toLowerCase() === 'null' || name.toLowerCase() === 'custom item') {
        badNames++;
      }
      if (!item.unitPrice && item.unitPrice !== 0) zeroPrices++;
      if (Number(item.unitPrice) === 0 && Number(item.totalPrice) === 0) zeroPrices++;
      if (!item.quantity || Number(item.quantity) === 0) zeroQty++;
      if (Number(item.totalPrice) < 0) negativeItems++;
      if (Number(item.unitPrice) > 5000) {
        warnings.push({ field: 'item', message: `Unusually high price: "${name}" at $${item.unitPrice}` });
      }
    }

    if (badNames > 0) {
      const pct = Math.round((badNames / items.length) * 100);
      issues.push({ field: 'items', severity: 'important', message: `${badNames} of ${items.length} items have no name (${pct}%)` });
      score -= Math.min(25, badNames * 5);
    }
    if (zeroPrices > 0) {
      issues.push({ field: 'prices', severity: 'important', message: `${zeroPrices} items have no price` });
      score -= Math.min(15, zeroPrices * 3);
    }
    if (zeroQty > 0) {
      issues.push({ field: 'quantities', severity: 'important', message: `${zeroQty} items have no quantity` });
      score -= Math.min(10, zeroQty * 2);
    }
    if (negativeItems > 0) {
      warnings.push({ field: 'items', message: `${negativeItems} items have negative prices (credits/returns)` });
    }

    // Check missing metadata
    const noUpc = items.filter(i => !i.upc).length;
    const noBrand = items.filter(i => !i.brand).length;
    if (noUpc === items.length) warnings.push({ field: 'upc', message: 'No UPC codes detected on any items' });
    if (noBrand === items.length) warnings.push({ field: 'brand', message: 'No brand names detected on any items' });
  }

  // --- TOTALS CHECK ---
  const total = Number(scanResult.total) || 0;
  const subtotal = Number(scanResult.subtotal) || 0;
  const tax = Number(scanResult.tax) || 0;

  if (total === 0) {
    issues.push({ field: 'total', severity: 'important', message: 'Invoice total is zero or missing' });
    score -= 15;
  }

  // Check subtotal + tax ~= total
  if (total > 0 && subtotal > 0) {
    const computedTotal = subtotal + tax;
    const deviation = Math.abs(computedTotal - total) / total;
    if (deviation > 0.05) {
      issues.push({ field: 'total', severity: 'important', message: `Subtotal ($${subtotal}) + Tax ($${tax}) = $${computedTotal.toFixed(2)}, but total is $${total} (${(deviation * 100).toFixed(1)}% off)` });
      score -= 10;
    }
  }

  // Check sum of line items ~= total
  if (total > 0 && items.length > 0) {
    const itemSum = items.reduce((s, i) => s + Math.abs(Number(i.totalPrice) || 0), 0);
    if (itemSum > 0) {
      const deviation = Math.abs(itemSum - Math.abs(total)) / Math.abs(total);
      if (deviation > 0.10) {
        issues.push({ field: 'total', severity: 'warning', message: `Sum of items ($${itemSum.toFixed(2)}) differs from total ($${total}) by ${(deviation * 100).toFixed(1)}%` });
        score -= 5;
      }
    }
  }

  score = Math.max(0, score);
  const hasCritical = issues.some(i => i.severity === 'critical');

  return {
    valid: !hasCritical && score >= 50,
    score,
    status: hasCritical ? 'failed' : score >= 80 ? 'complete' : score >= 50 ? 'needs_review' : 'failed',
    issues,
    warnings,
  };
}

module.exports = { validateScanResult };
