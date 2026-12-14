import { createRouter, createWebHistory } from 'vue-router';
import HomeView from './views/HomeView.vue';
import ListingsView from './views/ListingsView.vue';
import LoginView from './views/LoginView.vue';
import RegisterView from './views/RegisterView.vue';
import NotFoundView from './views/NotFoundView.vue';
import ProfileView from './views/ProfileView.vue';
import ListingDetailView from './views/ListingDetailView.vue';
import ListingFormView from './views/ListingFormView.vue';
import MyListingsView from './views/MyListingsView.vue';
import MyClaimsView from './views/MyClaimsView.vue';
import { currentUser } from './auth';

// Tells TypeScript which "meta" flags our routes use. vue-router declares an empty
// RouteMeta interface on purpose, so apps can add to it like this ("declaration merging",
// the same trick as express.d.ts on the server). Now a typo like requiresDoner is an error.
declare module 'vue-router' {
  interface RouteMeta {
    requiresLogin?: boolean;
    requiresDonor?: boolean;
    requiresRecipient?: boolean;
  }
}

export const router = createRouter({
  // Use normal-looking URLs like /listings.
  history: createWebHistory(),
  // Like Express, the first matching route wins, so the catch-all goes last.
  routes: [
    { path: '/', component: HomeView },
    { path: '/listings', component: ListingsView },
    // Donor-only pages. /listings/new is a more exact match than /listings/:id,
    // so Vue Router picks it for that URL instead of treating "new" as an ID.
    { path: '/listings/new', component: ListingFormView, meta: { requiresDonor: true } },
    { path: '/listings/:id/edit', component: ListingFormView, meta: { requiresDonor: true } },
    { path: '/listings/:id', component: ListingDetailView },
    { path: '/my-listings', component: MyListingsView, meta: { requiresDonor: true } },
    // Recipient-only page.
    { path: '/my-claims', component: MyClaimsView, meta: { requiresRecipient: true } },
    { path: '/login', component: LoginView },
    { path: '/register', component: RegisterView },
    // meta holds extra information about a route. We use it to mark login-only pages.
    { path: '/profile', component: ProfileView, meta: { requiresLogin: true } },
    { path: '/:pathMatch(.*)*', component: NotFoundView },
  ],
});

// Runs before every page change. Returning a path sends the visitor there instead.
router.beforeEach((to) => {
  // Donor and recipient pages also need a login.
  const needsLogin = to.meta.requiresLogin || to.meta.requiresDonor || to.meta.requiresRecipient;
  if (needsLogin && !currentUser.value) {
    return '/login';
  }
  if (to.meta.requiresDonor && currentUser.value?.accountType !== 'donor') {
    return '/listings';
  }
  if (to.meta.requiresRecipient && currentUser.value?.accountType !== 'recipient') {
    return '/listings';
  }
});
