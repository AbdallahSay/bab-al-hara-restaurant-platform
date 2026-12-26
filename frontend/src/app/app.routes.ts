import { Routes } from '@angular/router';

import { cashierGuard, driverGuard, kitchenGuard } from './core/auth/staff.guards';
import { managementAuthGuard } from './features/management/management-auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/customer-ordering/menu/menu-page').then((component) => component.MenuPage),
  },
  {
    path: 'cart',
    loadComponent: () =>
      import('./features/customer-ordering/cart/cart-page').then((component) => component.CartPage),
    title: 'Cart',
  },
  {
    path: 'checkout',
    loadComponent: () =>
      import('./features/customer-ordering/checkout/checkout-page').then(
        (component) => component.CheckoutPage,
      ),
    title: 'Checkout',
  },
  {
    path: 'order-confirmed',
    loadComponent: () =>
      import('./features/customer-ordering/success/order-success-page').then(
        (component) => component.OrderSuccessPage,
      ),
    title: 'Order confirmed',
  },
  {
    path: 'orders',
    loadComponent: () =>
      import('./features/customer-ordering/my-orders/my-orders-page').then(
        (component) => component.MyOrdersPage,
      ),
    title: 'My Orders | طلباتي',
  },
  {
    path: 'order/:publicCode/track',
    loadComponent: () =>
      import('./features/order-tracking/order-tracking-page').then((m) => m.OrderTrackingPage),
    title: 'Track your order',
  },
  {
    path: 'order/:publicCode/details',
    loadComponent: () =>
      import('./features/customer-ordering/order-details/order-details-page').then(
        (m) => m.OrderDetailsPage,
      ),
    title: 'Order Details | تفاصيل الطلب',
  },
  {
    path: 'search',
    loadComponent: () =>
      import('./features/customer-ordering/search/search-page').then((m) => m.SearchPage),
    title: 'Search | بحث',
  },
  {
    path: 'wishlist',
    loadComponent: () =>
      import('./features/customer-ordering/wishlist/wishlist-page').then((m) => m.WishlistPage),
    title: 'Wishlist | المفضلة',
  },
  {
    path: 'about',
    loadComponent: () =>
      import('./features/customer-ordering/about/about-page').then((m) => m.AboutPage),
    title: 'About | من نحن',
  },
  {
    path: 'contact',
    loadComponent: () =>
      import('./features/customer-ordering/contact/contact-page').then((m) => m.ContactPage),
    title: 'Contact | تواصل معنا',
  },
  {
    path: 'profile',
    loadComponent: () =>
      import('./features/customer-ordering/profile/profile-page').then((m) => m.ProfilePage),
    title: 'My Profile | حسابي',
  },
  {
    path: 'account-settings',
    loadComponent: () =>
      import('./features/customer-ordering/account-settings/account-settings-page').then(
        (m) => m.AccountSettingsPage,
      ),
    title: 'Account Settings | إعدادات الحساب',
  },
  {
    path: 'sign-in',
    loadComponent: () =>
      import('./features/customer-ordering/auth/customer-auth-page').then(
        (m) => m.CustomerAuthPage,
      ),
    title: 'Sign In | تسجيل الدخول',
  },
  {
    path: 'sign-up',
    loadComponent: () =>
      import('./features/customer-ordering/auth/customer-auth-page').then(
        (m) => m.CustomerAuthPage,
      ),
    title: 'Sign Up | إنشاء حساب',
  },
  {
    path: 'kitchen/sign-in',
    loadComponent: () =>
      import('./features/kitchen/staff-sign-in-page').then(
        (component) => component.StaffSignInPage,
      ),
    title: 'Kitchen sign in',
  },
  {
    path: 'kitchen',
    canActivate: [kitchenGuard],
    loadComponent: () =>
      import('./features/kitchen/kitchen-page').then((component) => component.KitchenPage),
    title: 'Kitchen',
  },
  {
    path: 'cashier/sign-in',
    loadComponent: () =>
      import('./features/cashier/cashier-sign-in-page').then((m) => m.CashierSignInPage),
    title: 'Cashier sign in',
  },
  {
    path: 'cashier',
    canActivate: [cashierGuard],
    loadComponent: () => import('./features/cashier/cashier-page').then((m) => m.CashierPage),
    title: 'Cashier',
  },
  {
    path: 'driver/sign-in',
    loadComponent: () =>
      import('./features/driver/driver-sign-in-page').then(
        (component) => component.DriverSignInPage,
      ),
    title: 'Driver sign in',
  },
  {
    path: 'driver',
    canActivate: [driverGuard],
    loadComponent: () =>
      import('./features/driver/driver-page').then((component) => component.DriverPage),
    title: 'Driver',
  },
  {
    path: 'management/sign-in',
    loadComponent: () =>
      import('./features/management/management-sign-in-page/management-sign-in-page').then(
        (m) => m.ManagementSignInPage,
      ),
    title: 'Management Sign In',
  },
  {
    path: 'management',
    // Runs on entry and again on every navigation between the sections below.
    canActivateChild: [managementAuthGuard],
    loadComponent: () =>
      import('./features/management/management-shell/management-shell').then(
        (m) => m.ManagementShell,
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/management/management-hub-page/management-hub-page').then(
            (m) => m.ManagementHubPage,
          ),
        title: 'Management Hub',
      },
      {
        path: 'operations',
        loadComponent: () =>
          import('./features/management/operations-command-center-page/operations-command-center-page').then(
            (m) => m.OperationsCommandCenterPage,
          ),
        title: 'Operations Command Center',
      },
      {
        path: 'menu',
        loadComponent: () =>
          import('./features/management/management-menu-page/management-menu-page').then(
            (m) => m.ManagementMenuPage,
          ),
        title: 'Manage Menu',
      },
      {
        path: 'employees',
        loadComponent: () =>
          import('./features/management/employees-page/employees-page').then(
            (m) => m.EmployeesPage,
          ),
        title: 'Employees',
      },
      {
        path: 'reports',
        loadComponent: () =>
          import('./features/management/reports-page/reports-page').then((m) => m.ReportsPage),
        title: 'Reports & Analytics',
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/management/restaurant-settings-page/restaurant-settings-page').then(
            (m) => m.RestaurantSettingsPage,
          ),
        title: 'Restaurant Settings',
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
