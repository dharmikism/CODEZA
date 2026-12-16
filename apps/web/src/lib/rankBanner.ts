import { TIER_LETTERS, conservativeRating, tierIndex, tierProgress, tierRange } from "@codeza/shared";

// Each skyline runs across the right-hand 600 units of the banner. Keep the
// valley below the letter at x=450. The same silhouette forms the distant hills.
export const LANDSCAPES: Record<string, [name: string, skyline: string]> = {
  Z: ["Low tide", "M0 158 Q100 134 193 156 T363 163 T510 165 T600 158"],
  Y: ["Moonlit bay", "M0 145 Q95 128 165 138 T268 130 Q307 123 333 153 T467 169 Q505 165 542 135 T600 118"],
  X: ["Breakwater", "M0 157 L150 144 206 152 235 133 306 138 347 167 462 170 528 160 553 138 600 136"],
  W: ["Blue lagoon", "M0 130 Q98 117 203 138 T288 134 Q322 89 364 150 T533 155 Q560 120 600 125"],
  V: ["Sea cliffs", "M0 128 L170 140 237 123 295 91 318 94 325 144 346 149 361 166 481 172 521 157 534 111 600 81"],
  U: ["Rolling hills", "M0 124 C156 202 190 69 293 120 S403 183 464 177 S516 129 600 140"],
  T: ["Highlands", "M0 114 Q98 150 215 126 T326 113 Q365 159 411 167 T537 131 T600 98"],
  S: ["Dunes", "M0 134 Q107 114 165 137 Q202 111 283 98 Q358 172 450 174 Q493 172 545 112 Q584 120 600 143"],
  R: ["Half dome", "M0 151 Q100 99 215 139 Q276 46 318 77 L336 141 Q364 155 428 172 T534 134 Q563 121 600 126"],
  Q: ["River bend", "M0 144 Q130 160 237 115 Q310 64 366 156 Q406 181 459 177 L501 158 Q524 65 600 80"],
  P: ["Sandstone", "M0 117 L208 125 252 89 274 87 293 139 328 141 377 172 465 175 532 146 565 87 600 86"],
  O: ["Mesa", "M0 145 L186 142 229 105 258 102 274 65 318 65 329 114 354 148 402 171 469 173 527 143 552 106 600 95"],
  N: ["Red rock", "M0 110 L130 110 180 147 237 146 268 93 282 93 287 55 308 55 320 130 401 166 457 176 528 156 567 69 600 66"],
  M: ["Monolith", "M0 146 L202 123 263 137 291 46 309 40 328 134 376 157 464 182 510 170 548 109 578 106 600 88"],
  L: ["Canyon", "M0 127 L194 113 260 64 308 68 315 114 340 119 360 151 427 179 501 173 533 151 545 90 572 85 583 50 600 47"],
  K: ["Palisade", "M0 143 L166 154 218 112 247 115 264 68 281 66 287 122 299 122 309 77 325 79 342 145 430 178 494 173 552 111 600 92"],
  J: ["Foothills", "M0 154 L140 111 198 134 275 77 343 121 360 114 432 170 493 166 563 100 600 117"],
  I: ["Ridgeline", "M0 105 L197 157 260 89 274 98 321 65 360 128 424 172 482 167 518 142 535 144 600 71"],
  H: ["Twin peaks", "M0 154 L182 135 231 67 265 105 299 54 365 140 427 171 463 174 507 153 556 91 600 116"],
  G: ["Glacier", "M0 144 L145 130 221 90 265 106 306 37 333 100 349 109 395 166 460 173 525 148 564 62 600 89"],
  F: ["Alpine pass", "M0 150 L204 113 234 127 318 57 362 132 402 162 457 181 500 152 534 133 570 48 600 63"],
  E: ["Needles", "M0 115 L208 135 257 78 278 115 309 25 338 109 355 95 376 150 457 178 541 128 568 74 579 92 600 37"],
  D: ["The divide", "M0 123 L182 141 232 90 311 33 324 70 391 159 442 184 478 178 551 117 560 83 600 51"],
  C: ["Caldera", "M0 139 L195 96 224 119 303 39 332 39 382 146 450 183 512 153 560 85 584 85 600 99"],
  B: ["Skyline", "M0 140 L175 128 219 68 269 100 324 14 371 136 428 179 464 183 517 159 561 52 586 72 600 38"],
  A: ["Summit", "M0 142 L174 106 215 127 275 55 293 71 324 12 365 127 423 180 474 176 525 131 567 25 586 56 600 44"],
};

export function rangeLabel(index: number): string {
  const { min, max } = tierRange(index);
  if (min === null) return `below ${max}`;
  if (max === null) return `${min}+`;
  return `${min}–${max - 1}`;
}

export function rankProgress(rating: number, rd: number) {
  const index = tierIndex(rating, rd);
  const { max } = tierRange(index);
  // Round down so e.g. 874.9 still shows one point to X, never a premature promotion.
  const score = Math.floor(conservativeRating(rating, rd));
  return {
    tier: TIER_LETTERS[index],
    score,
    progress: tierProgress(rating, rd),
    next: max === null ? null : { tier: TIER_LETTERS[index + 1], points: max - score },
  };
}
