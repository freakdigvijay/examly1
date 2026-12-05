import { EventEmitter } from "events";

export type SupportMessageDto = {
  id: string;
  userId: string;
  senderRole: "student" | "admin";
  senderId: string;
  senderName: string;
  message: string;
  readByAdmin: boolean;
  readByStudent: boolean;
  createdAt: string;
};

export type SupportThreadDto = {
  userId: string;
  userName: string;
  userEmail: string;
  userAvatar: string | null;
  membershipTier: string;
  status: "open" | "resolved";
  unreadCount: number;
  lastMessage: string;
  lastMessageAt: string;
  lastSenderRole: "student" | "admin";
  messages: SupportMessageDto[];
};

export type SupportRealtimeEvent =
  | {
      type: "message:created";
      userId: string;
      message: SupportMessageDto;
      threadStatus: "open" | "resolved";
      userName?: string;
      userEmail?: string;
      userAvatar?: string | null;
      membershipTier?: string;
    }
  | {
      type: "thread:updated";
      userId: string;
      status?: "open" | "resolved";
      readBy?: "admin" | "student";
    };

const globalForSupport = globalThis as typeof globalThis & {
  __examlySupportBus?: EventEmitter;
};

export const supportBus: EventEmitter =
  globalForSupport.__examlySupportBus ??
  (() => {
    const bus = new EventEmitter();
    bus.setMaxListeners(200);
    globalForSupport.__examlySupportBus = bus;
    return bus;
  })();

export function emitSupportEvent(event: SupportRealtimeEvent) {
  supportBus.emit("support:event", event);
}
