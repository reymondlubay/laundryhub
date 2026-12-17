import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import dayjs from "dayjs";
import { API_ERRORS } from "../../../constants/messages";
import { USER_ROLE_EMPLOYEE } from "../../../constants/roles";
import { USER_STATUS_ACTIVE, type UserStatusValue } from "../../../constants/status";
import authService from "../../../services/authService";
import notificationMessageService, {
  type NotificationMessage,
} from "../../../services/notificationMessageService";
import userService from "../../../services/userService";
import {
  buildEmployeeDisplayName,
  mapUsersToEmployeeOptions,
  mergeEmployeeOptions,
  type EmployeeOption,
} from "../../../utils/employeeOptions";

const POLL_MS = 60_000;

const formatShowDate = (value: string): string => {
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format("MM-DD-YY h:mm A") : "";
};

const NotificationMessageModal: React.FC = () => {
  const [queue, setQueue] = useState<NotificationMessage[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [confirmation, setConfirmation] = useState("");
  const [readBy, setReadBy] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bounce, setBounce] = useState(0);

  const canClose =
    queue.length > 0 && confirmation.trim() === "READ" && Boolean(readBy);
  const wasOpenRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const items = await notificationMessageService.getPending();
      setQueue(items);
    } catch {
      // Keep the transaction page usable if the notice check fails.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  useEffect(() => {
    const loadEmployees = async () => {
      try {
        const users = await userService.getAll();
        setEmployees(mapUsersToEmployeeOptions(users));
      } catch {
        const currentUser = authService.getCurrentUser();
        if (currentUser?.role === USER_ROLE_EMPLOYEE && currentUser.id) {
          setEmployees([
            {
              id: currentUser.id,
              name: buildEmployeeDisplayName(currentUser),
              status:
                (currentUser as { status?: UserStatusValue }).status ??
                USER_STATUS_ACTIVE,
            },
          ]);
        }
      }
    };
    void loadEmployees();
  }, []);

  useEffect(() => {
    const open = queue.length > 0;
    if (open && !wasOpenRef.current) {
      setConfirmation("");
      setReadBy("");
      setError(null);
    }
    wasOpenRef.current = open;
  }, [queue.length]);

  const employeeChoices = mergeEmployeeOptions(employees);

  const handleClose = async () => {
    if (!canClose || submitting) return;
    const ids = queue.map((item) => item.id);
    try {
      setSubmitting(true);
      setError(null);
      await notificationMessageService.markReadAll({
        confirmation: "READ",
        readBy,
        ids,
      });
      setQueue((previous) => previous.filter((item) => !ids.includes(item.id)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : API_ERRORS.SAVE_FAILED);
      void refresh();
    } finally {
      setSubmitting(false);
    }
  };

  if (queue.length === 0) return null;

  const nudge = () => setBounce((count) => count + 1);

  return (
    <Dialog
      open
      disableEscapeKeyDown
      onClose={(_event, reason) => {
        if (reason === "backdropClick") nudge();
      }}
      fullWidth
      maxWidth="sm"
      sx={{ zIndex: (theme) => theme.zIndex.modal + 2 }}
      slotProps={{
        paper: {
          sx: {
            ...(bounce > 0
              ? {
                  animation: `${
                    bounce % 2 === 0
                      ? "notificationNoticeBounce"
                      : "notificationNoticeBounceAlt"
                  } 0.45s ease`,
                }
              : {}),
            "@keyframes notificationNoticeBounce": {
              "0%": { transform: "scale(1)" },
              "35%": { transform: "scale(1.045)" },
              "70%": { transform: "scale(0.98)" },
              "100%": { transform: "scale(1)" },
            },
            "@keyframes notificationNoticeBounceAlt": {
              "0%": { transform: "scale(1)" },
              "35%": { transform: "scale(1.045)" },
              "70%": { transform: "scale(0.98)" },
              "100%": { transform: "scale(1)" },
            },
          },
        },
      }}
    >
      <DialogTitle sx={{ color: "#ff5252", fontWeight: 800 }}>
        Notification message
      </DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ mb: 2 }}>
          {queue.map((item) => (
            <Box key={item.id}>
              {item.showDate ? (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                  Show date: {formatShowDate(item.showDate)}
                </Typography>
              ) : null}
              <Box
                sx={{
                  p: 2.5,
                  borderRadius: 1,
                  bgcolor: "#fff4cc",
                  color: "#4a3200",
                  border: "2px solid #f5b400",
                  boxShadow: "0 0 0 4px rgba(245, 180, 0, 0.35)",
                }}
              >
                <Typography
                  sx={{
                    whiteSpace: "pre-wrap",
                    fontSize: "1.25rem",
                    fontWeight: 800,
                    lineHeight: 1.4,
                    color: "inherit",
                  }}
                >
                  {item.message}
                </Typography>
                <Typography sx={{ mt: 1.5, fontWeight: 800, color: "#8a5a00" }}>
                  -By {item.createdByName?.trim() || "Unknown"}
                </Typography>
              </Box>
            </Box>
          ))}
        </Stack>
        <Typography variant="body2" sx={{ mb: 2 }}>
          Type READ, select the employee who read this message, then click
          Close. This notice stays open until then, and it will not show again
          after it is read.
        </Typography>
        {error ? (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        ) : null}
        <TextField
          label='Type "READ"'
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          fullWidth
          autoComplete="off"
          sx={{ mb: 2 }}
        />
        <FormControl fullWidth>
          <InputLabel id="notification-read-by-label">Read by</InputLabel>
          <Select
            labelId="notification-read-by-label"
            label="Read by"
            value={readBy}
            onChange={(event) => setReadBy(event.target.value)}
            MenuProps={{
              sx: { zIndex: (theme) => theme.zIndex.modal + 10 },
            }}
          >
            <MenuItem value="">
              <em>Select employee</em>
            </MenuItem>
            {employeeChoices.map((employee) => (
              <MenuItem key={employee.id} value={employee.id}>
                {employee.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button
          variant="contained"
          fullWidth
          onClick={() => void handleClose()}
          disabled={!canClose || submitting}
        >
          {submitting ? "Closing…" : "Close"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default NotificationMessageModal;
