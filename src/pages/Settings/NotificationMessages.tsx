import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import ReplayIcon from "@mui/icons-material/Replay";
import { DateTimePicker, LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import dayjs, { type Dayjs } from "dayjs";
import ConfirmDialog from "../../components/ConfirmDialog/ConfirmDialog";
import { usePaginatedTableScroll } from "../../hooks/usePaginatedTableScroll";
import {
  TableHeaderSkeleton,
  TableSkeleton,
} from "../../components/Skeletons/SkeletonComponents";
import { API_ERRORS, UI_TEXT } from "../../constants/messages";
import notificationMessageService, {
  earliestShowDate,
  type NotificationMessage,
  type NotificationMessagePayload,
} from "../../services/notificationMessageService";
import { isAdmin } from "../../utils/roleAccess";
import userService from "../../services/userService";
import {
  mapUsersToEmployeeOptions,
  mergeEmployeeOptions,
  type EmployeeOption,
} from "../../utils/employeeOptions";
import { ignoreBackdropClose } from "../../utils/muiDialogClose";

const dateLineSx = {
  display: "block",
  fontSize: "inherit",
  lineHeight: 1.35,
  whiteSpace: "nowrap",
} as const;

const dateCellSx = { verticalAlign: "top", minWidth: 96 } as const;
const nameCellSx = { whiteSpace: "nowrap" } as const;
const messageCellSx = { width: 160, maxWidth: 160 } as const;
const createdByCellSx = { width: 120, maxWidth: 120 } as const;
const actionCellSx = { whiteSpace: "nowrap", px: 1 } as const;
const clampTwoLinesSx = {
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
  wordBreak: "break-word",
  fontSize: "inherit",
  lineHeight: 1.35,
} as const;

const DateTimeLines = ({ value }: { value?: string | null }) => {
  if (!value) return <>—</>;
  const parsed = dayjs(value);
  if (!parsed.isValid()) return <>—</>;
  return (
    <Box>
      <Typography component="span" sx={dateLineSx}>
        {parsed.format("MM-DD-YY")}
      </Typography>
      <Typography component="span" sx={dateLineSx}>
        {parsed.format("h:mm A")}
      </Typography>
    </Box>
  );
};

const oneLine = (value: string): string => value.replace(/\s+/g, " ").trim();

type FormState = {
  message: string;
  showDate: Dayjs | null;
  createdBy: string;
  skipForOwnAccount: boolean;
};

const emptyForm: FormState = {
  message: "",
  showDate: null,
  createdBy: "",
  skipForOwnAccount: false,
};

const NotificationMessagesPage: React.FC = () => {
  const [items, setItems] = useState<NotificationMessage[]>([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [receiveOthers, setReceiveOthers] = useState(true);
  const adminUser = isAdmin();
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [editing, setEditing] = useState<NotificationMessage | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const {
    tableContainerRef,
    onPageChange: makePageChange,
    onRowsPerPageChange: makeRowsChange,
  } = usePaginatedTableScroll();

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [data, users] = await Promise.all([
        notificationMessageService.getAll(),
        userService.getAll(),
      ]);
      setItems(data.items);
      setNotificationsEnabled(data.enabled);
      setReceiveOthers(data.receiveOthers);
      setEmployees(mapUsersToEmployeeOptions(users));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : API_ERRORS.SAVE_FAILED);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(0);
  }, [items.length]);

  const pagedItems = useMemo(
    () => items.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [items, page, rowsPerPage],
  );

  const employeeChoices = useMemo(() => {
    if (!editing?.createdBy) return employees;
    return mergeEmployeeOptions(employees, {
      id: editing.createdBy,
      firstName: editing.createdByName ?? undefined,
    });
  }, [editing, employees]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...emptyForm,
      showDate: dayjs(),
    });
    setDialogError(null);
    setDialogOpen(true);
  };

  const openEdit = (item: NotificationMessage) => {
    if (item.readAt) return;
    setEditing(item);
    setForm({
      message: item.message || "",
      showDate: item.showDate ? dayjs(item.showDate) : null,
      createdBy: item.createdBy || "",
      skipForOwnAccount: Boolean(item.skipForOwnAccount),
    });
    setDialogError(null);
    setDialogOpen(true);
  };

  const openRecreate = (item: NotificationMessage) => {
    setEditing(null);
    setForm({
      message: item.message || "",
      showDate: null,
      createdBy: "",
      skipForOwnAccount: false,
    });
    setDialogError(null);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditing(null);
    setForm(emptyForm);
    setDialogError(null);
  };

  const keepsExistingShowDate = (): boolean => {
    if (!editing?.showDate || !form.showDate?.isValid()) return false;
    return form.showDate.isSame(dayjs(editing.showDate), "minute");
  };

  const pickerMinDateTime = () => {
    const earliest = earliestShowDate();
    if (!editing?.showDate) return earliest;
    const original = dayjs(editing.showDate);
    return original.isValid() && original.isBefore(earliest) ? original : earliest;
  };

  const validateForm = (): string | null => {
    if (!form.message.trim()) return "Message is required.";
    if (!form.showDate || !form.showDate.isValid()) {
      return "Show date and time is required.";
    }
    if (!keepsExistingShowDate() && form.showDate.isBefore(earliestShowDate())) {
      return "Show date must be no earlier than 5 minutes ago.";
    }
    if (!form.createdBy) return "Select the employee who created this message.";
    return null;
  };

  const handleSubmit = async () => {
    const validationError = validateForm();
    if (validationError) {
      setDialogError(validationError);
      return;
    }

    const payload: NotificationMessagePayload = {
      message: form.message.trim(),
      showDate: form.showDate!.toISOString(),
      createdBy: form.createdBy,
      skipForOwnAccount: adminUser ? form.skipForOwnAccount : false,
    };

    try {
      setSubmitting(true);
      setDialogError(null);
      setError(null);
      if (editing) {
        await notificationMessageService.update(editing.id, payload);
      } else {
        await notificationMessageService.create(payload);
      }
      closeDialog();
      await load();
    } catch (err: unknown) {
      setDialogError(err instanceof Error ? err.message : API_ERRORS.SAVE_FAILED);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteId) return;
    try {
      setError(null);
      await notificationMessageService.delete(deleteId);
      setDeleteId(null);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : API_ERRORS.SAVE_FAILED);
      setDeleteId(null);
    }
  };

  const handleToggleEnabled = async (next: boolean) => {
    try {
      setError(null);
      const saved = await notificationMessageService.setSettings({
        enabled: next,
      });
      setNotificationsEnabled(saved.enabled);
      setReceiveOthers(saved.receiveOthers);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : API_ERRORS.SAVE_FAILED);
    }
  };

  const handleToggleReceiveOthers = async (next: boolean) => {
    try {
      setError(null);
      const saved = await notificationMessageService.setSettings({
        receiveOthers: next,
      });
      setNotificationsEnabled(saved.enabled);
      setReceiveOthers(saved.receiveOthers);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : API_ERRORS.SAVE_FAILED);
    }
  };

  return (
    <Box sx={{ p: { xs: 1.5, md: 2.5 } }}>
      <Paper sx={{ p: { xs: 2, md: 3 }, maxWidth: 1200 }}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          justifyContent="space-between"
          alignItems={{ xs: "stretch", sm: "center" }}
          gap={2}
          sx={{ mb: 2 }}
        >
          <Box>
            <Typography variant="h6">Notification messages</Typography>
            <Typography variant="body2" color="text.secondary">
              A message appears in the center of the Transaction page once the
              show date and time has passed. It stays until someone types READ,
              selects who read it, and closes it. A read message is not shown
              again.
            </Typography>
          </Box>
          <Button variant="contained" onClick={openCreate} disabled={loading}>
            Add message
          </Button>
        </Stack>

        {adminUser ? (
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            sx={{ mb: 1 }}
          >
            <FormControlLabel
              control={
                <Switch
                  checked={notificationsEnabled}
                  onChange={(_event, checked) =>
                    void handleToggleEnabled(checked)
                  }
                />
              }
              label="General Notification"
            />
            <FormControlLabel
              control={
                <Switch
                  checked={receiveOthers}
                  onChange={(_event, checked) =>
                    void handleToggleReceiveOthers(checked)
                  }
                />
              }
              label="Others Notification"
            />
          </Stack>
        ) : null}
        {adminUser && !notificationsEnabled ? (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            General Notification is off. Nothing will show on the Transaction
            page.
          </Typography>
        ) : null}
        {adminUser && !receiveOthers ? (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Others Notification is off. You will not receive notifications from
            employees or other admins.
          </Typography>
        ) : null}

        {error ? (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        ) : null}

        {loading ? (
          <TableContainer>
            <Table
              size="small"
              sx={{ minWidth: adminUser ? 960 : 880 }}
            >
              <TableHeaderSkeleton columns={adminUser ? 8 : 7} />
              <TableSkeleton rows={6} columns={adminUser ? 8 : 7} />
            </Table>
          </TableContainer>
        ) : (
          <>
            <TableContainer ref={tableContainerRef}>
              <Table
                size="small"
                sx={{
                  minWidth: adminUser ? 960 : 880,
                  width: "100%",
                  "& .MuiTableCell-head": { whiteSpace: "nowrap" },
                }}
              >
                <TableHead>
                  <TableRow>
                    <TableCell sx={dateCellSx}>Date Created</TableCell>
                    <TableCell sx={messageCellSx}>Message</TableCell>
                    <TableCell sx={dateCellSx}>Show Date</TableCell>
                    <TableCell sx={createdByCellSx}>Created by</TableCell>
                    {adminUser ? (
                      <TableCell sx={{ whiteSpace: "nowrap" }}>Skip</TableCell>
                    ) : null}
                    <TableCell sx={nameCellSx}>Read by</TableCell>
                    <TableCell sx={dateCellSx}>Read Date</TableCell>
                    <TableCell align="right" sx={actionCellSx}>
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={adminUser ? 8 : 7} align="center">
                        No notification messages yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    pagedItems.map((row) => (
                      <TableRow key={row.id} hover>
                        <TableCell sx={dateCellSx}>
                          <DateTimeLines value={row.createdAt} />
                        </TableCell>
                        <TableCell sx={messageCellSx}>
                          <Typography
                            component="span"
                            title={row.message}
                            sx={clampTwoLinesSx}
                          >
                            {oneLine(row.message)}
                          </Typography>
                        </TableCell>
                        <TableCell sx={dateCellSx}>
                          <DateTimeLines value={row.showDate} />
                        </TableCell>
                        <TableCell sx={createdByCellSx}>
                          <Typography
                            component="span"
                            title={row.createdByName || undefined}
                            sx={clampTwoLinesSx}
                          >
                            {row.createdByName || "—"}
                          </Typography>
                        </TableCell>
                        {adminUser ? (
                          <TableCell sx={{ whiteSpace: "nowrap" }}>
                            {row.skipForOwnAccount ? "Yes" : "No"}
                          </TableCell>
                        ) : null}
                        <TableCell sx={nameCellSx}>
                          {row.readByName || "—"}
                        </TableCell>
                        <TableCell sx={dateCellSx}>
                          <DateTimeLines value={row.readAt} />
                        </TableCell>
                        <TableCell align="right" sx={actionCellSx}>
                          {row.readAt ? null : (
                            <Tooltip title="Edit">
                              <IconButton
                                size="small"
                                color="success"
                                aria-label="Edit"
                                onClick={() => openEdit(row)}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Tooltip title="Recreate">
                            <IconButton
                              size="small"
                              aria-label="Recreate"
                              onClick={() => openRecreate(row)}
                            >
                              <ReplayIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete">
                            <IconButton
                              size="small"
                              color="error"
                              aria-label="Delete"
                              onClick={() => setDeleteId(row.id)}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            {items.length > 0 ? (
              <TablePagination
                component="div"
                count={items.length}
                page={page}
                onPageChange={makePageChange(setPage)}
                rowsPerPage={rowsPerPage}
                onRowsPerPageChange={makeRowsChange(setRowsPerPage, setPage)}
                rowsPerPageOptions={[10, 25, 50]}
              />
            ) : null}
          </>
        )}
      </Paper>

      <Dialog
        open={dialogOpen}
        onClose={ignoreBackdropClose(closeDialog)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>
          {editing ? "Edit notification message" : "Add notification message"}
        </DialogTitle>
        <DialogContent>
          {dialogError ? (
            <Alert severity="error" sx={{ mb: 2 }}>
              {dialogError}
            </Alert>
          ) : null}
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Grid container spacing={2} sx={{ mt: 0.5 }}>
              <Grid size={{ xs: 12 }}>
                  <DateTimePicker
                  label="Show date"
                  value={form.showDate}
                  minDateTime={pickerMinDateTime()}
                  onChange={(value) =>
                    setForm((current) => ({ ...current, showDate: value }))
                  }
                  timeSteps={{ minutes: 1 }}
                  slotProps={{
                    textField: { fullWidth: true, required: true },
                    actionBar: { actions: ["today", "cancel", "accept"] },
                  }}
                />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <TextField
                  label="Message"
                  value={form.message}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      message: event.target.value,
                    }))
                  }
                  fullWidth
                  required
                  multiline
                  minRows={4}
                />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <FormControl fullWidth required>
                  <InputLabel id="notification-created-by-label">
                    Created by
                  </InputLabel>
                  <Select
                    labelId="notification-created-by-label"
                    label="Created by"
                    value={form.createdBy}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        createdBy: event.target.value,
                      }))
                    }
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
              </Grid>
              {adminUser ? (
                <Grid size={{ xs: 12 }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={form.skipForOwnAccount}
                        onChange={(_event, checked) =>
                          setForm((current) => ({
                            ...current,
                            skipForOwnAccount: checked,
                          }))
                        }
                      />
                    }
                    label="Skip for my account"
                  />
                  <Typography variant="caption" color="text.secondary" display="block">
                    When this is on, the message will not show on your own
                    admin account.
                  </Typography>
                </Grid>
              ) : null}
            </Grid>
          </LocalizationProvider>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDialog} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void handleSubmit()}
            disabled={submitting}
          >
            {submitting ? "Saving…" : "Save"}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete notification message?"
        message="This message will be removed and will no longer appear on the Transaction page."
        confirmText={UI_TEXT.DELETE}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDeleteConfirm}
      />
    </Box>
  );
};

export default NotificationMessagesPage;
