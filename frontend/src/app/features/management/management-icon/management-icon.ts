import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const CIRCLE = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z';

/** Stroke outlines on a 24 × 24 grid. */
const ICONS = {
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6',
  operations: 'M9 3.5h6V7H9zM9 5.5H6V20h12V5.5h-3M9 11.5h6M9 15.5h4',
  menu: 'M6 3v6a2.5 2.5 0 0 0 5 0V3M8.5 3v18M17 21v-7h-2.5V7.5C14.5 5 15.5 3 17 3z',
  employees:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.4c2.1.8 3.5 2.8 3.5 5.6',
  reports: 'M4 20h16M7 20v-7M12 20V5M17 20V10',
  settings:
    'M12 18.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1',
  external: 'M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9',
  'sign-out': 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9.5',
  accepting: `${CIRCLE}M8 12.5l2.8 2.8L16 9.5`,
  paused: `${CIRCLE}M10 9v6M14 9v6`,
  pause: 'M8.5 5v14M15.5 5v14',
  resume: 'M8 5l11 7-11 7z',
  warning: 'M12 4L2.8 20h18.4zM12 10v4.5M12 17.2v.1',
  refresh: 'M20 11A8 8 0 0 0 5.5 7.3L4 9M4 4v5h5M4 13a8 8 0 0 0 14.5 3.7L20 15M20 20v-5h-5',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  forward: 'M5 12h14M13 6l6 6-6 6',
  orders: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  clock: `${CIRCLE}M12 7.5V12l3 2`,
  cooking: 'M5 10h14v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM2.5 10h19M9 6.5V4M12 6.5V3M15 6.5V4',
  attention: 'M13 3L5 14h6l-1 7 8-11h-6z',
  delivery:
    'M6 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 17.5h5c.3-2.7 1.4-4.5 3.3-5.7M18.5 15L15.5 5H12.5M3 15c.6-2.2 2.3-3.5 4.5-3.5h3.5M3.5 5.5h6v6h-6z',
  takeaway: 'M5 8h14l-1 13H6zM9 8V7a3 3 0 0 1 6 0v1',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20',
  bell: 'M6 17h12l-1.5-2.5V10a4.5 4.5 0 0 0-9 0v4.5zM10 20h4M12 5.5V3.5',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8.5 9h7M8.5 13h4',
  phone:
    'M6 3.5h3l1.5 4-2 1.5a11 11 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16 16 0 0 1 4 5.7a2 2 0 0 1 2-2.2z',
} as const;

export type ManagementIconName = keyof typeof ICONS;

/** Icons that point along the reading direction and flip in Arabic. */
const DIRECTIONAL: ReadonlySet<ManagementIconName> = new Set<ManagementIconName>([
  'external',
  'sign-out',
  'forward',
  'delivery',
]);

/** Decorative line icon; the visible label next to it carries the meaning. */
@Component({
  selector: 'app-management-icon',
  template: `
    <svg viewBox="0 0 24 24" focusable="false" [class.is-directional]="directional()">
      <path [attr.d]="path()" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
      inline-size: 1.25em;
      block-size: 1.25em;
      vertical-align: -0.25em;
    }

    svg {
      inline-size: 100%;
      block-size: 100%;
      fill: none;
      stroke: currentcolor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    :host-context([dir='rtl']) .is-directional {
      transform: scaleX(-1);
    }
  `,
  host: { 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManagementIcon {
  readonly name = input.required<ManagementIconName>();

  protected readonly path = computed(() => ICONS[this.name()]);
  protected readonly directional = computed(() => DIRECTIONAL.has(this.name()));
}
