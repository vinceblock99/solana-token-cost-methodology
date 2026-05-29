/**
 * Minimal self-contained tests (no test framework needed): `npx tsx test/cost-model.test.ts`.
 * Exits non-zero on failure so CI / curious forkers can verify the numbers.
 */
import {
  calculate,
  protocolFloorSol,
  MINT_RENT_SOL,
  METAPLEX_PDA_RENT_SOL,
  ATA_RENT_SOL,
  SIGNATURE_FEE_SOL,
} from "../src/cost-model";

let failures = 0;
const approx = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;
function check(name: string, cond: boolean) {
  // eslint-disable-next-line no-console
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) failures++;
}

// Protocol floor for a metadata-bearing token = mint rent + mint sig + metadata PDA + ATA rent
const expectedFloor = MINT_RENT_SOL + SIGNATURE_FEE_SOL + METAPLEX_PDA_RENT_SOL + ATA_RENT_SOL;
check("protocol floor (with metadata) matches sum of documented constants", approx(protocolFloorSol(true), expectedFloor));

// Floor without metadata drops the Metaplex PDA rent
check("floor without metadata excludes Metaplex PDA", approx(protocolFloorSol(false), expectedFloor - METAPLEX_PDA_RENT_SOL));

// USD column scales linearly with SOL price
const r = calculate({ wantMetadata: true, revokeAuthorities: false, wantLP: false, lpSeedSol: 0, burnLP: false, serviceFeeSol: 0, solPriceUSD: 200 });
check("USD total = SOL total × price", approx(r.totalUsd, r.totalSol * 200));

// Seed liquidity dominates an LP launch (it's capital, not a fee)
const withLp = calculate({ wantMetadata: true, revokeAuthorities: true, wantLP: true, lpSeedSol: 5, burnLP: true, serviceFeeSol: 0.055, solPriceUSD: 200 });
check("LP launch total exceeds 5 SOL of seed", withLp.totalSol > 5);
check("LP launch has a Raydium pool creation line", withLp.lines.some((l) => l.label.includes("pool creation")));

// eslint-disable-next-line no-console
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
if (failures > 0) {
  // eslint-disable-next-line no-undef
  (globalThis as { process?: { exit: (n: number) => void } }).process?.exit(1);
}
