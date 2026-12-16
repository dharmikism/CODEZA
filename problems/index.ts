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
import signalPeaks from "./signal-peaks/index";
import cheapestNetwork from "./cheapest-network/index";
import gigPlanner from "./gig-planner/index";
import taskOrder from "./task-order/index";
import londonFareCap from "./london-fare-cap/index";
import cornwallCoastWalks from "./cornwall-coast-walks/index";
import lastTrainToEdinburgh from "./last-train-to-edinburgh/index";
import cardiffChoir from "./cardiff-choir/index";
import belfastBikeBoats from "./belfast-bike-boats/index";
import yorkCanalLocks from "./york-canal-locks/index";
import skyeTrailStewards from "./skye-trail-stewards/index";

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
  signalPeaks,
  cheapestNetwork,
  gigPlanner,
  taskOrder,
  londonFareCap,
  cornwallCoastWalks,
  lastTrainToEdinburgh,
  cardiffChoir,
  belfastBikeBoats,
  yorkCanalLocks,
  skyeTrailStewards,
];
export * from "./types";
