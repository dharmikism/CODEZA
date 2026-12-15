import type { ProblemSpec } from "./types";
import balancedPairs from "./balanced-pairs/index";
import calmStreak from "./calm-streak/index";
import bracketHealth from "./bracket-health/index";
import rangeSums from "./range-sums/index";
import meetingRooms from "./meeting-rooms/index";
import islandCount from "./island-count/index";
import coinWays from "./coin-ways/index";
import shortestRoute from "./shortest-route/index";
import inversionCount from "./inversion-count/index";
import longestClimb from "./longest-climb/index";

export const PROBLEMS: ProblemSpec[] = [
  balancedPairs,
  calmStreak,
  bracketHealth,
  rangeSums,
  meetingRooms,
  islandCount,
  coinWays,
  shortestRoute,
  inversionCount,
  longestClimb,
];
export * from "./types";
