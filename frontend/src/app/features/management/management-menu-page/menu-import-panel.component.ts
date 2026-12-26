import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { LanguageService } from '../../../core/i18n/language.service';
import { ManagementApiService } from '../management-api.service';
import { MenuImportResultDto, MenuImportRowErrorDto } from '../management.models';

const TEMPLATE_CSV = [
  'CategoryAr,CategoryEn,NameAr,NameEn,DescriptionAr,DescriptionEn,Price,PreparationMinutes,DisplayOrder',
  'المشويات,Grills,كباب,Kebab,كباب مشوي على الفحم,Charcoal grilled kebab,120,20,10',
  'المشويات,Grills,شيش طاووق,Shish Tawook,دجاج متبل مشوي,Grilled marinated chicken,95,18,20',
  'المقبلات,Appetizers,حمص,Hummus,حمص بالطحينة مع زيت الزيتون,Hummus with tahini and olive oil,45,5,10',
].join('\n');

@Component({
  selector: 'app-menu-import-panel',
  standalone: true,
  templateUrl: './menu-import-panel.component.html',
  styleUrl: './menu-import-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuImportPanelComponent {
  private readonly api = inject(ManagementApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly language = inject(LanguageService);
  protected readonly copy = this.language.copy;

  readonly imported = output<void>();

  protected readonly importing = signal(false);
  protected readonly result = signal<MenuImportResultDto | null>(null);
  protected readonly errors = signal<readonly MenuImportRowErrorDto[]>([]);
  protected readonly failed = signal(false);

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.importing()) {
      return;
    }

    this.importing.set(true);
    this.result.set(null);
    this.errors.set([]);
    this.failed.set(false);

    this.api
      .importMenuItems(file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.importing.set(false);
          this.result.set(result);
          this.imported.emit();
        },
        error: (err) => {
          this.importing.set(false);
          const body = err?.error as MenuImportResultDto | undefined;
          if (err?.status === 400 && body && Array.isArray(body.errors)) {
            this.errors.set(body.errors);
          } else {
            this.failed.set(true);
          }
        },
      });
  }

  protected downloadTemplate(): void {
    const blob = new Blob(['\ufeff' + TEMPLATE_CSV], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'menu-import-template.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  protected rowLabel(error: MenuImportRowErrorDto): string {
    return error.rowNumber > 0
      ? `${this.copy().management.menuItems.importRowLabel} ${error.rowNumber}`
      : this.copy().management.menuItems.importFileRowLabel;
  }
}
