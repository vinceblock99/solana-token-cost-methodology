/**
 * cost-model.ts — Open, reproducible cost model for launching an SPL token on Solana.
 *
 * Zero dependencies. Pure arithmetic over documented protocol constants.
 * Every constant cites its source. Run `npx tsx src/cost-model.ts` for a worked example.
 *
 * This is the protocol-floor model — the cost is the SAME no matter which tool
 * (or no tool) you use. Service fees are an input you supply per generator.
 *
 * Maintained by the team behind https://www.alchemii.io
 * Powers the live calculator at https://www.alchemii.io/solana-token-cost-calculator
 * License: MIT
 */

// ----------------------------------------------------------------------------
// On-chain protocol floor (Solana mainnet). Identical for ALL tools.
// Sources:
//   - Mint / ATA rent:  https://solana.com/docs/core/rent  (rent-exemption by account size)
//   - Signature fee:    https://solana.com/docs/core/fees  (5,000 lamports/signature)
//   - Metaplex PDA:     https://developers.metaplex.com/token-metadata
// ----------------------------------------------------------------------------
export const MINT_RENT_SOL = 0.00146; // 82-byte mint account, rent-exempt
export const METAPLEX_PDA_RENT_SOL = 0.0107; // Metaplex Token Metadata PDA — largest line item
export const ATA_RENT_SOL = 0.00204; // 165-byte Associated Token Account
export const SIGNATURE_FEE_SOL = 0.000005; // 5,000 lamports per signature

// Situational (not part of the floor)
export const AUTHORITY_REVOKE_TX_COUNT = 3; // mint + freeze + update
export const RAYDIUM_POOL_CREATION_SOL = 0.4; // pool state + vaults + LP mint rent
export const LP_BURN_FEE_SOL = 0.000005; // one tx to the incinerator

export type CostInput = {
  /** Include Metaplex on-chain metadata (name/symbol/image). Almost always true. */
  wantMetadata: boolean;
  /** Revoke mint + freeze + update authorities (3 signature fees). */
  revokeAuthorities: boolean;
  /** Create a Raydium liquidity pool. */
  wantLP: boolean;
  /** SOL you seed as the SOL side of the pool. You retain it (unless you burn LP). 0 if no LP. */
  lpSeedSol: number;
  /** Burn the LP token after pool creation (recommended for memecoins). */
  burnLP: boolean;
  /** Tool's flat service fee in SOL. Use 0 for the pure-protocol (DIY / spl-token CLI) path. */
  serviceFeeSol: number;
  /** SOL→USD reference price for the USD column. */
  solPriceUSD: number;
};

export type CostLine = { label: string; sol: number; usd: number; note?: string };
export type CostResult = { lines: CostLine[]; totalSol: number; totalUsd: number };

export function calculate(input: CostInput): CostResult {
  const lines: CostLine[] = [];
  const push = (label: string, sol: number, note?: string) =>
    lines.push({ label, sol, usd: sol * input.solPriceUSD, note });

  // 1. Protocol floor — mint rent + signature
  push("Mint account rent", MINT_RENT_SOL, "Refundable — Solana protocol");
  push("Mint signature fee", SIGNATURE_FEE_SOL);

  // 2. Metaplex metadata PDA
  if (input.wantMetadata) {
    push("Metaplex metadata PDA rent", METAPLEX_PDA_RENT_SOL, "Largest floor item; refundable");
  }

  // 3. Associated Token Account
  push("Associated Token Account rent", ATA_RENT_SOL, "Deployer's first token account; refundable");

  // 4. Authority revocation
  if (input.revokeAuthorities) {
    push(
      "Authority revocation (mint + freeze + update)",
      AUTHORITY_REVOKE_TX_COUNT * SIGNATURE_FEE_SOL,
      "3 signature fees",
    );
  }

  // 5. Tool service fee (0 for DIY)
  if (input.serviceFeeSol > 0) {
    push("Generator service fee", input.serviceFeeSol, "Varies by tool; 0 for spl-token CLI");
  }

  // 6. Liquidity pool
  if (input.wantLP && input.lpSeedSol > 0) {
    push("Raydium LP seed liquidity", input.lpSeedSol, "You retain this — the SOL side of the pool");
    push("Raydium pool creation rent", RAYDIUM_POOL_CREATION_SOL, "Pool state + vaults + LP mint");
  }

  // 7. LP burn
  if (input.burnLP && input.wantLP) {
    push("LP burn transaction", LP_BURN_FEE_SOL, "Sends LP to the incinerator");
  }

  const totalSol = lines.reduce((s, l) => s + l.sol, 0);
  return { lines, totalSol, totalUsd: totalSol * input.solPriceUSD };
}

/** The unavoidable on-chain floor for a metadata-bearing token (no LP, no service fee). */
export function protocolFloorSol(wantMetadata = true): number {
  return calculate({
    wantMetadata,
    revokeAuthorities: false,
    wantLP: false,
    lpSeedSol: 0,
    burnLP: false,
    serviceFeeSol: 0,
    solPriceUSD: 0,
  }).totalSol;
}

// Worked example when run directly (npx tsx src/cost-model.ts)
// Guarded so importing the module never prints.
declare const require: { main?: unknown } | undefined;
declare const module: unknown;
if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
  const example = calculate({
    wantMetadata: true,
    revokeAuthorities: true,
    wantLP: true,
    lpSeedSol: 5,
    burnLP: true,
    serviceFeeSol: 0, // pure protocol (spl-token CLI path)
    solPriceUSD: 200,
  });
  // eslint-disable-next-line no-console
  console.log("Solana SPL token launch — worked example (5 SOL LP, authorities revoked, DIY):\n");
  for (const l of example.lines) {
    // eslint-disable-next-line no-console
    console.log(
      `  ${l.label.padEnd(46)} ${l.sol.toFixed(6)} SOL  ($${l.usd.toFixed(2)})` +
        (l.note ? `   — ${l.note}` : ""),
    );
  }
  // eslint-disable-next-line no-console
  console.log(
    `\n  ${"TOTAL".padEnd(46)} ${example.totalSol.toFixed(6)} SOL  ($${example.totalUsd.toFixed(2)})`,
  );
  // eslint-disable-next-line no-console
  console.log(`\n  Protocol floor (bare token, no LP): ${protocolFloorSol().toFixed(6)} SOL`);
}
