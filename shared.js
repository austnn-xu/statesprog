export const categories = [
  "Supply shortage",
  "Extra volunteers needed",
  "Directions unclear",
  "Equipment problem",
  "Access problem",
  "Task clarification",
];
export function nextStatuses(a) {
  switch (a.status) {
    case "assigned":
      return a.ackAt ? ["arrived", "blocked", "unavailable"] : ["unavailable"];
    case "arrived":
      return ["working", "blocked", "unavailable"];
    case "working":
      return ["completed", "blocked", "unavailable"];
    case "blocked":
      return [a.arrivedAt ? "working" : "arrived", "unavailable"];
    default:
      return [];
  }
}
export const active = (a) =>
  !["unavailable", "canceled", "completed", "blocked"].includes(a.status);
export function coverage(event, job) {
  const list = event.assignments.filter((a) => a.jobId === job.id && active(a));
  return {
    planned: list.length,
    confirmed: list.filter((a) => a.ackAt).length,
    arrived: list.filter((a) => a.arrivedAt).length,
    required: job.required,
  };
}
export const stamp = (iso) =>
  iso ? iso.slice(0, 16).replace("T", " ") + " UTC" : "—";
export const when = (b) =>
  b
    ? b.name +
      " · " +
      b.start.replace("T", " ") +
      " – " +
      (b.start.slice(0, 10) === b.end.slice(0, 10)
        ? b.end.slice(11)
        : b.end.replace("T", " ")) +
      " UTC"
    : "—";
