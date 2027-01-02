// posterCard
import { isEmptyValue, iconPath, hasTalent, toRoman, marchSuffixes, armamentSlotsFor, getAbilityTier, armamentStatColumns, pairCount, skinKeysFor, getSkinInfo, vipIconPath } from "../game/reference.js";
import { getEquipmentRarityByName, EQUIPMENT_SLOTS, isMarchEmpty } from "./equipment.js";
import { formatNumber } from "../shared/common.js";
import { loadScanStats, loadPlayerProfile, loadCityHallLevel, getAccountType, loadGovernorEquipment, loadGovernorArmaments, loadGovernorSkins } from "../data/queries.js";

const POSTER_WIDTH = 860;
const POSTER_PAD_X = 40;
const POSTER_RARITY_COLORS = {
  gray: "#8a8a8a",
  green: "#4caf50",
  blue: "#2196f3",
  purple: "#9c6ade",
  gold: "#e0b23c",
  unknown: "#665a99",
  empty: "#443a70",
};

function posterRoundRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function posterText(context, text, x, y, font, color, align = "center") {
  context.font = font;
  context.fillStyle = color;
  context.textAlign = align;
  context.textBaseline = "middle";
  context.fillText(text, x, y);
}

function posterTruncate(context, text, font, maxWidth) {
  context.font = font;
  const string = String(text ?? "");
  if (context.measureText(string).width <= maxWidth) return string;
  let truncated = string;
  while (truncated.length > 1 && context.measureText(truncated + "…").width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return truncated + "…";
}

function loadImageSafe(source) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = source;
  });
}

function drawPosterBackground(context, width, height) {
  const grad = context.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#0b0a1e");
  grad.addColorStop(0.35, "#191340");
  grad.addColorStop(1, "#241a52");
  context.fillStyle = grad;
  context.fillRect(0, 0, width, height);

  let seed = 42;
  const nextRandom = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  context.fillStyle = "rgba(255,255,255,0.65)";
  const starCount = Math.round((width * Math.min(height, 900)) / 6500);
  for (let index = 0; index < starCount; index++) {
    const x = nextRandom() * width;
    const y = nextRandom() * height;
    const radius = nextRandom() < 0.85 ? 1 : 1.7;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  context.fillStyle = "#100c28";
  context.beginPath();
  context.moveTo(0, 210);
  context.lineTo(0, 130);
  context.lineTo(width * 0.12, 95);
  context.lineTo(width * 0.24, 140);
  context.lineTo(width * 0.38, 60);
  context.lineTo(width * 0.5, 120);
  context.lineTo(width * 0.64, 70);
  context.lineTo(width * 0.78, 145);
  context.lineTo(width * 0.9, 55);
  context.lineTo(width, 100);
  context.lineTo(width, 210);
  context.closePath();
  context.globalAlpha = 0.9;
  context.fill();
  context.globalAlpha = 1;
}

function drawFrostedBox(context, x, y, width, height, radius = 12) {
  const scale = context.getTransform ? context.getTransform().a : 1;
  context.save();
  posterRoundRect(context, x, y, width, height, radius);
  context.clip();
  if ("filter" in context) {
    const pad = 8;
    context.filter = "blur(6px)";
    context.drawImage(
      context.canvas,
      (x - pad) * scale,
      (y - pad) * scale,
      (width + pad * 2) * scale,
      (height + pad * 2) * scale,
      x - pad,
      y - pad,
      width + pad * 2,
      height + pad * 2,
    );
    context.filter = "none";
  }
  const sheen = context.createLinearGradient(x, y, x, y + height);
  sheen.addColorStop(0, "rgba(255,255,255,0.14)");
  sheen.addColorStop(1, "rgba(255,255,255,0.04)");
  context.fillStyle = sheen;
  context.fillRect(x, y, width, height);
  context.restore();

  posterRoundRect(context, x + 0.5, y + 0.5, width - 1, height - 1, radius);
  context.strokeStyle = "rgba(255,255,255,0.2)";
  context.lineWidth = 1;
  context.stroke();
}

function drawIconTile(context, image, x, y, size, borderColor) {
  posterRoundRect(context, x, y, size, size, 8);
  context.fillStyle = "rgba(255,255,255,0.07)";
  context.fill();
  context.strokeStyle = borderColor || "rgba(255,255,255,0.25)";
  context.lineWidth = 1.5;
  context.stroke();
  if (image) {
    context.save();
    posterRoundRect(context, x + 2, y + 2, size - 4, size - 4, 6);
    context.clip();
    context.drawImage(image, x + 2, y + 2, size - 4, size - 4);
    context.restore();
  } else {
    posterText(
      context,
      "—",
      x + size / 2,
      y + size / 2,
      "13px sans-serif",
      "rgba(255,255,255,0.35)",
    );
  }
}

function drawPlainIcon(context, image, x, y, size) {
  if (!image) return;
  context.save();
  context.shadowColor = "rgba(0,0,0,0.55)";
  context.shadowBlur = 8;
  context.drawImage(image, x, y, size, size);
  context.restore();
}

function measurePillWidth(context, label, font) {
  context.font = font;
  return context.measureText(label).width + 20;
}

function drawArmamentCard(context, iconMap, armament, cellX, topY, cellWidth, iconSize) {
  let y = topY;

  const nameFont = "700 14px 'DM Sans', sans-serif";
  const image = iconMap.get(armament.icon);
  const iconGap = image ? 8 : 0;
  const iconWidth = image ? iconSize : 0;
  const nameString = posterTruncate(
    context,
    armament.name,
    nameFont,
    cellWidth - 12 - iconWidth - iconGap,
  );
  context.font = nameFont;
  const nameWidth = context.measureText(nameString).width;
  const startX = cellX - (iconWidth + iconGap + nameWidth) / 2;
  if (image) drawPlainIcon(context, image, startX, y, iconSize);
  posterText(
    context,
    nameString,
    startX + iconWidth + iconGap,
    y + iconSize / 2,
    nameFont,
    "#f3f1ff",
    "left",
  );
  y += iconSize + 6;

  if (armament.inscriptions.length) {
    const pillFont = "600 10px 'DM Sans', sans-serif";
    const pillHeight = 18;
    const gapX = 6;
    const gapY = 6;
    const maxWidth = cellWidth - 10;
    const pills = armament.inscriptions.map((inscription) => {
      const label = inscription.label;
      return {
        label,
        tier: inscription.tier,
        w: measurePillWidth(context, label, pillFont),
      };
    });
    const lines = [];
    let line = [];
    let lineWidth = 0;
    pills.forEach((pill) => {
      const addWidth = pill.w + (line.length ? gapX : 0);
      if (lineWidth + addWidth > maxWidth && line.length) {
        lines.push(line);
        line = [];
        lineWidth = 0;
      }
      line.push(pill);
      lineWidth += pill.w + (line.length > 1 ? gapX : 0);
    });
    if (line.length) lines.push(line);

    lines.forEach((linePills) => {
      const totalLineWidth = linePills.reduce((total, pill) => total + pill.w, 0) + gapX * (linePills.length - 1);
      let x = cellX - totalLineWidth / 2;
      linePills.forEach((pill) => {
        posterRoundRect(context, x, y, pill.w, pillHeight, pillHeight / 2);
        context.fillStyle =
          POSTER_RARITY_COLORS[pill.tier] || POSTER_RARITY_COLORS.unknown;
        context.fill();
        posterText(
          context,
          pill.label,
          x + pill.w / 2,
          y + pillHeight / 2 + 0.5,
          pillFont,
          "#0b0a1e",
        );
        x += pill.w + gapX;
      });
      y += pillHeight + gapY;
    });
    y += 2;
  }

  armament.stats.forEach((stat) => {
    const statString = posterTruncate(
      context,
      `${stat.name} +${stat.val}%`,
      "11px 'DM Sans', sans-serif",
      cellWidth - 12,
    );
    posterText(
      context,
      statString,
      cellX,
      y + 7,
      "11px 'DM Sans', sans-serif",
      "#8fe3ac",
    );
    y += 15;
  });

  return y - topY;
}

const EQUIPMENT_RARITY_COLORS = {
  gray: "#9ca3af",
  green: "#22c55e",
  blue: "#3b82f6",
  purple: "#a855f7",
  gold: "#f2b632",
  unknown: "#9ca3af",
  empty: "#9ca3af",
};

// Same arrangement as .equip-slot in shared.css, in units of the slot size.
const EQUIPMENT_DIAMOND_LAYOUT = {
  helm: [0, 0],
  chest: [0, 1.08],
  weapon: [-0.52, 1.78],
  gloves: [0.52, 1.78],
  legs: [0, 2.48],
  accessory: [-0.52, 3.18],
  accessory_sec: [0.52, 3.18],
  boots: [0, 3.88],
};
const EQUIPMENT_DIAMOND_WIDTH = 2.06;
const EQUIPMENT_DIAMOND_HEIGHT = 4.9;

function posterDiamond(context, centerX, centerY, side) {
  const half = side / Math.SQRT2;
  context.beginPath();
  context.moveTo(centerX, centerY - half);
  context.lineTo(centerX + half, centerY);
  context.lineTo(centerX, centerY + half);
  context.lineTo(centerX - half, centerY);
  context.closePath();
}

function drawEquipmentSlotIcon(context, iconMap, x, y, size, itemName, level, talent) {
  const empty = isEmptyValue(itemName);
  const color = EQUIPMENT_RARITY_COLORS[getEquipmentRarityByName(itemName)];
  const centerX = x + size / 2;
  const centerY = y + size / 2;

  posterDiamond(context, centerX, centerY, size * 0.72);
  context.fillStyle = "rgba(10,8,25,0.55)";
  context.fill();
  context.save();
  context.shadowColor = color;
  context.shadowBlur = 10;
  context.fillStyle = `${color}33`;
  context.fill();
  context.restore();
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.stroke();

  const image = empty ? null : iconMap.get(iconPath(itemName, "item"));
  if (image) {
    const box = size * 0.76;
    const scale = Math.min(box / image.width, box / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.drawImage(image, centerX - width / 2, centerY - height / 2, width, height);
  } else {
    posterText(context, "—", centerX, centerY, "13px sans-serif", "rgba(255,255,255,0.35)");
  }
  if (empty) return;

  if (hasTalent(talent)) {
    posterDiamond(context, x + size * 0.86, y + size * 0.62, size * 0.16);
    context.fillStyle = "#e5342f";
    context.fill();
    context.strokeStyle = "rgba(255,255,255,0.55)";
    context.lineWidth = 1;
    context.stroke();
  }

  const roman = toRoman(level);
  if (roman) {
    const badgeY = y + size * 0.88;
    posterDiamond(context, centerX, badgeY, size * 0.25);
    context.fillStyle = "#16161a";
    context.fill();
    context.strokeStyle = color;
    context.lineWidth = 1.5;
    context.stroke();
    posterText(
      context,
      roman,
      centerX,
      badgeY + 0.5,
      `700 ${Math.round(size * 0.115)}px 'DM Sans', sans-serif`,
      "#ffffff",
    );
  }
}

function drawEquipmentDiamond(context, iconMap, slots, centerX, topY, slotSize) {
  // slots are in EQUIPMENT_SLOTS order, so position each one by its key.
  slots.forEach(({ itemName, lvl: level, tal: talent }, index) => {
    const [column, row] = EQUIPMENT_DIAMOND_LAYOUT[EQUIPMENT_SLOTS[index].key];
    const x = centerX + column * slotSize - slotSize / 2;
    const y = topY + row * slotSize;
    drawEquipmentSlotIcon(context, iconMap, x, y, slotSize, itemName, level, talent);
  });
  return slotSize * EQUIPMENT_DIAMOND_HEIGHT;
}

function buildEquipmentMarches(row) {
  if (!row) return [];
  const MARCH_SUFFIXES = marchSuffixes(row);
  const marches = [];
  MARCH_SUFFIXES.forEach((suffix, index) => {
    if (isMarchEmpty(row, suffix)) return;
    const slots = EQUIPMENT_SLOTS.map((slot) => {
      const slotColumnKey = suffix ? `${slot.key}_${suffix}` : slot.key;
      const slotLevelKey = suffix ? `${slot.key}_lvl_${suffix}` : `${slot.key}_lvl`;
      const slotTalentKey = suffix ? `${slot.key}_tal_${suffix}` : `${slot.key}_tal`;
      return { itemName: row[slotColumnKey], lvl: row[slotLevelKey], tal: row[slotTalentKey] };
    });
    marches.push({ marchNum: index + 1, slots });
  });
  return marches;
}

function buildArmamentsList(armamentRow) {
  if (!armamentRow) return [];
  const list = [];
  armamentSlotsFor(armamentRow).forEach((armament) => {
    const name = armamentRow[armament.prefix];
    if (isEmptyValue(name)) return;
    const inscriptionKeys = [
      "_ins",
      "_ins2",
      "_ins3",
      "_ins4",
      "_ins5",
      "_ins6",
      "_ins7",
      "_ins8",
    ];
    const inscriptions = inscriptionKeys
      .map((inscriptionKey) => armamentRow[`${armament.prefix}${inscriptionKey}`])
      .filter((value) => !isEmptyValue(value))
      .map((value) => ({
        label: String(value).trim(),
        tier: getAbilityTier(String(value)),
      }));
    const stats = armamentStatColumns(armament.prefix)
      .filter((stat) => !isEmptyValue(armamentRow[stat.n]) && !isEmptyValue(armamentRow[stat.v]))
      .map((stat) => ({ name: String(armamentRow[stat.n]), val: String(armamentRow[stat.v]) }));
    list.push({
      name: String(name),
      icon: iconPath(name, "armament"),
      inscriptions,
      stats,
    });
  });
  return list;
}

function buildPairsList(row) {
  if (!row) return [];
  const pairs = [];
  for (let pairNumber = 1; pairNumber <= pairCount(row); pairNumber++) {
    const firstCommander = row[`pair${pairNumber}_comm1`];
    const secondCommander = row[`pair${pairNumber}_comm2`];
    if (isEmptyValue(firstCommander) && isEmptyValue(secondCommander)) continue;
    pairs.push([firstCommander, secondCommander]);
  }
  return pairs;
}

function buildSkinsList(skinsRow) {
  if (!skinsRow) return [];
  return skinKeysFor(skinsRow).map((key) => skinsRow[key]).filter((value) => !isEmptyValue(value));
}

function renderPosterContent(context, data, iconMap, width) {
  const { scan, ch: cityHallLevel, accType: accountType, marches, armaments, pairs, skins } = data;
  const padX = POSTER_PAD_X;
  const contentWidth = width - padX * 2;
  const centerX = width / 2;
  let y = 36;

  const vipIcon = iconMap.get(data.vipSource);
  let name = data.name;
  if (vipIcon) {
    const scale = Math.min(192 / vipIcon.width, 144 / vipIcon.height);
    const badgeWidth = vipIcon.width * scale;
    context.drawImage(vipIcon, padX, 16, badgeWidth, vipIcon.height * scale);
    name = posterTruncate(context, name, "700 26px 'DM Sans', sans-serif", width - 2 * (padX + badgeWidth + 12));
  }

  posterText(
    context,
    name,
    centerX,
    y + 26,
    "700 26px 'DM Sans', sans-serif",
    "#f3f1ff",
  );
  posterText(context, `ID ${data.govId}`, centerX, y + 52, "13px monospace", "#b9a8f5");
  const badgeParts = [];
  if (cityHallLevel) badgeParts.push(`CH ${cityHallLevel}`);
  if (accountType === "farm") badgeParts.push("Farm Account");
  if (accountType === "main") badgeParts.push("Main Account");
  if (badgeParts.length) {
    posterText(
      context,
      badgeParts.join("   ·   "),
      centerX,
      y + 80,
      "600 13px 'DM Sans', sans-serif",
      "#8fe3ac",
    );
  }
  y += 116;

  context.strokeStyle = "rgba(255,255,255,0.14)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(centerX - 230, y);
  context.lineTo(centerX + 230, y);
  context.stroke();
  y += 18;

  if (scan) {
    const mainStats = [
      ["Power", formatNumber(scan.power)],
      ["Kill Points", formatNumber(scan.killPoints)],
      ["Deaths", formatNumber(scan.deaths)],
    ];
    if (scan.healedTroops != null && String(scan.healedTroops).trim() !== "") {
      mainStats.push(["Healed", formatNumber(scan.healedTroops)]);
    }
    mainStats.push(["Acclaim", scan.acclaim == null ? "—" : formatNumber(scan.acclaim)]);
    const tierStats = [
      ["T1", formatNumber(scan.t1)],
      ["T2", formatNumber(scan.t2)],
      ["T3", formatNumber(scan.t3)],
      ["T4", formatNumber(scan.t4)],
      ["T5", formatNumber(scan.t5)],
    ];
    const otherStats = [
      ["Ranged Points", formatNumber(scan.rangedPoints)],
      ["RSS Gathered", formatNumber(scan.rssGathered)],
      ["RSS Assistance", formatNumber(scan.rssAssistance)],
      ["Helps", formatNumber(scan.helps)],
    ];
    const civilisation = scan.civilization?.trim();
    if (civilisation) otherStats.push(["Civilisation", civilisation]);
    const statRows = [mainStats, tierStats, otherStats];
    const boxGap = 12;
    const boxHeight = 56;
    for (const rowStats of statRows) {
      const boxWidth = (contentWidth - boxGap * (rowStats.length - 1)) / rowStats.length;
      let boxX = padX;
      rowStats.forEach(([label, value]) => {
        drawFrostedBox(context, boxX, y, boxWidth, boxHeight);
        posterText(
          context,
          label,
          boxX + boxWidth / 2,
          y + 18,
          "600 12px 'DM Sans', sans-serif",
          "#b9a8f5",
        );
        const valueFont = "700 17px 'DM Sans', sans-serif";
        context.font = valueFont;
        const scale = Math.min(1, (boxWidth - 12) / context.measureText(value).width);
        posterText(
          context,
          value,
          boxX + boxWidth / 2,
          y + 39,
          `700 ${17 * scale}px 'DM Sans', sans-serif`,
          "#f3f1ff",
        );
        boxX += boxWidth + boxGap;
      });
      y += boxHeight + boxGap;
    }
    posterText(
      context,
      `Snapshot · ${data.snapDate}`,
      width - padX,
      y + 6,
      "11px 'DM Sans', sans-serif",
      "#ffffff",
      "right",
    );
    y += 30;
  } else {
    posterText(
      context,
      "No live scan data available.",
      centerX,
      y + 20,
      "14px 'DM Sans', sans-serif",
      "rgba(255,255,255,0.55)",
    );
    y += 46;
  }

  y += 6;

  y += 12;
  // Equipment on the left, commander pairs stacked in a column to its right.
  const pairBoxGap = 8;
  const minPairColumnWidth = 58 * 2 + pairBoxGap;
  const sideGap = 32;
  const marchGap = 18;
  const columnsPerRow = Math.max(1, Math.min(marches.length, 4));
  const availableWidth = contentWidth - minPairColumnWidth - sideGap;
  const slotSize = Math.min(
    82,
    Math.floor((availableWidth / columnsPerRow - marchGap) / EQUIPMENT_DIAMOND_WIDTH),
  );
  const diamondWidth = slotSize * EQUIPMENT_DIAMOND_WIDTH;
  const columnWidth = diamondWidth + marchGap;
  const equipmentWidth = columnsPerRow * columnWidth - marchGap;
  const sectionTop = y;

  let equipmentBottom = sectionTop;
  if (!marches.length) {
    posterText(
      context,
      "No equipment set.",
      padX + equipmentWidth / 2,
      y + 12,
      "13px 'DM Sans', sans-serif",
      "rgba(255,255,255,0.5)",
    );
    equipmentBottom += 30;
  } else {
    let rowY = sectionTop;
    for (let index = 0; index < marches.length; index += columnsPerRow) {
      const rowMarches = marches.slice(index, index + columnsPerRow);
      let maxColumnHeight = 0;
      rowMarches.forEach((march, columnIndex) => {
        const columnCenterX = padX + columnWidth * columnIndex + diamondWidth / 2;
        posterText(
          context,
          `Equipment ${march.marchNum}`,
          columnCenterX,
          rowY + 8,
          "600 12px 'DM Sans', sans-serif",
          "#b9a8f5",
        );
        const columnHeight = drawEquipmentDiamond(
          context,
          iconMap,
          march.slots,
          columnCenterX,
          rowY + 24,
          slotSize,
        );
        maxColumnHeight = Math.max(maxColumnHeight, columnHeight);
      });
      rowY += 24 + maxColumnHeight + 26;
    }
    equipmentBottom = rowY;
  }

  // The pairs grow to fill whatever width the equipment leaves free.
  const nearestPairX = padX + equipmentWidth + sideGap;
  const pairIconSize = Math.min(82, Math.floor((width - padX - nearestPairX - pairBoxGap) / 2));
  // The commander images have blank margins (about 13% per side), so they overlap them.
  const pairStepX = Math.round(pairIconSize * 0.76);
  const pairRowStep = Math.round(pairIconSize * 0.9);
  const pairColumnWidth = pairStepX + pairIconSize;
  const pairMargin = Math.round(pairIconSize * 0.135);
  // Line the artwork up with the right edge, without drifting too far from the equipment.
  const alignedPairX = width - padX - pairColumnWidth + pairMargin;
  const pairX = Math.min(alignedPairX, nearestPairX + 80);
  let pairY = sectionTop;
  if (!pairs.length) {
    posterText(
      context,
      "No commander pairs set.",
      pairX + pairColumnWidth / 2,
      pairY + 12,
      "13px 'DM Sans', sans-serif",
      "rgba(255,255,255,0.5)",
    );
    pairY += 30;
  } else {
    posterText(
      context,
      "Commander pairs",
      pairX + pairColumnWidth / 2,
      pairY + 8,
      "600 12px 'DM Sans', sans-serif",
      "#b9a8f5",
    );
    pairY += 24;
    pairs.forEach(([firstCommander, secondCommander]) => {
      [firstCommander, secondCommander].forEach((commander, side) => {
        if (isEmptyValue(commander)) return;
        drawPlainIcon(
          context,
          iconMap.get(iconPath(commander, "commander")),
          pairX + side * pairStepX,
          pairY,
          pairIconSize,
        );
      });
      pairY += pairRowStep;
    });
  }
  y = Math.max(equipmentBottom, pairY);

  y += 14;

  if (!armaments.length) {
    posterText(
      context,
      "No armaments set.",
      centerX,
      y + 12,
      "13px 'DM Sans', sans-serif",
      "rgba(255,255,255,0.5)",
    );
    y += 30;
  } else {
    const columns = 4;
    const cellWidth = contentWidth / columns;
    const iconSize = 30;
    const rowGap = 14;
    for (let index = 0; index < armaments.length; index += columns) {
      const rowArms = armaments.slice(index, index + columns);
      let maxHeight = 0;
      rowArms.forEach((armament, columnIndex) => {
        const cellX = padX + cellWidth * columnIndex + cellWidth / 2;
        const cardHeight = drawArmamentCard(context, iconMap, armament, cellX, y, cellWidth, iconSize);
        maxHeight = Math.max(maxHeight, cardHeight);
      });
      context.strokeStyle = "rgba(255,255,255,0.14)";
      context.lineWidth = 1;
      for (let column = 1; column < rowArms.length; column++) {
        const lineX = padX + cellWidth * column;
        context.beginPath();
        context.moveTo(lineX, y);
        context.lineTo(lineX, y + maxHeight);
        context.stroke();
      }
      y += maxHeight + rowGap;
    }
  }

  y += 26;
  if (!skins.length) {
    posterText(
      context,
      "No skins set.",
      centerX,
      y + 12,
      "13px 'DM Sans', sans-serif",
      "rgba(255,255,255,0.5)",
    );
    y += 30;
  } else {
    const columns = 5;
    const cellWidth = contentWidth / columns;
    const iconSize = 76;
    const rowStep = 122;
    skins.forEach((code, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const cellX = padX + cellWidth * column + cellWidth / 2;
      const cellY = y + row * rowStep;
      drawIconTile(
        context,
        iconMap.get(iconPath(code, "skin")),
        cellX - iconSize / 2,
        cellY,
        iconSize,
        "#e0b23c",
      );
      const info = getSkinInfo(code);
      const label = posterTruncate(
        context,
        (info && info.name) || code,
        "600 13px 'DM Sans', sans-serif",
        cellWidth - 12,
      );
      posterText(
        context,
        label,
        cellX,
        cellY + iconSize + 16,
        "600 13px 'DM Sans', sans-serif",
        "#f3f1ff",
      );
    });
    y += Math.ceil(skins.length / columns) * rowStep;
  }

  y += 30;
  return y;
}

async function buildStatPosterBlob(governorId) {
  const scan = loadScanStats(governorId);
  const profile = loadPlayerProfile(governorId);
  const cityHallLevel = loadCityHallLevel(governorId);
  const accountType = getAccountType(governorId);
  const equipmentRow = loadGovernorEquipment(governorId);
  const armamentRow = loadGovernorArmaments(governorId);
  const skinsRow = loadGovernorSkins(governorId);

  const marches = buildEquipmentMarches(equipmentRow);
  const armaments = buildArmamentsList(armamentRow);
  const pairs = buildPairsList(equipmentRow);
  const skins = buildSkinsList(skinsRow);

  const iconSrcs = new Set();
  const vipSource = vipIconPath(profile?.vip_level);
  if (vipSource) iconSrcs.add(vipSource);
  marches.forEach((march) =>
    march.slots.forEach(({ itemName }) => {
      if (!isEmptyValue(itemName)) iconSrcs.add(iconPath(itemName, "item"));
    }),
  );
  armaments.forEach((armament) => iconSrcs.add(armament.icon));
  pairs.forEach(([firstCommander, secondCommander]) =>
    [firstCommander, secondCommander].forEach((commander) => {
      if (!isEmptyValue(commander)) iconSrcs.add(iconPath(commander, "commander"));
    }),
  );
  skins.forEach((skin) => iconSrcs.add(iconPath(skin, "skin")));

  const iconMap = new Map();
  await Promise.all(
    [...iconSrcs].map(async (source) => {
      iconMap.set(source, await loadImageSafe(source));
    }),
  );

  const data = {
    name: (scan && scan.name) || String(governorId),
    govId: String(governorId),
    snapDate: scan ? scan.snapDate : "",
    scan,
    vipSource,
    ch: cityHallLevel,
    accType: accountType,
    marches,
    armaments,
    pairs,
    skins,
  };

  const posterWidth = POSTER_WIDTH;
  const scratch = document.createElement("canvas");
  scratch.width = 1;
  scratch.height = 1;
  const measuredHeight = renderPosterContent(
    scratch.getContext("2d"),
    data,
    iconMap,
    posterWidth,
  );

  const SCALE = 2;

  const canvas = document.createElement("canvas");
  canvas.width = posterWidth * SCALE;
  canvas.height = Math.ceil(measuredHeight) * SCALE;
  const context = canvas.getContext("2d");
  context.scale(SCALE, SCALE);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  drawPosterBackground(context, posterWidth, Math.ceil(measuredHeight));
  renderPosterContent(context, data, iconMap, posterWidth);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error("Could not encode the player poster"));
  }, "image/png"));
}

export { buildStatPosterBlob };
