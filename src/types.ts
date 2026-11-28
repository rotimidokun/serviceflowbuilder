/**
 * Core domain types for the Service Flow Builder.
 *
 * These mirror the exact JSON shape that the original vanilla-JS app
 * persisted to localStorage, so existing saved data keeps loading
 * without migration.
 */

/** A single row in the service flow (one activity in the order of service). */
export interface FlowItem {
  duration: string;
  activity: string;
  owner: string;
}

/** The full service flow document being edited. */
export interface ServiceFlow {
  title: string;
  date?: string;
  startTime: string;
  items: FlowItem[];
  /** Key of the template this flow was started from (if any). */
  templateKey?: string;
}

/** A named starting point the user can load into the editor. */
export interface FlowTemplate {
  key: string;
  label: string;
  flow: ServiceFlow;
}

/** Export history is stored as a map of title -> flow. */
export type ExportHistory = Record<string, ServiceFlow>;

/** One dated entry in the monthly church calendar. */
export interface CalendarDay {
  date: string;
  topic: string;
}

/** A month of church calendar reference data. */
export interface CalendarMonth {
  name: string;
  theme: string;
  text: string;
  sundays: CalendarDay[];
  wednesdays: CalendarDay[];
}

/** Shape of the `calendar.json` file served from `public/`. */
export interface CalendarData {
  months: CalendarMonth[];
}

/** Which panel is visible on mobile. */
export type MobileTab = 'builder' | 'preview';

/** Which mode the builder sidebar is in: hand-editing or AI chat. */
export type SidebarMode = 'builder' | 'ai';

/** One message in the AI chat. */
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}
