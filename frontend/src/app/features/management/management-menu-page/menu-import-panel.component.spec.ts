import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ManagementApiService } from '../management-api.service';
import { MenuImportPanelComponent } from './menu-import-panel.component';

describe('MenuImportPanelComponent', () => {
  let component: MenuImportPanelComponent;
  let fixture: ComponentFixture<MenuImportPanelComponent>;
  let apiMock: { importMenuItems: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    apiMock = { importMenuItems: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [MenuImportPanelComponent],
      providers: [{ provide: ManagementApiService, useValue: apiMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(MenuImportPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function selectFile(file: File): void {
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [file] });
    component['onFileSelected']({ target: input } as unknown as Event);
    fixture.detectChanges();
  }

  it('reports a successful import and emits the imported event', () => {
    apiMock.importMenuItems.mockReturnValue(
      of({ categoriesCreated: 2, itemsImported: 12, errors: [] }),
    );
    const emitted = vi.fn();
    component.imported.subscribe(emitted);

    selectFile(new File(['a,b'], 'menu.csv', { type: 'text/csv' }));

    expect(apiMock.importMenuItems).toHaveBeenCalled();
    expect(component['result']()?.itemsImported).toBe(12);
    expect(emitted).toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('12');
  });

  it('renders Arabic per-row errors returned by the API', () => {
    apiMock.importMenuItems.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: {
              categoriesCreated: 0,
              itemsImported: 0,
              errors: [{ rowNumber: 3, message: 'السعر مطلوب ويجب أن يكون رقماً صحيحاً.' }],
            },
          }),
      ),
    );

    selectFile(new File(['a,b'], 'menu.csv', { type: 'text/csv' }));

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('السعر مطلوب');
    expect(component['result']()).toBeNull();
  });
});
