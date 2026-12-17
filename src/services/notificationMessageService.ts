import dayjs from "dayjs";
import axiosClient from "./axiosClient";
import API_ROUTES from "../constants/apiRoutes";
import { API_ERRORS } from "../constants/messages";

export const SHOW_DATE_GRACE_MINUTES = 5;

export const earliestShowDate = () =>
  dayjs().subtract(SHOW_DATE_GRACE_MINUTES, "minute");

export interface NotificationMessage {
  id: string;
  message: string;
  showDate: string;
  createdBy: string;
  createdByName: string | null;
  readBy: string | null;
  readByName: string | null;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
  authorRole: string | null;
  skipForOwnAccount: boolean;
}

export interface NotificationMessagePayload {
  message: string;
  showDate: string;
  createdBy: string;
  skipForOwnAccount?: boolean;
}

export interface MarkNotificationMessageReadPayload {
  confirmation: "READ";
  readBy: string;
  ids: string[];
}

const normalize = (raw: unknown): NotificationMessage => {
  const item = raw as Record<string, unknown>;
  const text = (value: unknown): string | null => {
    if (value == null || value === "") return null;
    return String(value);
  };
  return {
    id: String(item.id ?? ""),
    message: String(item.message ?? ""),
    showDate: String(item.showDate ?? item.showdate ?? ""),
    createdBy: String(item.createdBy ?? item.createdby ?? ""),
    createdByName: text(item.createdByName ?? item.createdbyname),
    readBy: text(item.readBy ?? item.readby),
    readByName: text(item.readByName ?? item.readbyname),
    readAt: text(item.readAt ?? item.readat),
    createdAt: String(item.createdAt ?? item.createdat ?? ""),
    updatedAt: String(item.updatedAt ?? item.updatedat ?? ""),
    authorRole: text(item.authorRole ?? item.authorrole),
    skipForOwnAccount: Boolean(
      item.skipForOwnAccount ?? item.skipforownaccount ?? false,
    ),
  };
};

const extractErrorMessage = (error: unknown, fallback: string): string => {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof (error as { response?: { data?: { message?: string } } }).response
      ?.data?.message === "string"
  ) {
    return (
      (error as { response?: { data?: { message?: string } } }).response?.data
        ?.message || fallback
    );
  }
  if (error instanceof Error) return error.message;
  return fallback;
};

const extractItems = (data: {
  items?: unknown;
  data?: { items?: unknown };
}): NotificationMessage[] => {
  const rows = Array.isArray(data.items)
    ? data.items
    : Array.isArray(data.data?.items)
      ? data.data.items
      : [];
  return rows.map(normalize);
};

export type NotificationMessageList = {
  items: NotificationMessage[];
  enabled: boolean;
  receiveOthers: boolean;
};

const readFlag = (value: unknown, fallback = true): boolean => {
  if (typeof value === "boolean") return value;
  return fallback;
};

const notificationMessageService = {
  getAll: async (): Promise<NotificationMessageList> => {
    try {
      const { data } = await axiosClient.get(API_ROUTES.NOTIFICATION_MESSAGES);
      return {
        items: extractItems(data),
        enabled: readFlag(data.enabled ?? data.data?.enabled),
        receiveOthers: readFlag(data.receiveOthers ?? data.data?.receiveOthers),
      };
    } catch (error: unknown) {
      throw new Error(extractErrorMessage(error, API_ERRORS.SAVE_FAILED));
    }
  },

  setSettings: async (patch: {
    enabled?: boolean;
    receiveOthers?: boolean;
  }): Promise<{ enabled: boolean; receiveOthers: boolean }> => {
    try {
      const { data } = await axiosClient.put(
        API_ROUTES.NOTIFICATION_MESSAGE_SETTINGS,
        patch,
      );
      return {
        enabled: readFlag(data.enabled),
        receiveOthers: readFlag(data.receiveOthers),
      };
    } catch (error: unknown) {
      throw new Error(extractErrorMessage(error, API_ERRORS.SAVE_FAILED));
    }
  },

  getPending: async (): Promise<NotificationMessage[]> => {
    try {
      const { data } = await axiosClient.get(
        API_ROUTES.NOTIFICATION_MESSAGES_PENDING,
      );
      return extractItems(data);
    } catch (error: unknown) {
      throw new Error(extractErrorMessage(error, API_ERRORS.SAVE_FAILED));
    }
  },

  create: async (
    payload: NotificationMessagePayload,
  ): Promise<NotificationMessage> => {
    try {
      const { data } = await axiosClient.post(
        API_ROUTES.NOTIFICATION_MESSAGES,
        payload,
      );
      return normalize(data.item);
    } catch (error: unknown) {
      throw new Error(extractErrorMessage(error, API_ERRORS.SAVE_FAILED));
    }
  },

  update: async (
    id: string,
    payload: NotificationMessagePayload,
  ): Promise<NotificationMessage> => {
    try {
      const { data } = await axiosClient.put(
        `${API_ROUTES.NOTIFICATION_MESSAGES}/${id}`,
        payload,
      );
      return normalize(data.item);
    } catch (error: unknown) {
      throw new Error(extractErrorMessage(error, API_ERRORS.SAVE_FAILED));
    }
  },

  delete: async (id: string): Promise<void> => {
    try {
      await axiosClient.delete(`${API_ROUTES.NOTIFICATION_MESSAGES}/${id}`);
    } catch (error: unknown) {
      throw new Error(extractErrorMessage(error, API_ERRORS.SAVE_FAILED));
    }
  },

  markReadAll: async (
    payload: MarkNotificationMessageReadPayload,
  ): Promise<NotificationMessage[]> => {
    try {
      const { data } = await axiosClient.post(
        API_ROUTES.NOTIFICATION_MESSAGES_MARK_READ,
        payload,
      );
      return extractItems(data);
    } catch (error: unknown) {
      throw new Error(extractErrorMessage(error, API_ERRORS.SAVE_FAILED));
    }
  },
};

export default notificationMessageService;
