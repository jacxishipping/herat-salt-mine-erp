import type { ExtractionLog, ProcessingBatch, WeighbridgeTicket } from "@/types/erp";

export const MINE_TIME_ZONE = "Asia/Kabul";

export function mineDate(value: string | Date): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: MINE_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}

export function dashboardMetrics(extractions: ExtractionLog[], batches: ProcessingBatch[], tickets: WeighbridgeTicket[], now = new Date()) {
  const today = mineDate(now);
  const daily = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${today}T12:00:00+04:30`);
    date.setUTCDate(date.getUTCDate() - (6 - index));
    return { day: mineDate(date), extractedMt: 0, processedMt: 0, dispatchedMt: 0 };
  });
  const days = new Map(daily.map((point) => [point.day, point]));
  const todaysExtractions = extractions.filter((log) => mineDate(log.logDate) === today);
  const todaysTickets = tickets.filter((ticket) => ticket.status === "ACTIVE" && ticket.direction === "OUTBOUND_DISPATCH" && mineDate(ticket.weighOutAt) === today);
  for (const log of extractions) {
    const point = days.get(mineDate(log.logDate));
    if (point) point.extractedMt += log.rawTonnageMt;
  }
  for (const batch of batches) {
    const point = days.get(mineDate(batch.processedAt));
    if (point && new Date(batch.processedAt).getTime() <= now.getTime()) point.processedMt += batch.outputTonnageMt;
  }
  for (const ticket of tickets) {
    const point = days.get(mineDate(ticket.weighOutAt));
    if (point && ticket.status === "ACTIVE" && ticket.direction === "OUTBOUND_DISPATCH" && new Date(ticket.weighOutAt).getTime() <= now.getTime()) point.dispatchedMt += ticket.netWeightKg / 1000;
  }
  const recentBatches = batches.filter((batch) => {
    const age = now.getTime() - new Date(batch.processedAt).getTime();
    return age >= 0 && age < 60 * 60 * 1000;
  });
  const validTodaysTickets = todaysTickets.filter((ticket) => new Date(ticket.weighOutAt).getTime() <= now.getTime());
  return {
    today, daily, todaysExtractions, todaysTickets: validTodaysTickets,
    extractedMt: daily[6].extractedMt, processedMt: daily[6].processedMt, dispatchedMt: daily[6].dispatchedMt,
    fuelL: todaysExtractions.reduce((sum, log) => sum + log.fuelUsedL, 0),
    revenueAfn: validTodaysTickets.reduce((sum, ticket) => sum + ticket.netWeightKg / 1000 * ticket.unitPriceAfnPerMt, 0),
    recentProcessedMt: recentBatches.reduce((sum, batch) => sum + batch.outputTonnageMt, 0),
    recentBatchCount: recentBatches.length,
  };
}
