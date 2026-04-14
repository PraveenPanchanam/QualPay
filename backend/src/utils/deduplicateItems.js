const { ItemCatalog, PurchaseItem } = require('../models');
const sequelize = require('../database');
const { Op } = require('sequelize');

// UPCs that are garbage / placeholder values and should be ignored
const GARBAGE_UPCS = new Set([
  '0000000000000', '0', '00000000', '000000000000', '0000000000',
  '', null, undefined,
]);

function isValidUpc(upc) {
  if (!upc) return false;
  const trimmed = String(upc).trim();
  if (GARBAGE_UPCS.has(trimmed)) return false;
  if (/^0+$/.test(trimmed)) return false;
  return trimmed.length > 0;
}

/**
 * Count how many "useful" metadata fields an item has.
 * Used to pick the best primary item from a duplicate group.
 */
function metadataScore(item) {
  const fields = ['name', 'description', 'brand', 'upc', 'sku', 'defaultSize'];
  let score = 0;
  for (const f of fields) {
    const val = item[f];
    if (val !== null && val !== undefined && String(val).trim() !== '') {
      score++;
    }
  }
  return score;
}

/**
 * Find duplicate groups among all catalog items for a tenant.
 * Returns an array of groups, each group is an array of item instances.
 */
async function findDuplicateGroups(tenantId = 1, tx) {
  const allItems = await ItemCatalog.findAll({
    where: { tenantId },
    order: [['id', 'ASC']],
    transaction: tx,
  });

  // Track which item IDs have already been assigned to a group
  const assigned = new Set();
  const groups = []; // each entry: { items: [ItemCatalog...], reason: string }

  // --- Strategy 1: Exact name match (case-insensitive) ---
  const nameMap = new Map(); // lowercase name -> [items]
  for (const item of allItems) {
    const key = (item.name || '').toLowerCase().trim();
    if (!key) continue;
    if (!nameMap.has(key)) nameMap.set(key, []);
    nameMap.get(key).push(item);
  }
  for (const [, items] of nameMap) {
    if (items.length > 1) {
      const ids = items.map(i => i.id);
      groups.push({ items, reason: 'exact name', ids });
      ids.forEach(id => assigned.add(id));
    }
  }

  // --- Strategy 2: UPC match (same valid UPC, different items not yet grouped) ---
  const upcMap = new Map(); // upc -> [items]
  for (const item of allItems) {
    if (!isValidUpc(item.upc)) continue;
    const key = String(item.upc).trim();
    if (!upcMap.has(key)) upcMap.set(key, []);
    upcMap.get(key).push(item);
  }
  for (const [, items] of upcMap) {
    if (items.length > 1) {
      // Filter out items already in a group
      const unassigned = items.filter(i => !assigned.has(i.id));
      if (unassigned.length > 1) {
        const ids = unassigned.map(i => i.id);
        groups.push({ items: unassigned, reason: 'UPC match', ids });
        ids.forEach(id => assigned.add(id));
      } else if (unassigned.length === 1) {
        // One item is unassigned but another with same UPC is in a group - merge into that group
        const alreadyGrouped = items.find(i => assigned.has(i.id));
        if (alreadyGrouped) {
          const existingGroup = groups.find(g => g.ids.includes(alreadyGrouped.id));
          if (existingGroup && !existingGroup.ids.includes(unassigned[0].id)) {
            existingGroup.items.push(unassigned[0]);
            existingGroup.ids.push(unassigned[0].id);
            assigned.add(unassigned[0].id);
          }
        }
      }
    }
  }

  // --- Strategy 3: SKU match within same vendor ---
  const skuVendorMap = new Map(); // "sku|vendorId" -> [items]
  for (const item of allItems) {
    if (!item.sku || !String(item.sku).trim()) continue;
    if (!item.lastVendorId) continue;
    const key = `${String(item.sku).trim().toLowerCase()}|${item.lastVendorId}`;
    if (!skuVendorMap.has(key)) skuVendorMap.set(key, []);
    skuVendorMap.get(key).push(item);
  }
  for (const [, items] of skuVendorMap) {
    if (items.length > 1) {
      const unassigned = items.filter(i => !assigned.has(i.id));
      if (unassigned.length > 1) {
        const ids = unassigned.map(i => i.id);
        groups.push({ items: unassigned, reason: 'SKU match (same vendor)', ids });
        ids.forEach(id => assigned.add(id));
      }
    }
  }

  // --- Strategy 4: Fuzzy name match (one name contains the other + same brand/category) ---
  const remaining = allItems.filter(i => !assigned.has(i.id));
  const usedInFuzzy = new Set();

  for (let i = 0; i < remaining.length; i++) {
    if (usedInFuzzy.has(remaining[i].id)) continue;
    const a = remaining[i];
    const aName = (a.name || '').toLowerCase().trim();
    if (!aName || aName.length < 3) continue; // too short to fuzzy-match reliably

    const fuzzyGroup = [a];

    for (let j = i + 1; j < remaining.length; j++) {
      if (usedInFuzzy.has(remaining[j].id)) continue;
      const b = remaining[j];
      const bName = (b.name || '').toLowerCase().trim();
      if (!bName || bName.length < 3) continue;

      // Check containment
      const contained = aName.includes(bName) || bName.includes(aName);
      if (!contained) continue;

      // Extra guard: if both have brands, they must match
      if (a.brand && b.brand) {
        if (a.brand.toLowerCase().trim() !== b.brand.toLowerCase().trim()) continue;
      }

      // Extra guard: if both have categories, they should match
      if (a.category && b.category) {
        if (a.category.toLowerCase().trim() !== b.category.toLowerCase().trim()) continue;
      }

      fuzzyGroup.push(b);
    }

    if (fuzzyGroup.length > 1) {
      const ids = fuzzyGroup.map(item => item.id);
      groups.push({ items: fuzzyGroup, reason: 'fuzzy name + same brand/category', ids });
      ids.forEach(id => {
        assigned.add(id);
        usedInFuzzy.add(id);
      });
    }
  }

  return groups;
}

/**
 * Recalculate cost tracking fields for an item from all its purchase_items.
 */
async function recalcCostFields(itemId, tx) {
  const purchaseItems = await PurchaseItem.findAll({
    where: { itemId },
    transaction: tx,
  });

  if (purchaseItems.length === 0) return {};

  const prices = purchaseItems
    .map(pi => parseFloat(pi.unitPrice))
    .filter(p => !isNaN(p) && p > 0);

  if (prices.length === 0) return { totalPurchaseCount: purchaseItems.length };

  const sum = prices.reduce((a, b) => a + b, 0);
  const avg = sum / prices.length;
  const min = Math.min(...prices);
  const max = Math.max(...prices);

  // Find the most recent purchase date
  const { Purchase } = require('../models');
  const purchaseIds = [...new Set(purchaseItems.map(pi => pi.purchaseId))];
  let lastDate = null;
  let lastVendorId = null;
  let lastPrice = null;

  if (purchaseIds.length > 0) {
    const latestPurchase = await Purchase.findOne({
      where: { id: purchaseIds },
      order: [['date', 'DESC']],
      transaction: tx,
    });
    if (latestPurchase) {
      lastDate = latestPurchase.date;
      lastVendorId = latestPurchase.vendorId;
      // Find the price from this purchase
      const latestPi = purchaseItems.find(pi => pi.purchaseId === latestPurchase.id);
      if (latestPi) lastPrice = parseFloat(latestPi.unitPrice);
    }
  }

  return {
    avgPurchasePrice: Math.round(avg * 100) / 100,
    minPurchasePrice: Math.round(min * 100) / 100,
    maxPurchasePrice: Math.round(max * 100) / 100,
    lastPurchasePrice: lastPrice ? Math.round(lastPrice * 100) / 100 : null,
    lastPurchaseDate: lastDate,
    lastVendorId,
    totalPurchaseCount: purchaseItems.length,
  };
}

/**
 * PREVIEW duplicates — finds groups but does NOT delete anything.
 * Returns proposed merge groups for admin review.
 */
async function previewDuplicates(tenantId = 1, tx) {
  const totalItems = await ItemCatalog.count({ where: { tenantId }, transaction: tx });
  const groups = await findDuplicateGroups(tenantId, tx);

  const proposals = groups.map((group, idx) => {
    const { items, reason } = group;
    const sorted = [...items].sort((a, b) => {
      const diff = metadataScore(b) - metadataScore(a);
      if (diff !== 0) return diff;
      return a.id - b.id;
    });
    const primary = sorted[0];
    const duplicates = sorted.slice(1);

    return {
      groupId: idx,
      reason,
      primary: {
        id: primary.id,
        name: primary.name,
        description: primary.description,
        brand: primary.brand,
        upc: primary.upc,
        sku: primary.sku,
        category: primary.category,
        defaultSize: primary.defaultSize,
        metadataScore: metadataScore(primary),
      },
      duplicates: duplicates.map(d => ({
        id: d.id,
        name: d.name,
        description: d.description,
        brand: d.brand,
        upc: d.upc,
        sku: d.sku,
        category: d.category,
        defaultSize: d.defaultSize,
        metadataScore: metadataScore(d),
      })),
    };
  });

  return {
    totalItems,
    duplicateGroups: proposals.length,
    totalDuplicates: proposals.reduce((s, p) => s + p.duplicates.length, 0),
    proposals,
  };
}

/**
 * APPLY merge for specific approved groups.
 * Only merges the group IDs the admin approved — does NOT touch unapproved groups.
 *
 * @param {number[]} approvedGroupIds — array of groupId values from previewDuplicates
 * @param {number} tenantId
 * @param {Transaction} [tx] — optional request transaction
 */
async function applyMerge(approvedGroupIds, tenantId = 1, tx) {
  // Re-fetch the current duplicate groups (state may have changed since preview)
  const groups = await findDuplicateGroups(tenantId, tx);
  const totalBefore = await ItemCatalog.count({ where: { tenantId }, transaction: tx });
  const report = [];

  for (const groupIdx of approvedGroupIds) {
    const group = groups[groupIdx];
    if (!group) continue;

    const { items, reason } = group;
    const sorted = [...items].sort((a, b) => {
      const diff = metadataScore(b) - metadataScore(a);
      if (diff !== 0) return diff;
      return a.id - b.id;
    });

    const primary = sorted[0];
    const duplicates = sorted.slice(1);
    if (duplicates.length === 0) continue;

    // Merge metadata from duplicates into primary
    const mergeFields = ['description', 'brand', 'upc', 'sku', 'defaultSize', 'defaultUnit', 'category'];
    const updates = {};
    for (const field of mergeFields) {
      const primaryVal = primary[field];
      if (!primaryVal || String(primaryVal).trim() === '') {
        for (const dup of duplicates) {
          const dupVal = dup[field];
          if (dupVal && String(dupVal).trim() !== '') {
            updates[field] = dupVal;
            break;
          }
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      await primary.update(updates, { transaction: tx });
    }

    // Reassign all purchase_items from duplicates to primary
    const dupIds = duplicates.map(d => d.id);
    await PurchaseItem.update(
      { itemId: primary.id },
      { where: { itemId: dupIds }, transaction: tx }
    );

    // Recalculate cost fields
    const costFields = await recalcCostFields(primary.id, tx);
    if (Object.keys(costFields).length > 0) {
      await primary.update(costFields, { transaction: tx });
    }

    // Delete duplicate items
    await ItemCatalog.destroy({ where: { id: dupIds }, transaction: tx });

    report.push({
      primary: { id: primary.id, name: primary.name },
      absorbed: dupIds,
      reason,
    });
  }

  const totalAfter = await ItemCatalog.count({ where: { tenantId }, transaction: tx });

  return {
    totalBefore,
    totalAfter,
    merged: totalBefore - totalAfter,
    approvedGroups: approvedGroupIds.length,
    groups: report,
  };
}

/**
 * Legacy function — kept for backward compatibility.
 * Now calls preview + apply all.
 */
async function deduplicateItems(tenantId = 1, tx) {
  const preview = await previewDuplicates(tenantId, tx);
  if (preview.proposals.length === 0) {
    return { totalBefore: preview.totalItems, totalAfter: preview.totalItems, merged: 0, groups: [] };
  }
  const allGroupIds = preview.proposals.map(p => p.groupId);
  return applyMerge(allGroupIds, tenantId, tx);
}

/**
 * Find a matching item in the catalog for incoming item data.
 * Called during receipt scanning to prevent creating duplicates.
 *
 * @param {object} itemData - { name, description, brand, upc, sku }
 * @param {Transaction} [tx] — optional request transaction
 * @returns {ItemCatalog|null} Matching catalog item, or null
 */
async function findMatchingItem(itemData, tx) {
  if (!itemData || !itemData.name) return null;

  // Priority 1: Exact UPC match (strongest signal)
  if (isValidUpc(itemData.upc)) {
    const byUpc = await ItemCatalog.findOne({
      where: { upc: String(itemData.upc).trim() },
      transaction: tx,
    });
    if (byUpc) return byUpc;
  }

  // Priority 2: Exact SKU match
  if (itemData.sku && String(itemData.sku).trim()) {
    const bySku = await ItemCatalog.findOne({
      where: { sku: String(itemData.sku).trim() },
      transaction: tx,
    });
    if (bySku) return bySku;
  }

  // Priority 3: Exact name match (case-insensitive)
  const searchName = itemData.name.toLowerCase().trim();
  const byExactName = await ItemCatalog.findOne({
    where: sequelize.where(
      sequelize.fn('LOWER', sequelize.col('name')),
      searchName
    ),
    transaction: tx,
  });
  if (byExactName) return byExactName;

  // Priority 4: Fuzzy name match — one name contains the other
  const allItems = await ItemCatalog.findAll({ transaction: tx });
  for (const existing of allItems) {
    const existingName = (existing.name || '').toLowerCase().trim();
    if (!existingName) continue;

    const contained = searchName.includes(existingName) || existingName.includes(searchName);
    if (!contained) continue;

    // Extra check: if brands are both present, they should match
    if (itemData.brand && existing.brand) {
      if (itemData.brand.toLowerCase().trim() !== existing.brand.toLowerCase().trim()) continue;
    }

    return existing;
  }

  return null; // No match found
}

module.exports = { deduplicateItems, previewDuplicates, applyMerge, findMatchingItem };
