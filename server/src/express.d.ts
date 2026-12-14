// Tells TypeScript what our middleware stores in res.locals.
//
// Express already describes res.locals with an interface called Locals. Declaring an
// interface with the same name ADDS our fields to Express's one ("declaration merging"),
// so every route sees res.locals.userId as a number instead of "any".
//
// One limit: Express also allows any other key (res.locals is partly a Record<string, any>),
// so a typo like res.locals.userID still compiles. The fields named here are checked, though.
//
// A .d.ts file only holds types. Node never runs it; only TypeScript reads it.

declare global {
  namespace Express {
    interface Locals {
      // Set by requireAuth. Only routes that use requireAuth may read it.
      userId: number;
      // Set by router.param('id') in routes/listings.ts, for routes with :id in their path.
      listingId: number;
    }
  }
}

// "export {}" makes this file a module, which "declare global" needs.
export {};
