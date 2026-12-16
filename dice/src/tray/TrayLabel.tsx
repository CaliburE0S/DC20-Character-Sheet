import Box from "@mui/material/Box";
import Fade from "@mui/material/Fade";

/**
 * Name of the roll ("Initiative", "Longsword attack") drawn like an engraving
 * on the floor of the tray, behind the action. Purely decorative.
 */
export function TrayLabel({ label }: { label?: string | null }) {
  return (
    <Fade in={Boolean(label)} timeout={400}>
      <Box
        component="div"
        sx={{
          position: "absolute",
          left: "12%",
          right: "12%",
          top: "72%",
          pointerEvents: "none",
          userSelect: "none",
          display: "flex",
          alignItems: "center",
          gap: 1.5,
          color: "rgba(255, 240, 215, 0.34)",
          // light from above: dark lower edge + faint highlight reads as carved
          textShadow:
            "0 1px 0 rgba(0, 0, 0, 0.75), 0 -1px 0 rgba(255, 255, 255, 0.08)",
          "&::before, &::after": {
            content: '""',
            flex: 1,
            height: "1px",
            background:
              "linear-gradient(90deg, transparent, rgba(255, 240, 215, 0.28), transparent)",
          },
        }}
      >
        <Box
          component="span"
          sx={{
            fontFamily: '"Georgia", "Times New Roman", serif',
            fontSize: "22px",
            fontVariant: "small-caps",
            letterSpacing: "0.14em",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            maxWidth: "80%",
          }}
        >
          {label}
        </Box>
      </Box>
    </Fade>
  );
}
