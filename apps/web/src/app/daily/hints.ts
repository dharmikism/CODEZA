import "server-only";

// Only today's hint is passed to the daily page. Rated rooms have no hint field.
export const dailyHints: Record<string, string> = {
  "balanced-pairs": "When you reach x, which earlier readings would complete the pair? Count those first, then record x for the next position.",
  "belfast-bike-boats": "Sort the weights. If the heaviest remaining bike cannot travel with the lightest one, can it share a trip with any bike?",
  "bracket-health": "Each closing bracket must match the most recent opening bracket that is still waiting. What should remain at the end?",
  "calm-streak": "Keep the length of the calm stretch ending at the current reading. One large jump means the next stretch starts with just one reading.",
  "cardiff-choir": "Read down one column at a time and count only A, B and C. What should you print when all three counts are zero?",
  "cheapest-network": "Consider the cheapest remaining cable. Does it connect two groups of towns that cannot already reach one another?",
  "coin-ways": "Start with one way to pay zero. Process one coin value at a time so the same coins in a different order count only once.",
  "cornwall-coast-walks": "For a fixed ending section, track the earliest affordable start and the most recent viewpoint. Which starting sections lie between them?",
  "gig-planner": "Sort by finish time. For each gig, compare skipping it with taking it plus the best earnings up to its start time.",
  "inversion-count": "While merging two sorted halves, a value from the right can be smaller than many values still on the left. Count those pairs together.",
  "island-count": "When you find unexplored land, visit the entire connected group before counting another island. A queue also works on very large islands.",
  "last-train-to-edinburgh": "Work backwards from Edinburgh through departures from latest to earliest. At each station, track how late you can still leave. Allow time for changes.",
  "london-fare-cap": "The order of trips within a day makes no difference. Group the fares by day before applying each cap.",
  "longest-climb": "For each length, keep the smallest possible last altitude. A lower ending makes it easier to extend a climb later.",
  "meeting-rooms": "Imagine a timeline of arrivals and departures. If both happen at the same instant, which should you handle first to reuse a room?",
  "range-sums": "Save the total up to each position, including a zero before the first element. Which two totals isolate the requested interval?",
  "shortest-route": "Travel times are positive. Keep a priority queue of your best travel times and visit the nearest unsettled junction first.",
  "signal-peaks": "Check each neighbour only if it exists. Try a single reading, then two equal readings.",
  "skye-trail-stewards": "Work up from the leaves. Track the cheapest cost and number of ways with each junction staffed or empty. Which choice does an empty parent force on a child?",
  "task-order": "Track how many prerequisites each task still has. Among tasks with none remaining, always choose the smallest number.",
  "york-canal-locks": "Try a deadline. Give each crew as many consecutive locks as it can finish in time. If the crews succeed, what does that tell you about later deadlines?",
};
