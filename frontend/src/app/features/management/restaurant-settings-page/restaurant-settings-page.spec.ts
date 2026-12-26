import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ManagementApiService } from '../management-api.service';
import { RestaurantProfileDto } from '../management.models';
import { RestaurantSettingsPage } from './restaurant-settings-page';

const MOCK_PROFILE: RestaurantProfileDto = {
  nameAr: 'مطعم الشام',
  nameEn: 'Al Sham Restaurant',
  taglineAr: 'مشاوي على الفحم',
  taglineEn: 'Charcoal grills',
  logoUrl: null,
  primaryColor: '#0f766e',
  phone: '01012345678',
  whatsApp: '01012345678',
  addressAr: 'شارع التحرير، القاهرة',
  addressEn: 'Tahrir Street, Cairo',
  workingHoursAr: 'يومياً ١٢ ظهراً - ١٢ منتصف الليل',
  workingHoursEn: 'Daily 12 PM - 12 AM',
  aboutAr: 'نبذة عربية',
  aboutEn: 'English about',
  receiptFooterAr: 'شكراً لزيارتكم',
  receiptFooterEn: 'Thank you',
  taxPercent: 14,
  serviceChargePercent: 0,
  updatedAtUtc: '2026-08-17T12:00:00Z',
  updatedByStaffDisplayName: 'Manager 1',
  rowVersion: 'AAAAAAAAB98=',
};

describe('RestaurantSettingsPage', () => {
  let component: RestaurantSettingsPage;
  let fixture: ComponentFixture<RestaurantSettingsPage>;
  let apiMock: {
    getRestaurantProfile: ReturnType<typeof vi.fn>;
    updateRestaurantProfile: ReturnType<typeof vi.fn>;
    uploadRestaurantLogo: ReturnType<typeof vi.fn>;
    removeRestaurantLogo: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    apiMock = {
      getRestaurantProfile: vi.fn().mockReturnValue(of(MOCK_PROFILE)),
      updateRestaurantProfile: vi.fn(),
      uploadRestaurantLogo: vi.fn(),
      removeRestaurantLogo: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [RestaurantSettingsPage],
      providers: [provideRouter([]), { provide: ManagementApiService, useValue: apiMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(RestaurantSettingsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads the current profile into the form', () => {
    expect(apiMock.getRestaurantProfile).toHaveBeenCalled();
    expect(component['form'].controls.nameAr.value).toBe('مطعم الشام');
    expect(component['form'].controls.nameEn.value).toBe('Al Sham Restaurant');
    expect(component['form'].controls.primaryColor.value).toBe('#0f766e');
    expect(component['form'].controls.taxPercent.value).toBe(14);
  });

  it('saves trimmed values with the current row version', () => {
    const updated: RestaurantProfileDto = { ...MOCK_PROFILE, nameEn: 'New Name' };
    apiMock.updateRestaurantProfile.mockReturnValue(of(updated));

    component['form'].patchValue({ nameEn: '  New Name  ' });
    component['save']();

    expect(apiMock.updateRestaurantProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        nameEn: 'New Name',
        rowVersion: 'AAAAAAAAB98=',
      }),
    );
    expect(component['successMessage']()).not.toBeNull();
  });

  it('uploads a logo through the API', () => {
    apiMock.uploadRestaurantLogo.mockReturnValue(
      of({ ...MOCK_PROFILE, logoUrl: '/api/menu-images/abc' }),
    );

    const file = new File(['png'], 'logo.png', { type: 'image/png' });
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [file] });
    component['onLogoSelected']({ target: input } as unknown as Event);

    expect(apiMock.uploadRestaurantLogo).toHaveBeenCalledWith(file);
    expect(component['current']()?.logoUrl).toBe('/api/menu-images/abc');
  });
});
