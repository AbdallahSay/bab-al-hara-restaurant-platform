import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { LanguageService } from '../../../core/i18n/language.service';
import {
  PublicRestaurantProfile,
  RestaurantProfileService,
} from '../../../core/restaurant/restaurant-profile.service';
import { StaffSessionService } from '../../kitchen/staff-session.service';
import { ManagementApiService } from '../management-api.service';
import { RestaurantProfileDto, UpdateRestaurantProfileRequest } from '../management.models';

@Component({
  selector: 'app-restaurant-settings-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './restaurant-settings-page.html',
  styleUrl: './restaurant-settings-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestaurantSettingsPage implements OnInit {
  private readonly api = inject(ManagementApiService);
  private readonly profileService = inject(RestaurantProfileService);
  private readonly session = inject(StaffSessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly language = inject(LanguageService);
  protected readonly copy = this.language.copy;
  protected readonly profile = this.profileService;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly logoBusy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly current = signal<RestaurantProfileDto | null>(null);

  protected readonly form = new FormGroup({
    nameAr: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(120)],
    }),
    nameEn: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(120)],
    }),
    taglineAr: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(160)],
    }),
    taglineEn: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(160)],
    }),
    primaryColor: new FormControl<string>('#ea580c', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^#[0-9a-fA-F]{6}$/)],
    }),
    phone: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(32)],
    }),
    whatsApp: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(32)],
    }),
    addressAr: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(300)],
    }),
    addressEn: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(300)],
    }),
    workingHoursAr: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(200)],
    }),
    workingHoursEn: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(200)],
    }),
    aboutAr: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(2000)],
    }),
    aboutEn: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(2000)],
    }),
    receiptFooterAr: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(300)],
    }),
    receiptFooterEn: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(300)],
    }),
    taxPercent: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.min(0), Validators.max(100)],
    }),
    serviceChargePercent: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.min(0), Validators.max(100)],
    }),
  });

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .getRestaurantProfile()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (profile) => {
          this.applyLoadedProfile(profile);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(this.copy().management.errors.loadFailed);
          this.loading.set(false);
        },
      });
  }

  save(): void {
    if (this.saving() || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.successMessage.set(null);

    const value = this.form.getRawValue();
    const request: UpdateRestaurantProfileRequest = {
      nameAr: value.nameAr.trim(),
      nameEn: value.nameEn.trim(),
      taglineAr: value.taglineAr.trim() || null,
      taglineEn: value.taglineEn.trim() || null,
      primaryColor: value.primaryColor.trim(),
      phone: value.phone.trim() || null,
      whatsApp: value.whatsApp.trim() || null,
      addressAr: value.addressAr.trim() || null,
      addressEn: value.addressEn.trim() || null,
      workingHoursAr: value.workingHoursAr.trim() || null,
      workingHoursEn: value.workingHoursEn.trim() || null,
      aboutAr: value.aboutAr.trim() || null,
      aboutEn: value.aboutEn.trim() || null,
      receiptFooterAr: value.receiptFooterAr.trim() || null,
      receiptFooterEn: value.receiptFooterEn.trim() || null,
      taxPercent: value.taxPercent,
      serviceChargePercent: value.serviceChargePercent,
      rowVersion: this.current()?.rowVersion ?? null,
    };

    this.api
      .updateRestaurantProfile(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.applyLoadedProfile(updated);
          this.saving.set(false);
          this.successMessage.set(this.copy().management.settings.savedSuccess);
        },
        error: (err) => {
          this.saving.set(false);
          if (err.status === 409) {
            this.error.set(this.copy().management.settings.staleError);
            this.loadProfile();
          } else {
            this.error.set(this.copy().management.settings.saveError);
          }
        },
      });
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.logoBusy()) {
      return;
    }

    this.logoBusy.set(true);
    this.error.set(null);
    this.successMessage.set(null);
    this.api
      .uploadRestaurantLogo(file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.applyLoadedProfile(updated);
          this.logoBusy.set(false);
          this.successMessage.set(this.copy().management.settings.logoSavedSuccess);
        },
        error: () => {
          this.logoBusy.set(false);
          this.error.set(this.copy().management.settings.logoError);
        },
      });
  }

  removeLogo(): void {
    if (this.logoBusy()) {
      return;
    }

    this.logoBusy.set(true);
    this.error.set(null);
    this.successMessage.set(null);
    this.api
      .removeRestaurantLogo()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.applyLoadedProfile(updated);
          this.logoBusy.set(false);
          this.successMessage.set(this.copy().management.settings.logoSavedSuccess);
        },
        error: () => {
          this.logoBusy.set(false);
          this.error.set(this.copy().management.settings.logoError);
        },
      });
  }

  signOut(): void {
    this.session
      .signOutManagement()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigate(['/management/sign-in']),
        error: () => void this.router.navigate(['/management/sign-in']),
      });
  }

  setLanguage(lang: 'ar' | 'en'): void {
    this.language.setLanguage(lang);
  }

  private applyLoadedProfile(profile: RestaurantProfileDto): void {
    this.current.set(profile);
    this.form.patchValue({
      nameAr: profile.nameAr,
      nameEn: profile.nameEn,
      taglineAr: profile.taglineAr ?? '',
      taglineEn: profile.taglineEn ?? '',
      primaryColor: profile.primaryColor,
      phone: profile.phone ?? '',
      whatsApp: profile.whatsApp ?? '',
      addressAr: profile.addressAr ?? '',
      addressEn: profile.addressEn ?? '',
      workingHoursAr: profile.workingHoursAr ?? '',
      workingHoursEn: profile.workingHoursEn ?? '',
      aboutAr: profile.aboutAr ?? '',
      aboutEn: profile.aboutEn ?? '',
      receiptFooterAr: profile.receiptFooterAr ?? '',
      receiptFooterEn: profile.receiptFooterEn ?? '',
      taxPercent: profile.taxPercent,
      serviceChargePercent: profile.serviceChargePercent,
    });

    const publicProfile: PublicRestaurantProfile = {
      nameAr: profile.nameAr,
      nameEn: profile.nameEn,
      taglineAr: profile.taglineAr,
      taglineEn: profile.taglineEn,
      logoUrl: profile.logoUrl,
      primaryColor: profile.primaryColor,
      phone: profile.phone,
      whatsApp: profile.whatsApp,
      addressAr: profile.addressAr,
      addressEn: profile.addressEn,
      workingHoursAr: profile.workingHoursAr,
      workingHoursEn: profile.workingHoursEn,
      aboutAr: profile.aboutAr,
      aboutEn: profile.aboutEn,
      receiptFooterAr: profile.receiptFooterAr,
      receiptFooterEn: profile.receiptFooterEn,
      taxPercent: profile.taxPercent,
      serviceChargePercent: profile.serviceChargePercent,
    };
    this.profileService.applyProfile(publicProfile);
  }
}
