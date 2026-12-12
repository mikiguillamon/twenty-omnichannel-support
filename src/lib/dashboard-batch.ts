import type { NativePlan } from './dashboard-native-analytics.ts';

// Identical widgets can share both the HTTP requests and the decoded result.
// Keep the first occurrence in canvas order so duplicates don't occupy workers.
export function pendingDashboardPlans(
  plans: ReadonlyMap<string,NativePlan>,
  results: Readonly<Record<string,{signature:string}>>,
) {
  const jobs = new Map<string,{plan:NativePlan; ids:string[]}>();
  for (const [id,plan] of plans) {
    if (results[id]?.signature === plan.signature) continue;
    const job = jobs.get(plan.signature);
    if (job) job.ids.push(id);
    else jobs.set(plan.signature, {plan, ids:[id]});
  }
  return [...jobs.values()];
}
