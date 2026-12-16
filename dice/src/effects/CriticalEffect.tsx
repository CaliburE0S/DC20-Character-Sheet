import { useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import { keyframes } from "@mui/material/styles";

import { DiceRoll } from "../types/DiceRoll";
import { getDieFromDice } from "../helpers/getDieFromDice";
import { Critical, getCritical, playCriticalSound } from "./critical";

const CRIT_MS = 1800;
const FUMBLE_MS = 1100;
const DURATION_MS = CRIT_MS;

const divineGlow = keyframes`
  0% { opacity: 0; transform: scale(0.6); }
  15% { opacity: 1; transform: scale(1); }
  55% { opacity: 0.85; }
  100% { opacity: 0; transform: scale(1.15); }
`;
const raysTurn = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(40deg); }
`;
const damageFlash = keyframes`
  0% { opacity: 0; }
  8% { opacity: 1; }
  25% { opacity: 0.25; }
  38% { opacity: 0.9; }
  60% { opacity: 0.15; }
  100% { opacity: 0; }
`;
const shake = keyframes`
  0%, 100% { transform: translate(0, 0); }
  10% { transform: translate(-6px, 3px); }
  20% { transform: translate(5px, -4px); }
  30% { transform: translate(-4px, -2px); }
  40% { transform: translate(3px, 4px); }
  50% { transform: translate(-2px, 1px); }
  60% { transform: translate(0, 0); }
`;

/**
 * Brief overlay when a roll finishes on a natural 20 (divine light) or a
 * natural 1 (red damage flash), with a matching sound.
 */
export function CriticalEffect({
  roll,
  values,
  volume = 1,
}: {
  roll?: DiceRoll | null;
  values?: Record<string, number | null>;
  volume?: number;
}) {
  const finishedCritical = useMemo<{ key: string; critical: Critical } | null>(() => {
    if (!roll || !values || roll.hidden) return null;
    try {
      const dice = getDieFromDice(roll);
      if (dice.length === 0 || dice.some((d) => typeof values[d.id] !== "number")) return null;
      return { key: dice[0].id, critical: getCritical(roll, values) };
    } catch {
      return null; // malformed roll from another client: no effect
    }
  }, [roll, values]);

  // A roll already finished when this tray appears is not replayed
  const lastKey = useRef<string | null | undefined>(undefined);
  const [active, setActive] = useState<{ critical: Critical; n: number } | null>(null);
  useEffect(() => {
    const key = finishedCritical?.key ?? null;
    if (lastKey.current === undefined) {
      lastKey.current = key;
      return;
    }
    if (!finishedCritical || key === lastKey.current) return;
    lastKey.current = key;
    if (!finishedCritical.critical) return;
    setActive((a) => ({ critical: finishedCritical.critical, n: (a?.n ?? 0) + 1 }));
    playCriticalSound(finishedCritical.critical, volume);
  }, [finishedCritical, volume]);
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => setActive(null), active.critical === "CRIT" ? CRIT_MS : FUMBLE_MS);
    return () => clearTimeout(t);
  }, [active]);

  if (!active) return null;
  const anim = `${DURATION_MS}ms ease-out forwards`;
  if (active.critical === "CRIT") {
    return (
      <Box key={active.n} component="div" sx={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden", zIndex: 1 }}>
        <Box
          component="div"
          sx={{
            position: "absolute",
            inset: "-25%",
            animation: `${divineGlow} ${anim}`,
            background:
              "radial-gradient(circle at 50% 45%, rgba(255,255,240,0.95) 0%, rgba(255,236,170,0.75) 14%, rgba(255,210,110,0.35) 34%, rgba(255,200,80,0) 62%)",
            mixBlendMode: "screen",
          }}
        />
        <Box
          component="div"
          sx={{
            position: "absolute",
            inset: "-50%",
            opacity: 0,
            animation: `${divineGlow} ${anim}, ${raysTurn} ${DURATION_MS}ms linear forwards`,
            background:
              "repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,240,190,0.2) 0deg 5deg, rgba(255,240,190,0) 5deg 20deg)",
            WebkitMaskImage: "radial-gradient(circle at 50% 50%, black 6%, transparent 36%)",
            maskImage: "radial-gradient(circle at 50% 50%, black 6%, transparent 36%)",
            mixBlendMode: "screen",
          }}
        />
      </Box>
    );
  }
  return (
    <Box key={active.n} component="div" sx={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden", zIndex: 1, animation: `${shake} 600ms ease-out` }}>
      <Box
        component="div"
        sx={{
          position: "absolute",
          inset: 0,
          opacity: 0,
          animation: `${damageFlash} ${FUMBLE_MS}ms ease-out forwards`,
          background:
            "radial-gradient(ellipse at 50% 50%, rgba(255,0,0,0.12) 35%, rgba(200,0,0,0.55) 75%, rgba(150,0,0,0.85) 100%)",
          boxShadow: "inset 0 0 60px 20px rgba(220,0,0,0.7)",
        }}
      />
    </Box>
  );
}
