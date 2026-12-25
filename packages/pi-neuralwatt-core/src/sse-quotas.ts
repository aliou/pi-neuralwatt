import type { NeuralwattQuotas } from "@aliou/neuralwatt-client";
import { compile, num, obj } from "@earendil-works/pi-schema";

const JOULES_PER_KWH = 3_600_000;

const energyCommentValidator = compile(
  obj({ energy_joules: num({ minimum: 0 }) }, { open: true }),
);

export function parseEnergyComment(line: string): number | undefined {
  const trimmed = line.trim();
  if (!trimmed.startsWith(": energy ")) return;

  try {
    const value: unknown = JSON.parse(trimmed.slice(9));
    return energyCommentValidator.check(value)
      ? value.energy_joules
      : undefined;
  } catch {
    return;
  }
}

export function updateQuotasFromSseComment(
  quotas: NeuralwattQuotas | undefined,
  line: string,
): NeuralwattQuotas | undefined {
  if (!quotas) return;
  const trimmed = line.trim();
  const next = structuredClone(quotas);

  const energyJoules = parseEnergyComment(trimmed);
  if (energyJoules !== undefined) {
    const energyKwh = energyJoules / JOULES_PER_KWH;
    if (energyKwh <= 0) return quotas;
    next.usage.current_month.energy_kwh += energyKwh;
    next.usage.lifetime.energy_kwh += energyKwh;
    if (next.subscription) {
      next.subscription.kwh_used += energyKwh;
      next.subscription.kwh_remaining = Math.max(
        0,
        next.subscription.kwh_remaining - energyKwh,
      );
    }
    next.snapshot_at = new Date().toISOString();
    return next;
  }

  try {
    if (trimmed.startsWith(": cost ")) {
      const cost = JSON.parse(trimmed.slice(7)) as {
        request_cost_usd?: number;
        allowance_remaining_usd?: number;
      };
      const requestCostUsd = cost.request_cost_usd ?? 0;
      if (requestCostUsd <= 0) return quotas;
      // The absolute allowance in the comment is fresher than the locally
      // tracked total.
      if (
        typeof cost.allowance_remaining_usd === "number" &&
        Number.isFinite(cost.allowance_remaining_usd)
      ) {
        next.balance.credits_remaining_usd = Math.max(
          0,
          cost.allowance_remaining_usd,
        );
      } else {
        next.balance.credits_remaining_usd = Math.max(
          0,
          next.balance.credits_remaining_usd - requestCostUsd,
        );
      }
      next.balance.credits_used_usd += requestCostUsd;
      next.usage.current_month.cost_usd += requestCostUsd;
      next.usage.lifetime.cost_usd += requestCostUsd;
      next.snapshot_at = new Date().toISOString();
      return next;
    }
  } catch {
    return quotas;
  }

  return quotas;
}

export async function readQuotaCommentsFromTee(
  body: ReadableStream<Uint8Array>,
  onComment: (line: string) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) onComment(line);
    }

    const final = decoder.decode(new Uint8Array(0), { stream: false });
    const remaining = (buffer + final).trim();
    if (remaining) onComment(remaining);
  } catch (_error) {
    // The SDK side may abort the tee; quota comments are best-effort.
    void _error;
  } finally {
    try {
      reader.releaseLock();
    } catch (_error) {
      void _error; // Intentionally ignored - the lock may already be released.
    }
  }
}
