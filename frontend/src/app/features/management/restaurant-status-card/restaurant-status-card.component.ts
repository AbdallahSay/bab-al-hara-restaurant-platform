import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';

import { LanguageService } from '../../../core/i18n/language.service';
import { injectFocusRecovery, injectRetryFocus } from '../focus-recovery';
import { formatCount } from '../format-count';
import { ManagementIcon } from '../management-icon/management-icon';
import { RestaurantControlDto } from '../management.models';
import { PauseDialog } from '../pause-dialog/pause-dialog';
import { RestaurantControlOutcome, RestaurantControlStore } from '../restaurant-control.store';

const MESSAGE_FIELDS = ['pauseMessageAr', 'pauseMessageEn'] as const;
const MESSAGE_LIMIT = 300;

/** Name the server stores when no person has changed the record yet. */
const SYSTEM_AUTHOR = 'System';

/**
 * - `stale`: someone else changed the status first; the screen now shows it.
 * - `text-conflict`: someone else also changed the message being edited here.
 * - `failed`: the server did not confirm the change.
 */
type Problem = 'stale' | 'text-conflict' | 'failed';

/**
 * Whether customers can order, and what they read while they cannot.
 *
 * The server keeps a message only while orders are paused, so the message is
 * offered only as part of pausing or once paused.
 */
@Component({
  selector: 'app-restaurant-status-card',
  imports: [ReactiveFormsModule, NgTemplateOutlet, ManagementIcon, PauseDialog],
  templateUrl: './restaurant-status-card.component.html',
  styleUrl: './restaurant-status-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestaurantStatusCardComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  protected readonly control = inject(RestaurantControlStore);
  protected readonly language = inject(LanguageService);
  protected readonly copy = this.language.copy;
  protected readonly messageLimit = MESSAGE_LIMIT;

  /** The server version the messages are based on; its row version guards the save. */
  protected readonly currentStatus = signal<RestaurantControlDto | null>(null);
  protected readonly problem = signal<Problem | null>(null);
  protected readonly messageSaved = signal(false);

  protected readonly problemText = computed(() => {
    const copy = this.copy().management.restaurantControl;
    switch (this.problem()) {
      case 'stale':
        return copy.staleError;
      case 'text-conflict':
        return copy.messageConflict;
      case 'failed':
        return copy.saveError;
      default:
        return null;
    }
  });

  protected readonly lastChange = computed(() => {
    const status = this.control.status();
    const changedAt = new Date(status?.updatedAtUtc ?? '');
    if (!status || Number.isNaN(changedAt.getTime())) {
      return null;
    }
    const author = status.updatedByStaffDisplayName;
    return {
      iso: status.updatedAtUtc,
      text: new Intl.DateTimeFormat(this.language.current() === 'ar' ? 'ar-EG' : 'en-EG', {
        dateStyle: 'long',
        timeStyle: 'short',
      }).format(changedAt),
      author: author === SYSTEM_AUTHOR ? null : author,
    };
  });

  protected readonly form = new FormGroup({
    pauseMessageAr: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(MESSAGE_LIMIT)],
    }),
    pauseMessageEn: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(MESSAGE_LIMIT)],
    }),
  });

  private readonly pauseDialog = viewChild(PauseDialog);
  private readonly state = viewChild<ElementRef<HTMLElement>>('state');
  private readonly retryButton = viewChild<ElementRef<HTMLElement>>('retryButton');
  private readonly messageField = viewChild<ElementRef<HTMLElement>>('messageField');

  private readonly recoverFocus = injectFocusRecovery();
  private readonly followRetry = injectRetryFocus(
    this.control.loading,
    () => (this.retryButton() ?? this.state())?.nativeElement,
  );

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

  protected count(value: number): string {
    return formatCount(value, this.language.current());
  }

  protected retry(): void {
    this.followRetry();
    this.control.load();
  }

  protected askToPause(): void {
    if (!this.control.updating()) {
      this.pauseDialog()?.open();
    }
  }

  protected resume(): void {
    this.run(this.control.setAcceptingOrders(true));
  }

  /** Pauses with the typed messages, or updates them while already paused. */
  protected savePaused(): void {
    const base = this.currentStatus();
    if (!base || this.control.updating() || this.form.invalid) return;

    const updatesMessage = !base.acceptingOrders;
    const sent = this.form.getRawValue();

    this.run(
      this.control.save({
        acceptingOrders: false,
        pauseMessageAr: sent.pauseMessageAr.trim() || null,
        pauseMessageEn: sent.pauseMessageEn.trim() || null,
        rowVersion: base.rowVersion,
      }),
      (status) => {
        // Anything typed while the save was running stays an unsaved edit.
        for (const field of MESSAGE_FIELDS) {
          if (this.form.controls[field].value === sent[field]) {
            this.form.controls[field].markAsPristine();
          }
        }
        this.adopt(status);
        this.messageSaved.set(updatesMessage);
      },
    );
  }

  /** Drops the unsaved text and shows the message customers see now. */
  protected useSavedMessage(): void {
    this.problem.set(null);
    this.form.markAsPristine();
    const status = this.control.status();
    if (status) {
      this.adopt(status);
    }
    this.recoverFocus(() => this.messageField()?.nativeElement);
  }

  private run(
    change: Observable<RestaurantControlOutcome>,
    onSaved?: (status: RestaurantControlDto) => void,
  ): void {
    this.problem.set(null);
    this.messageSaved.set(false);

    change.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((outcome) => {
      const status = this.control.status();
      if (outcome === 'saved' && status) {
        onSaved?.(status);
      } else if (outcome === 'conflict') {
        if (status) {
          this.follow(status);
        }
        if (this.problem() === null) {
          this.problem.set('stale');
        }
      } else {
        this.problem.set('failed');
      }
      this.recoverFocus(() => this.state()?.nativeElement);
    });
  }

  /**
   * Follows a status that was changed or reloaded outside this form. Unsaved
   * text is kept. If the server text under that unsaved edit changed as well,
   * the form keeps its old row version, so saving cannot silently overwrite it.
   */
  private follow(status: RestaurantControlDto): void {
    const base = this.currentStatus();
    if (base?.acceptingOrders !== status.acceptingOrders) {
      this.messageSaved.set(false);
      this.problem.set(null);
    }

    // Opening clears the server messages by itself; that is nobody's edit.
    const textConflict =
      base !== null &&
      !status.acceptingOrders &&
      MESSAGE_FIELDS.some(
        (field) => this.form.controls[field].dirty && base[field] !== status[field],
      );
    if (textConflict) {
      this.problem.set('text-conflict');
      return;
    }

    this.adopt(status);
  }

  private adopt(status: RestaurantControlDto): void {
    this.currentStatus.set(status);
    for (const field of MESSAGE_FIELDS) {
      const control = this.form.controls[field];
      if (control.pristine) {
        control.setValue(status[field] ?? '');
      }
    }
  }
}
