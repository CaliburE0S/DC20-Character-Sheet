import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";

import { MAX_ADVANTAGE_LEVEL } from "./store";

type DieAdvantageProps = {
  advantage?: "ADVANTAGE" | "DISADVANTAGE" | null;
  /** Steps of advantage: level n rolls n + 1 dice and keeps one */
  level?: number;
  onChange: (advantage: "ADVANTAGE" | "DISADVANTAGE" | null) => void;
  onLevelChange?: (level: number) => void;
};

const LEVELS = Array.from({ length: MAX_ADVANTAGE_LEVEL }, (_, i) => i + 1);

export function DieAdvantage({
  advantage,
  level = 1,
  onChange,
  onLevelChange,
}: DieAdvantageProps) {
  return (
    <>
      <ToggleButtonGroup
        color="primary"
        value={advantage}
        exclusive
        onChange={(_, value) => {
          onChange(value);
        }}
        aria-label="Advantage / Disadvantage"
        fullWidth
        sx={{
          borderRadius: 0,
          py: 1,
          ".MuiToggleButton-root": { borderRadius: 0 },
        }}
      >
        <ToggleButton
          value="DISADVANTAGE"
          sx={{ borderWidth: 0, borderRightWidth: 1 }}
        >
          Dis
        </ToggleButton>
        <ToggleButton value="ADVANTAGE" sx={{ border: 0 }}>
          Adv
        </ToggleButton>
      </ToggleButtonGroup>
      {advantage && onLevelChange && (
        <ToggleButtonGroup
          color="primary"
          value={level}
          exclusive
          onChange={(_, value) => {
            if (value !== null) onLevelChange(value);
          }}
          aria-label="Advantage steps"
          fullWidth
          size="small"
          sx={{
            borderRadius: 0,
            pb: 1,
            ".MuiToggleButton-root": { borderRadius: 0, border: 0 },
          }}
        >
          {LEVELS.map((l) => (
            <ToggleButton
              key={l}
              value={l}
              title={`Roll ${l + 1} dice, keep the ${
                advantage === "ADVANTAGE" ? "highest" : "lowest"
              }`}
            >
              ×{l}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      )}
    </>
  );
}
