import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LanguageService } from '../../../core/i18n/language.service';
import { ManagementApiService } from '../management-api.service';
import { CategoryManagementDto, MenuItemManagementDto } from '../management.models';
import { ManagementHubPage } from './management-hub-page';

describe('ManagementHubPage', () => {
  let component: ManagementHubPage;
  let fixture: ComponentFixture<ManagementHubPage>;
  let apiMock: {
    getCategories: ReturnType<typeof vi.fn>;
    getMenuItems: ReturnType<typeof vi.fn>;
    getRestaurantControlStatus: ReturnType<typeof vi.fn>;
    getRestaurantProfile: ReturnType<typeof vi.fn>;
  };

  const MOCK_CATEGORIES: CategoryManagementDto[] = [
    {
      id: 'cat-1',
      nameAr: 'مشاوي',
      nameEn: 'Grills',
      displayOrder: 1,
      isActive: true,
      itemCount: 5,
      rowVersion: 'v1',
    },
    {
      id: 'cat-2',
      nameAr: 'مشروبات',
      nameEn: 'Drinks',
      displayOrder: 2,
      isActive: false,
      itemCount: 2,
      rowVersion: 'v2',
    },
  ];

  const MOCK_ITEMS: MenuItemManagementDto[] = [
    {
      id: 'item-1',
      categoryId: 'cat-1',
      categoryNameAr: 'مشاوي',
      categoryNameEn: 'Grills',
      nameAr: 'كباب',
      nameEn: 'Kebab',
      descriptionAr: '',
      descriptionEn: '',
      price: 150,
      imageReference: '/img/kebab.webp',
      preparationMinutes: 20,
      displayOrder: 1,
      isActive: true,
      isAvailable: true,
      rowVersion: 'v1',
    },
    {
      id: 'item-2',
      categoryId: 'cat-1',
      categoryNameAr: 'مشاوي',
      categoryNameEn: 'Grills',
      nameAr: 'شيش',
      nameEn: 'Shish',
      descriptionAr: '',
      descriptionEn: '',
      price: 120,
      imageReference: '/img/shish.webp',
      preparationMinutes: 15,
      displayOrder: 2,
      isActive: true,
      isAvailable: false,
      rowVersion: 'v2',
    },
    {
      id: 'item-3',
      categoryId: 'cat-2',
      categoryNameAr: 'مشروبات',
      categoryNameEn: 'Drinks',
      nameAr: 'عصير',
      nameEn: 'Juice',
      descriptionAr: '',
      descriptionEn: '',
      price: 30,
      imageReference: '/img/juice.webp',
      preparationMinutes: 5,
      displayOrder: 1,
      isActive: false,
      isAvailable: true,
      rowVersion: 'v3',
    },
  ];

  beforeEach(async () => {
    apiMock = {
      getCategories: vi.fn().mockReturnValue(of(MOCK_CATEGORIES)),
      getMenuItems: vi.fn().mockReturnValue(of(MOCK_ITEMS)),
      getRestaurantProfile: vi.fn().mockReturnValue(
        of({
          nameAr: 'مطعم تجريبي',
          nameEn: 'Test Restaurant',
          taglineAr: null,
          taglineEn: null,
          logoUrl: null,
          primaryColor: '#ea580c',
          phone: null,
          whatsApp: null,
          addressAr: null,
          addressEn: null,
          workingHoursAr: null,
          workingHoursEn: null,
          aboutAr: null,
          aboutEn: null,
          receiptFooterAr: null,
          receiptFooterEn: null,
          taxPercent: 0,
          serviceChargePercent: 0,
          updatedAtUtc: '2026-08-17T00:00:00Z',
          updatedByStaffDisplayName: 'Manager',
          rowVersion: 'token',
        }),
      ),
      getRestaurantControlStatus: vi.fn().mockReturnValue(
        of({
          acceptingOrders: true,
          pauseMessageAr: null,
          pauseMessageEn: null,
          updatedAtUtc: '2026-08-17T00:00:00Z',
          updatedByStaffDisplayName: 'Manager',
          rowVersion: 'token',
        }),
      ),
    };
    await TestBed.configureTestingModule({
      imports: [ManagementHubPage],
      providers: [provideRouter([]), { provide: ManagementApiService, useValue: apiMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(ManagementHubPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should calculate catalog stats correctly', () => {
    expect(component['activeCategoriesCount']()).toBe(1);
    expect(component['availableItemsCount']()).toBe(1);
    expect(component['soldOutItemsCount']()).toBe(1);
    expect(component['archivedItemsCount']()).toBe(1);
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().querySelector('.menu-summary')!.textContent!.replace(/\s+/g, ' ');

  async function recreate(language: 'ar' | 'en' = 'en'): Promise<void> {
    fixture.destroy();
    TestBed.inject(LanguageService).setLanguage(language);
    fixture = TestBed.createComponent(ManagementHubPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('shows the order status before the menu summary, and links only to the menu', async () => {
    await recreate();
    const sections = Array.from(el().querySelectorAll('.home__columns > *'));
    expect(sections.map((section) => section.tagName)).toEqual([
      'APP-RESTAURANT-STATUS-CARD',
      'SECTION',
    ]);
    expect(text()).toMatch(/Available items\s*1/);
    expect(text()).toMatch(/Sold out items\s*1/);
    expect(text()).toMatch(/Visible categories\s*1 of 2/);
    expect(text()).toMatch(/Archived items\s*1/);
    expect(el().querySelector('.needs-attention app-management-icon')).not.toBeNull();
    const links = Array.from(el().querySelectorAll('a'));
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/management/menu']);
    expect(el().textContent).not.toMatch(/[→←]/);
  });

  it('writes numbers the way the current language does', async () => {
    await recreate('ar');
    expect(text()).toMatch(/أصناف متاحة\s*١/);
    expect(text()).toMatch(/أقسام ظاهرة\s*١ من ٢/);
  });

  it('does not mark sold out items when there are none', async () => {
    apiMock.getMenuItems.mockReturnValue(of([MOCK_ITEMS[0]]));
    await recreate();
    expect(text()).toMatch(/Sold out items\s*0/);
    expect(el().querySelector('.needs-attention')).toBeNull();
  });

  it('shows loading without numbers', async () => {
    apiMock.getMenuItems.mockReturnValue(NEVER);
    await recreate();
    expect(text()).toContain('Loading');
    expect(el().querySelector('.menu-summary dl')).toBeNull();
  });

  it('explains a failed menu load, keeps the status usable, and recovers on retry', async () => {
    apiMock.getMenuItems.mockReturnValue(throwError(() => ({ status: 500 })));
    await recreate();
    const alert = el().querySelector('.menu-summary [role="alert"]')!;
    expect(alert.textContent).toContain('Failed to load data');
    expect(el().querySelector('.menu-summary dl')).toBeNull();
    expect(el().querySelector('.order-status__state.is-open')).not.toBeNull();

    apiMock.getMenuItems.mockReturnValue(of(MOCK_ITEMS));
    alert.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    expect(text()).toMatch(/Available items\s*1/);
  });

  it('keeps focus in the summary through a retry that fails and one that works', async () => {
    apiMock.getMenuItems.mockReturnValue(throwError(() => ({ status: 500 })));
    await recreate();
    document.body.appendChild(fixture.nativeElement);
    const retry = () => el().querySelector<HTMLButtonElement>('.menu-summary__error button');

    const answer = new Subject<MenuItemManagementDto[]>();
    apiMock.getMenuItems.mockReturnValue(answer);
    retry()!.focus();
    retry()!.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el().querySelector('.menu-summary__title'));

    answer.error({ status: 500 });
    await fixture.whenStable();
    expect(retry()).not.toBeNull();
    expect(document.activeElement).toBe(retry());

    apiMock.getMenuItems.mockReturnValue(of(MOCK_ITEMS));
    retry()!.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el().querySelector('.menu-summary__title'));
  });

  it('says that an empty menu stops customers from ordering', async () => {
    apiMock.getMenuItems.mockReturnValue(of([]));
    await recreate();
    expect(text()).toContain('The menu is empty');
    expect(el().querySelector('.menu-summary a')?.getAttribute('href')).toBe('/management/menu');
  });

  it('shows the setup prompt only while the identity is not configured', async () => {
    await recreate();
    expect(el().querySelector('.setup-prompt')).toBeNull();

    apiMock.getRestaurantProfile.mockReturnValue(of({ updatedByStaffDisplayName: 'System' }));
    await recreate();
    expect(el().querySelector('.setup-prompt a')?.getAttribute('href')).toBe(
      '/management/settings',
    );
  });
});
