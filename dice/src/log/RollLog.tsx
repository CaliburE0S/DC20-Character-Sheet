import { useEffect, useState } from "react";

import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";

import LogIcon from "@mui/icons-material/FormatListNumberedRounded";

import { LOG_KEY, LOG_SIZE, LogEntry, loadLog } from "./rollLog";

/** The party's last rolls, newest first */
export function RollLog() {
  const [log, setLog] = useState<LogEntry[]>(loadLog);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOG_KEY) setLog(loadLog());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);

  return (
    <>
      <Tooltip title="Roll log" placement="top" disableInteractive>
        <IconButton
          id="roll-log-button"
          aria-controls={open ? "roll-log-menu" : undefined}
          aria-haspopup="true"
          aria-expanded={open ? "true" : undefined}
          onClick={(e) => {
            setLog(loadLog());
            setAnchorEl(e.currentTarget);
          }}
        >
          <LogIcon />
        </IconButton>
      </Tooltip>
      <Menu
        id="roll-log-menu"
        anchorEl={anchorEl}
        open={open}
        onClose={() => setAnchorEl(null)}
        MenuListProps={{ "aria-labelledby": "roll-log-button" }}
        anchorOrigin={{ vertical: "center", horizontal: "right" }}
        transformOrigin={{ vertical: "center", horizontal: "left" }}
      >
        <Stack width="270px" px={1.5} py={0.5} gap={1}>
          <Typography variant="caption" color="text.secondary">
            Last {LOG_SIZE} rolls
          </Typography>
          {log.map((entry) => (
            <Stack key={entry.key} direction="row" gap={1} alignItems="center">
              <Box
                component="span"
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  flexShrink: 0,
                  backgroundColor: entry.color,
                }}
              />
              <Box component="div" flexGrow={1} minWidth={0}>
                <Typography variant="body2" noWrap>
                  {entry.label ? (
                    <>
                      <b>{entry.label}</b>
                      <Typography component="span" variant="body2" color="text.secondary">
                        {" "}· {entry.name}{" "}
                      </Typography>
                    </>
                  ) : (
                    <>{entry.name} </>
                  )}
                  <Typography component="span" variant="caption" color="text.secondary">
                    {new Date(entry.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  </Typography>
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ wordBreak: "break-word" }}>
                  {entry.text}
                </Typography>
              </Box>
              <Typography variant="h6" lineHeight={1}>
                {entry.total}
              </Typography>
            </Stack>
          ))}
          {log.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              No rolls yet
            </Typography>
          )}
        </Stack>
      </Menu>
    </>
  );
}
