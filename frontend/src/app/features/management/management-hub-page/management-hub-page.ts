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
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { LanguageService } from '../../../core/i18n/language.service';
import { ManagementApiService } from '../management-api.service';
import { injectRetryFocus } from '../focus-recovery';
import { formatCount } from '../format-count';
import { ManagementIcon } from '../management-icon/management-icon';
import { CategoryManagementDto, MenuItemManagementDto } from '../management.models';
import { RestaurantStatusCardComponent } from '../restaurant-status-card/restaurant-status-card.component';

@Component({
  selector: 'app-management-hub-page',
  imports: [RestaurantStatusCardComponent, RouterLink, ManagementIcon],
  templateUrl: './management-hub-page.html',
  styleUrl: './management-hub-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManagementHubPage implements OnInit {
  private readonly api = inject(ManagementApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly language = inject(LanguageService);
  protected readonly copy = this.language.copy;

  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly categories = signal<readonly CategoryManagementDto[]>([]);
  protected readonly menuItems = signal<readonly MenuItemManagementDto[]>([]);
  protected readonly setupIncomplete = signal(false);

  protected readonly activeCategoriesCount = computed(
    () => this.categories().filter((c) => c.isActive).length,
  );
  protected readonly availableItemsCount = computed(
    () => this.menuItems().filter((i) => i.isAvailable && i.isActive).length,
  );
  protected readonly soldOutItemsCount = computed(
    () => this.menuItems().filter((i) => !i.isAvailable && i.isActive).length,
  );
  protected readonly archivedItemsCount = computed(
    () => this.menuItems().filter((i) => !i.isActive).length,
  );

  private readonly menuTitle = viewChild<ElementRef<HTMLElement>>('menuTitle');
  private readonly retryButton = viewChild<ElementRef<HTMLElement>>('retryButton');
  private readonly followRetry = injectRetryFocus(
    this.loading,
    () => (this.retryButton() ?? this.menuTitle())?.nativeElement,
  );

  ngOnInit(): void {
    this.loadData();
  }

  protected count(value: number): string {
    return formatCount(value, this.language.current());
  }

  protected retry(): void {
    this.followRetry();
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    this.loadFailed.set(false);

    forkJoin({
      categories: this.api.getCategories(),
      menuItems: this.api.getMenuItems(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ categories, menuItems }) => {
          this.categories.set(categories);
          this.menuItems.set(menuItems);
          this.loading.set(false);
        },
        error: () => {
          this.loadFailed.set(true);
          this.loading.set(false);
        },
      });

    // The setup prompt is best-effort: it appears only while the restaurant
    // profile still carries its untouched system defaults.
    this.api
      .getRestaurantProfile()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (profile) => {
          this.setupIncomplete.set(profile.updatedByStaffDisplayName === 'System');
        },
        error: () => {
          this.setupIncomplete.set(false);
        },
      });
  }
}
