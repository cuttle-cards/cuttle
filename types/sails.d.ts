// Sails publishes no types, so this declares only the parts our custom responses use.
declare global {
  // The `this` that Sails binds when it calls a custom response in api/responses
  interface SailsResponseContext {
    req: any;
    res: {
      status(code: number): SailsResponseContext['res'];
      json(body: unknown): SailsResponseContext['res'];
    };
  }
}

export {};
