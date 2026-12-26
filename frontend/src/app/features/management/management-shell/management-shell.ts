import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  IsActiveMatchOptions,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';

import { LanguageService } from '../../../core/i18n/language.service';
import { Language } from '../../../core/i18n/translations';
import { RestaurantProfileService } from '../../../core/restaurant/restaurant-profile.service';
import { StaffSessionService } from '../../kitchen/staff-session.service';
import { ManagementIcon, ManagementIconName } from '../management-icon/management-icon';
import { RestaurantControlStore } from '../restaurant-control.store';

type SectionKey = 'home' | 'operations' | 'menu' | 'employees' | 'reports' | 'settings';

interface Section {
  readonly key: SectionKey & ManagementIconName;
  readonly path: string;
}

/** `/management` prefixes every section, so sections match on their full path. */
const EXACT_PATH: IsActiveMatchOptions = {
  paths: 'exact',
  queryParams: 'ignored',
  matrixParams: 'ignored',
  fragment: 'ignored',
};

/** Frame shared by all management screens: identity, navigation and status. */
@Component({
  selector: 'app-management-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ManagementIcon],
  templateUrl: './management-shell.html',
  styleUrl: './management-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManagementShell implements OnInit {
  private readonly session = inject(StaffSessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  protected readonly language = inject(LanguageService);
  protected readonly copy = this.language.copy;
  protected readonly profile = inject(RestaurantProfileService);
  protected readonly control = inject(RestaurantControlStore);

  protected readonly exactPath = EXACT_PATH;
  protected readonly sections: readonly Section[] = [
    { key: 'home', path: '/management' },
    { key: 'operations', path: '/management/operations' },
    { key: 'menu', path: '/management/menu' },
    { key: 'employees', path: '/management/employees' },
    { key: 'reports', path: '/management/reports' },
    { key: 'settings', path: '/management/settings' },
  ];

  /** Result of the last pause/resume that the status itself does not show. */
  protected readonly notice = signal<'conflict' | 'failed' | null>(null);

  private readonly brokenLogoUrl = signal<string | null>(null);
  protected readonly logoUrl = computed(() => {
    const url = this.profile.logoUrl();
    return url === this.brokenLogoUrl() ? null : url;
  });

  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  private readonly pauseDialog = viewChild.required<ElementRef<HTMLDialogElement>>('pauseDialog');

  constructor() {
    this.destroyRef.onDestroy(() => this.control.clear());
  }

  ngOnInit(): void {
    this.profile.ensureLoaded();
    this.control.load();
  }

  protected toggleOrders(): void {
    const status = this.control.status();
    if (!status || this.control.updating()) {
      return;
    }
    if (status.acceptingOrders) {
      this.pauseDialog().nativeElement.showModal();
    } else {
      this.setAcceptingOrders(true);
    }
  }

  protected confirmPause(): void {
    this.closePauseDialog();
    this.setAcceptingOrders(false);
  }

  protected closePauseDialog(): void {
    this.pauseDialog().nativeElement.close();
  }

  protected retryStatus(): void {
    this.notice.set(null);
    this.control.load();
  }

  protected markLogoBroken(): void {
    this.brokenLogoUrl.set(this.profile.logoUrl());
  }

  protected setLanguage(language: Language): void {
    this.language.setLanguage(language);
  }

  protected focusContent(): void {
    this.content().nativeElement.focus();
  }

  /** The frame stays in place between sections, so start each one at its top. */
  protected onSectionOpened(): void {
    this.notice.set(null);
    this.document.documentElement.scrollTop = 0;
  }

  protected signOut(): void {
    this.session
      .signOutManagement()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigate(['/management/sign-in']),
        error: () => void this.router.navigate(['/management/sign-in']),
      });
  }

  private setAcceptingOrders(acceptingOrders: boolean): void {
    this.notice.set(null);
    this.control
      .setAcceptingOrders(acceptingOrders)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((outcome) => this.notice.set(outcome === 'saved' ? null : outcome));
  }
}
