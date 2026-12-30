export function answer(job) {
  if (job.kind !== "agent") return "";
  if (
    job.status === "complete" &&
    Array.isArray(job.changes) &&
    !job.changes.length
  )
    return job.summary?.trim() || "No changes suggested.";
  // Servers started before 0.5 report valid answer-only responses as an empty edit list.
  if (
    job.status !== "failed" ||
    !job.log?.trim().endsWith("Expected 1 to 250 changes")
  )
    return "";
  const matches = job.log.match(
    /\{\s*"summary"\s*:\s*"(?:[^"\\]|\\.)*"\s*,\s*"changes"\s*:\s*\[\s*\]\s*\}/g,
  );
  if (!matches) return "";
  try {
    return JSON.parse(matches.at(-1)).summary.trim();
  } catch {
    return "";
  }
}
