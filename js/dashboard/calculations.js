import { calculateDkp } from "../shared/dkpMath.js";
// dashboardCalculations
import { supabaseRpc } from "../data/client.js";
import { kvkContext } from "../data/queries.js";
import { toNumberOrZero } from "../shared/common.js";

// The trigger function in database/dashboardMinDkp.sql freezes each governor's minimum.
// The table and governor history queries return those targets and eligible farm totals.
function loadDashboardInputs() {
  return supabaseRpc("dashboard_table_inputs", {
    p_kd: kvkContext.kd,
    p_snapshot_id: kvkContext.lastSnapshotId,
  });
}

function dashboardPoints(row, modifiers) {
  return calculateDkp(toNumberOrZero(row.t4Diff), toNumberOrZero(row.t5Diff),
    toNumberOrZero(row.deadsDiff), modifiers);
}

function dashboardScores(row, dkp, farmPoints = 0) {
  const ratio = (value, minimum) => Number(minimum) ? Number((value / minimum).toFixed(4)) : 0;
  const sumDkp = dkp + farmPoints;
  return {
    dkp,
    dkpPercent: ratio(dkp, row.minDkp),
    sumDkp,
    sumDkpPercent: ratio(sumDkp, row.sumMinDkp ?? row.minDkp),
  };
}

function scoreDashboardRows(inputs, modifiers) {
  // Sum each eligible farm's own rounded points exactly once, never a nested total.
  const farms = new Map();
  const points = inputs.map((row) => {
    const dkp = dashboardPoints(row, modifiers);
    if (row.mainId && row.mainId !== row.id) {
      farms.set(row.mainId, (farms.get(row.mainId) ?? 0) + dkp);
    }
    return dkp;
  });
  return inputs.map((row, i) => ({
    ...row,
    ...dashboardScores(row, points[i], farms.get(row.id)),
  }));
}

export { loadDashboardInputs, dashboardPoints, dashboardScores, scoreDashboardRows };
