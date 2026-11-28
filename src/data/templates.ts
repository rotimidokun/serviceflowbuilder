import type { FlowTemplate } from '../types';

/**
 * Built-in service flow templates.
 *
 * These were previously hardcoded in `main.js`. They ship with the app,
 * so every user sees the same set. Adding a template here is all that's
 * needed to make it available in the selector.
 */
export const templates: FlowTemplate[] = [
  {
    key: '1',
    label: 'Sunday - Single Service',
    flow: {
      title: 'FEBRUARY/15/2026 FLOW',
      startTime: '9:00 am',
      items: [
        { duration: '25 Min', activity: 'Y.I.C', owner: '' },
        { duration: '5 Min', activity: 'Call To Worship', owner: 'MP' },
        { duration: '15 Min', activity: 'Praise & Worship', owner: 'MP' },
        { duration: '7 Min', activity: 'Prayer Session 1', owner: 'MLA' },
        { duration: '7 Min', activity: 'Prayer Session 2', owner: 'Kore' },
        { duration: '4 Min', activity: 'Confession', owner: 'Onyin' },
        { duration: '7 Min', activity: 'Prayer Session 3', owner: 'Onyin' },
        { duration: '10 Min', activity: 'Special Number', owner: 'M.P' },
        { duration: '30 Min', activity: 'The Word', owner: '' },
        { duration: '5 Min', activity: 'Q&A', owner: '' },
        { duration: '5 Min', activity: 'Welcome ⬇️⬇️⬇️ Offering', owner: 'PJ' },
        { duration: '', activity: 'Closing', owner: '' },
      ],
    },
  },
  {
    key: '2',
    label: 'Sunday - Two Services',
    flow: {
      title: 'FEBRUARY/15/2026 FLOW (Two Services)',
      startTime: '8:00 am',
      items: [
        { duration: '90 Min', activity: 'First Service', owner: 'Morning Team' },
        { duration: '30 Min', activity: 'Intermission', owner: '' },
        { duration: '90 Min', activity: 'Second Service', owner: 'Afternoon Team' },
        { duration: '', activity: 'Closing', owner: '' },
      ],
    },
  },
  {
    key: 'tg-1',
    label: 'Sunday - Thanksgiving Single Service',
    flow: {
      title: 'FEBRUARY/01/2026 FLOW [Thanksgiving]',
      startTime: '9:00 am',
      items: [
        { duration: '25 Min', activity: 'Y.I.C', owner: '' },
        { duration: '5 Min', activity: 'Call To Worship', owner: 'MP' },
        { duration: '15 Min', activity: 'Praise & Worship', owner: 'MP' },
        { duration: '10 Min', activity: 'Congregational Prayer / Confession', owner: 'Onyin' },
        { duration: '15 Min', activity: 'Testimony', owner: 'P.Shegs' },
        { duration: '10 Min', activity: 'Shop For Free Info', owner: '' },
        { duration: '10 Min', activity: 'Special Number', owner: 'M.P' },
        { duration: '15 Min', activity: 'The Word', owner: '' },
        { duration: '10 Min', activity: 'Thanksgiving', owner: 'MLA' },
        { duration: '5 Min', activity: 'Welcome ⬇️⬇️⬇️ Offering', owner: 'PJ' },
        { duration: '', activity: 'Closing', owner: '' },
      ],
    },
  },
  {
    key: 'wed-p',
    label: 'Winning Edge - Physical',
    flow: {
      title: 'WINNING EDGE PHYSICAL FLOW',
      startTime: '6:30 pm',
      items: [
        { duration: '15 Min', activity: 'Opening Prayer', owner: '' },
        { duration: '20 Min', activity: 'Praise & Worship', owner: '' },
        { duration: '40 Min', activity: 'The Word', owner: '' },
        { duration: '10 Min', activity: 'Offering & Announcements', owner: '' },
        { duration: '', activity: 'Closing', owner: '' },
      ],
    },
  },
  {
    key: 'wed-v',
    label: 'Winning Edge - Virtual',
    flow: {
      title: 'WINNING EDGE VIRTUAL FLOW',
      startTime: '7:00 pm',
      items: [
        { duration: '5 Min', activity: 'Countdown', owner: 'Video' },
        { duration: '15 Min', activity: 'Praise & Worship', owner: 'Video' },
        { duration: '25 Min', activity: 'Sermon', owner: 'Video' },
        { duration: '1 Min', activity: 'Offering', owner: 'Video' },
        { duration: '5 Min', activity: 'First Timer Recognition', owner: 'Video' },
        { duration: '', activity: 'Closing', owner: 'Video' },
      ],
    },
  },
];

/** The template used when there is no saved state. */
export const DEFAULT_TEMPLATE_KEY = '1';

export function getTemplate(key: string | undefined): FlowTemplate | undefined {
  if (!key) return undefined;
  return templates.find((t) => t.key === key);
}

/** Deep-clone a template so edits never mutate the source. */
export function cloneTemplate(key: string): FlowTemplate['flow'] | undefined {
  const template = getTemplate(key);
  if (!template) return undefined;
  return JSON.parse(JSON.stringify(template.flow));
}
