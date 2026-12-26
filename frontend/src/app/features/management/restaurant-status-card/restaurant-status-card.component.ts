import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { LanguageService } from '../../../core/i18n/language.service';
import { RestaurantControlDto } from '../management.models';
import { RestaurantControlStore } from '../restaurant-control.store';

const MESSAGE_FIELDS = ['pauseMessageAr', 'pauseMessageEn'] as const;

@Component({
  selector: 'app-restaurant-status-card',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './restaurant-status-card.component.html',
  styleUrl: './restaurant-status-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestaurantStatusCardComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  protected readonly control = inject(RestaurantControlStore);
  protected readonly language = inject(LanguageService);
  protected readonly copy = this.language.copy;

  /** The server version this form is based on; its row version guards the save. */
  protected readonly currentStatus = signal<RestaurantControlDto | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  /** Without a known server status there is nothing truthful to edit. */
  protected readonly ready = computed(
    () => this.control.status() !== null && this.currentStatus() !== null,
  );

  protected readonly form = new FormGroup({
    acceptingOrders: new FormControl<boolean>(true, { nonNullable: true }),
    pauseMessageAr: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(300)],
    }),
    pauseMessageEn: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(300)],
    }),
  });

  constructor() {
    effect(() => {
      const status = this.control.status();
      if (status && status !== this.currentStatus()) {
        untracked(() => this.follow(status));
      }
    });
  }

  ngOnInit(): void {
    this.control.load();
  }

  /** Discards unsaved edits and shows the current server state. */
  loadStatus(): void {
    this.error.set(null);
    this.successMessage.set(null);
    this.form.markAsPristine();
    this.currentStatus.set(null);
    this.control.load();
  }

  save(): void {
    const base = this.currentStatus();
    if (!base || this.saving() || this.control.updating() || this.form.invalid) return;

    this.saving.set(true);
    this.error.set(null);
    this.successMessage.set(null);

    const sent = this.form.getRawValue();

    this.control
      .save({
        acceptingOrders: sent.acceptingOrders,
        pauseMessageAr: sent.pauseMessageAr.trim() || null,
        pauseMessageEn: sent.pauseMessageEn.trim() || null,
        rowVersion: base.rowVersion,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((outcome) => {
        this.saving.set(false);
        const status = this.control.status();

        if (outcome === 'saved' && status) {
          // Anything typed while the save was running stays an unsaved edit.
          for (const control of Object.keys(sent) as (keyof typeof sent)[]) {
            if (this.form.controls[control].value === sent[control]) {
              this.form.controls[control].markAsPristine();
            }
          }
          this.adopt(status);
          this.successMessage.set(this.copy().management.restaurantControl.savedSuccess);
        } else if (outcome === 'conflict') {
          this.error.set(this.copy().management.restaurantControl.staleError);
        } else {
          this.error.set(this.copy().management.restaurantControl.saveError);
        }
      });
  }

  /**
   * Follows a status that was changed or reloaded outside this form. Unsaved
   * text is kept. If the server text under that unsaved edit changed as well,
   * the form keeps its old row version, so saving cannot silently overwrite it.
   */
  private follow(status: RestaurantControlDto): void {
    const base = this.currentStatus();
    const switchChanged = base?.acceptingOrders !== status.acceptingOrders;
    if (switchChanged) {
      this.form.controls.acceptingOrders.markAsPristine();
      this.successMessage.set(null);
    }

    const textConflict =
      base !== null &&
      MESSAGE_FIELDS.some(
        (field) => this.form.controls[field].dirty && base[field] !== status[field],
      );
    if (textConflict) {
      this.patchPristine('acceptingOrders', status.acceptingOrders);
      this.error.set(this.copy().management.restaurantControl.staleError);
      return;
    }

    this.adopt(status);
  }

  private adopt(status: RestaurantControlDto): void {
    this.currentStatus.set(status);
    this.patchPristine('acceptingOrders', status.acceptingOrders);
    for (const field of MESSAGE_FIELDS) {
      this.patchPristine(field, status[field] ?? '');
    }
  }

  private patchPristine(field: keyof typeof this.form.controls, value: string | boolean): void {
    if (this.form.controls[field].pristine) {
      this.form.patchValue({ [field]: value });
    }
  }
}
