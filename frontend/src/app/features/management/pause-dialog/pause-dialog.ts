import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { LanguageService } from '../../../core/i18n/language.service';
import { ManagementIcon } from '../management-icon/management-icon';

let nextId = 0;

/**
 * The one question asked before orders are paused, wherever the pause starts.
 * Content placed inside appears between the question and its two answers.
 */
@Component({
  selector: 'app-pause-dialog',
  imports: [ManagementIcon],
  templateUrl: './pause-dialog.html',
  styleUrl: './pause-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PauseDialog {
  /** Off when the dialog has fields: focus then starts at the first field. */
  readonly focusCancel = input(true);
  readonly confirmed = output();

  protected readonly copy = inject(LanguageService).copy;
  protected readonly id = `pause-dialog-${nextId++}`;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected confirm(): void {
    this.close();
    this.confirmed.emit();
  }
}
